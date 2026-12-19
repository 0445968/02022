#!/usr/bin/env python3
"""Replay verified Storage bytes in a fresh, disposable, unlinked local stack.

Never connect to a hosted service or import a SQL dump. This test complements,
not replaces, the isolated logical database restoration.
"""
import argparse
import hashlib
import ipaddress
import json
import os
from pathlib import Path
import re
import secrets
import shutil
import socket
import socketserver
import select
import stat
import threading
import subprocess
import tempfile
from urllib.parse import quote, parse_qs, unquote, urlsplit, urlencode

PROJECT = "yqqzohrlhiitctwacdad"
FINISHED = "2026-12-17T01:52:53.108154+00:00"
RELEASE = "bf9e7d79462c95e188f29d96f7fc2051fbc64614"
CHUNK = 1024 * 1024
MIME = re.compile(r"[A-Za-z0-9!#$&^_.+-]+/[A-Za-z0-9!#$&^_.+-]+")
BUCKET = re.compile(r"[A-Za-z0-9][A-Za-z0-9_.-]{0,99}")


class Failure(Exception):
    pass


def require(ok, message):
    if not ok:
        raise Failure(message)


def unique_json(text):
    def pairs(items):
        result = {}
        for k, v in items:
            require(k not in result, "Duplicate JSON key")
            result[k] = v
        return result
    return json.loads(text, object_pairs_hook=pairs)


def safe_file(root, relative):
    require(isinstance(relative, str), "Invalid backup path")
    parts = relative.split("/")
    require(all(p not in ("", ".", "..") and not any(ord(c) < 32 or c == "\\" for c in p)
                for p in parts), "Unsafe backup path")
    path = root
    for part in parts:
        path = path / part
        require(not path.is_symlink(), "Symlink in backup path")
    require(path.is_file() and root in path.resolve().parents, "Missing or unsafe backup file")
    return path


def digest_file(path):
    h = hashlib.sha256()
    n = 0
    with path.open("rb") as f:
        for chunk in iter(lambda: f.read(CHUNK), b""):
            h.update(chunk)
            n += len(chunk)
    return n, h.hexdigest()


def copy_value(value):
    # pg_dump text COPY escaping. Decode exactly once, before parsing JSON.
    if value == r"\N":
        return None
    escapes = {"b": "\b", "f": "\f", "n": "\n", "r": "\r", "t": "\t", "v": "\v", "\\": "\\"}
    out = bytearray()
    raw = value.encode("utf-8")
    i = 0
    while i < len(raw):
        c = raw[i]
        i += 1
        if c != 92:
            out.append(c)
            continue
        require(i < len(raw), "Unterminated COPY escape")
        c = chr(raw[i])
        if c in escapes:
            out.extend(escapes[c].encode())
            i += 1
        elif c in "01234567":
            m = re.match(rb"[0-7]{1,3}", raw[i:])
            out.append(int(m.group(), 8))
            i += len(m.group())
        elif c == "x":
            m = re.match(rb"x([0-9a-fA-F]{1,2})", raw[i:])
            require(m is not None, "Invalid hexadecimal COPY escape")
            out.append(int(m.group(1), 16))
            i += len(m.group())
        else:
            out.append(raw[i])
            i += 1
    return out.decode("utf-8")


# Match the same simple, schema-qualified COPY headers as the logical
# recovery verifier. Supabase CLI can quote schema, table and column names.
COPY_NAME = r'(?:\"[a-z_][a-z0-9_]*\"|[a-z_][a-z0-9_]*)'
COPY_HEADER = re.compile(r'^COPY[ \t]+(' + COPY_NAME + r')\.(' + COPY_NAME +
                         r')[ \t]*\(([^()\r\n]+)\)[ \t]+FROM stdin;[ \t]*$')


def copy_name(token):
    require(re.fullmatch(COPY_NAME, token) is not None, "Unsupported COPY identifier")
    return token.strip('"')


def dump_objects(path):
    rows, columns = {}, None
    active = None
    seen = False
    # Never execute any part of the dump. Track ALL COPY blocks, even those
    # whose content is not needed, so a text row that looks like a header
    # cannot be mistaken for the Storage table.
    with path.open(encoding="utf-8") as f:
        for physical in f:
            line = physical.rstrip("\r\n")
            if active is None:
                if not re.match(r'^COPY[ \t]', line):
                    require(line != r"\.", "Unexpected COPY terminator")
                    continue
                m = COPY_HEADER.fullmatch(line)
                require(m is not None, "Unsupported COPY header")
                active = tuple(copy_name(x) for x in m.groups()[:2])
                if active == ("storage", "objects"):
                    require(not seen, "Repeated Storage COPY")
                    seen = True
                    columns = [copy_name(c.strip()) for c in m.group(3).split(",")]
                    require(len(columns) == len(set(columns)) and
                            {"bucket_id", "name", "metadata"} <= set(columns), "Invalid Storage COPY header")
                continue
            if line == r"\.":
                active, columns = None, None
                continue
            if active != ("storage", "objects"):
                continue
            fields = line.split("\t")
            require(len(fields) == len(columns), "Invalid Storage COPY row")
            row = dict(zip(columns, fields))
            key = (copy_value(row["bucket_id"]), copy_value(row["name"]))
            metadata = unique_json(copy_value(row["metadata"]))
            require(isinstance(metadata, dict), "Invalid Storage metadata")
            mime = metadata.get("mimetype")
            require(isinstance(mime, str) and MIME.fullmatch(mime), "Unknown object MIME; refusing to guess")
            require(key not in rows, "Duplicate Storage COPY object")
            rows[key] = (int(metadata["size"]), mime)
    require(active is None, "Unfinished COPY block")
    require(seen, "Missing Storage COPY")
    return rows

def load_backup(directory, synthetic=False):
    require(not directory.is_symlink() and directory.is_dir(), "Backup folder missing or unsafe")
    root = directory.resolve()
    receipt = unique_json(safe_file(root, "receipt.json").read_text())
    if not synthetic:
        require(receipt.get("project") == PROJECT and receipt.get("release_commit") == RELEASE
                and receipt.get("finished_utc") == FINISHED and receipt.get("backup_version") == 4
                and receipt.get("inventory_unchanged") is True
                and receipt.get("content_fingerprints_unchanged") is True, "Not the pinned verified backup")
    manifest = {}
    for item in unique_json(safe_file(root, "checksums.json").read_text()):
        path = item["path"]
        require(path not in manifest, "Duplicate checksum")
        n, h = digest_file(safe_file(root, path))
        require(type(item["bytes"]) is int and n == item["bytes"] and h == item["sha256"],
                "Backup checksum mismatch")
        manifest[path] = (n, h)
    required = {"roles.sql", "schema.sql", "data.sql", "inventory.json",
                "rollback-reference.json", "managed-schema-reference.sql"}
    require(required <= set(manifest), "Incomplete backup")
    inventory = unique_json(safe_file(root, "inventory.json").read_text())
    require(inventory.get("counts") == receipt.get("counts"), "Backup inventory disagrees with receipt")
    buckets = {}
    for b in inventory["buckets"]:
        key = b["id"]
        require(isinstance(key, str) and BUCKET.fullmatch(key) and key not in (".", "..")
                and key not in buckets and type(b["public"]) is bool, "Invalid bucket inventory")
        buckets[key] = b["public"]
    metadata = dump_objects(safe_file(root, "data.sql"))
    objects = {}
    for obj in inventory["objects"]:
        key = obj["bucket"], obj["name"]
        require(key[0] in buckets and isinstance(key[1], str) and key not in objects
                and key in metadata, "Invalid object inventory")
        relative = "storage/" + key[0] + "/" + key[1]
        path = safe_file(root, relative)
        n, h = manifest[relative]
        require(n == int(obj["size"]) == metadata[key][0], "Object length mismatch")
        objects[key] = (path, n, h, metadata[key][1])
    require(set(objects) == set(metadata), "SQL and Storage inventory differ")
    require(set(manifest) == required | {"storage/" + b + "/" + n for b, n in objects},
            "Unexpected checksum inventory")
    total = sum(obj[1] for obj in objects.values())
    require(len(objects) == receipt["storage_files"] and total == receipt["storage_bytes"]
            and len(buckets) == receipt["storage_buckets"], "Backup totals differ")
    if not synthetic:
        require((len(manifest), len(objects), total) == (52, 46, 264727670),
                "Not the verified 52-file snapshot")
    require(objects and max(o[1] for o in objects.values()) <= 512 * CHUNK, "Object too large")
    return buckets, objects


def local_env():
    # Do not forward inherited credentials, proxies, or remote Docker overrides.
    names = ("PATH", "HOME", "USER", "LOGNAME", "TMPDIR", "TEMP", "TMP", "LANG",
             "LC_ALL", "SHELL", "SystemRoot", "XDG_RUNTIME_DIR")
    return {k: os.environ[k] for k in names if k in os.environ}


def binding_summary(bindings):
    # Print only categories/counts, never actual addresses or port numbers.
    categories = {}
    for entries in bindings.values():
        for binding in entries or []:
            host = binding.get("HostIp")
            if host == "127.0.0.1":
                kind = "ipv4-loopback-exact"
            elif host == "::1":
                kind = "ipv6-loopback"
            elif host == "0.0.0.0":
                kind = "ipv4-wildcard"
            elif host == "::":
                kind = "ipv6-wildcard"
            elif host == "":
                kind = "unspecified"
            else:
                try:
                    ip = ipaddress.ip_address(host)
                    kind = ("other-loopback" if ip.is_loopback else
                            "other-wildcard" if ip.is_unspecified else "non-loopback")
                except (ValueError, TypeError):
                    kind = "invalid-address"
            port = binding.get("HostPort")
            valid_port = isinstance(port, str) and port.isascii() and port.isdigit() and 1 <= int(port) <= 65535
            category = kind + ("/fixed" if valid_port else "/dynamic-or-invalid")
            categories[category] = categories.get(category, 0) + 1
    return ", ".join(f"{key}={count}" for key, count in sorted(categories.items())) or "none"


def verify_port_bindings(configured, active, isolated=False):
    for bindings in active.values():
        for b in bindings or []:
            require(b["HostIp"] == "127.0.0.1" and b["HostPort"].isdigit()
                    and 1 <= int(b["HostPort"]) <= 65535, "Non-loopback or dynamic host binding")
    for port, bindings in configured.items():
        for b in bindings or []:
            require(b["HostIp"] in ("", "127.0.0.1") and b["HostPort"].isdigit()
                    and 1 <= int(b["HostPort"]) <= 65535,
                    "Unsafe configured host binding")
            require({"HostIp": "127.0.0.1", "HostPort": b["HostPort"]} in (active.get(port) or [])
                    or (isolated and not active.get(port)),
                    "Configured port does not match active loopback binding")


# Docker Desktop may ignore a bridge's default bind address. This private
# Unix-socket adapter is used only for the empty Supabase CLI startup. It
# makes the two intended port bindings explicit before the daemon creates
# either container; existing inspect/isolation guards still have to pass.
CREATE_PATH = re.compile(r"/(?:v[0-9]+\.[0-9]+/)?containers/create")
HIJACK_PATH = re.compile(r"/(?:v[0-9]+\.[0-9]+/)?(?:containers/[A-Za-z0-9_.-]+/attach|exec/[a-f0-9]+/start)")
BOOT_SERVICES = {"db", "kong", "auth", "rest", "storage", "imgproxy"}


def helper_mount_source(project, root, source):
    require(isinstance(source, str) and source, "Unknown temporary helper mount source")
    if source.startswith("/"):
        require(root is not None and (Path(source).resolve() == root.resolve() or
                root.resolve() in Path(source).resolve().parents), "Temporary helper bind outside rehearsal root")
    else:
        require(re.fullmatch(r"[A-Za-z0-9_.-]+_" + re.escape(project), source) is not None,
                "Temporary helper volume outside rehearsal scope")


def explicit_bootstrap_bindings(project, expected, target, payload, root=None, helper_name=None):
    parsed = urlsplit(target)
    require(CREATE_PATH.fullmatch(parsed.path) is not None, "Unexpected container creation route")
    query = parse_qs(parsed.query, strict_parsing=True, keep_blank_values=True, max_num_fields=8)
    require(set(query) <= {"name", "platform"} and all(len(v) == 1 for v in query.values()),
            "Unexpected container creation query (unknown or repeated field)")
    data = unique_json(payload.decode("utf-8"))
    require(isinstance(data, dict) and isinstance(data.get("HostConfig"), dict), "Missing container host configuration")
    config = data["HostConfig"]
    require(not config.get("PublishAllPorts") and not config.get("Privileged"), "Unsafe temporary container flags")
    bindings = config.get("PortBindings") or {}
    require(isinstance(bindings, dict), "Unknown port binding shape")
    requested_name = query.get("name", [""])[0]
    if not requested_name:
        # Supabase CLI's one-shot initialization helpers can use Docker run
        # without --name. Accept only unpublished helpers with no dangerous
        # namespaces or host mounts. Give each an exact cleanup-scoped name.
        require(not bindings, "Unnamed temporary helper requested published ports")
        require(all(config.get(field) != "host" for field in ("NetworkMode", "PidMode", "IpcMode", "UTSMode", "UsernsMode")) and
                not config.get("VolumesFrom") and not config.get("Devices") and not config.get("DeviceRequests") and
                not config.get("CapAdd") and not config.get("SecurityOpt"), "Unsafe unnamed temporary helper configuration")
        for bind in config.get("Binds") or []:
            require(isinstance(bind, str) and ":" in bind, "Unsupported temporary helper bind format")
            helper_mount_source(project, root, bind.split(":", 1)[0])
        for mount in config.get("Mounts") or []:
            require(isinstance(mount, dict), "Unsupported temporary helper mount format")
            if mount.get("Type") in ("bind", "volume"):
                helper_mount_source(project, root, mount.get("Source"))
            else:
                require(mount.get("Type") == "tmpfs", "Unsupported temporary helper mount type")
        require(isinstance(helper_name, str) and re.fullmatch(r"supabase_helper[a-f0-9]{12}_" + re.escape(project), helper_name),
                "Temporary helper name not scoped")
        query["name"] = [helper_name]
        return "helper", None, data, parsed.path + "?" + urlencode(query, doseq=True)
    matched = re.fullmatch(r"/?supabase_([a-z]+)_" + re.escape(project), requested_name)
    require(matched is not None and matched[1] in BOOT_SERVICES, "Unexpected temporary container name")
    service = matched[1]
    if service not in expected:
        require(not bindings, "Unexpected published service port")
        return service, None, data, target
    internal_port, host_port = expected[service]
    require(set(bindings) == {internal_port}, "Unexpected reserved port inventory")
    entries = bindings[internal_port]
    require(isinstance(entries, list) and len(entries) == 1 and isinstance(entries[0], dict),
            "Unexpected reserved port mapping count")
    binding = entries[0]
    require(binding.get("HostIp", "") in ("", "127.0.0.1") and binding.get("HostPort") == str(host_port),
            "Unexpected requested bind address or port")
    binding["HostIp"] = "127.0.0.1"
    return service, host_port, data, target


def read_exact(stream, n):
    chunks = []
    while n:
        chunk = stream.read(min(n, 65536))
        require(chunk, "Incomplete local Docker request")
        chunks.append(chunk)
        n -= len(chunk)
    return b"".join(chunks)


def read_header_lines(stream):
    lines, total = [], 0
    while True:
        line = stream.readline(8193)
        require(line.endswith(b"\r\n") and len(line) <= 8192, "Malformed Docker HTTP header")
        total += len(line)
        require(total <= 65536, "Oversized Docker HTTP headers")
        if line == b"\r\n":
            return lines
        require(b":" in line and line[:1] not in (b" ", b"\t"), "Invalid Docker HTTP header")
        lines.append(line)


def body_size(headers):
    lengths = headers.get(b"content-length", [])
    encodings = headers.get(b"transfer-encoding", [])
    require(not (lengths and encodings) and len(lengths) <= 1 and len(encodings) <= 1,
            "Ambiguous Docker HTTP framing")
    if encodings:
        require(encodings == [b"chunked"], "Unsupported Docker transfer encoding")
        return None
    if not lengths:
        return 0
    require(lengths[0].isdigit() and len(lengths[0]) <= 10, "Invalid Docker content length")
    size = int(lengths[0])
    require(size <= 512 * CHUNK, "Oversized Docker request")
    return size


def forward_body(stream, send, size):
    if size is not None:
        while size:
            chunk = read_exact(stream, min(size, CHUNK))
            send(chunk)
            size -= len(chunk)
        return
    total = 0
    while True:
        line = stream.readline(4097)
        require(line.endswith(b"\r\n") and len(line) <= 4096, "Malformed Docker request chunk")
        length = line[:-2].split(b";", 1)[0]
        require(re.fullmatch(rb"[0-9a-fA-F]{1,8}", length) is not None, "Invalid Docker chunk length")
        n = int(length, 16)
        total += n
        require(total <= 512 * CHUNK, "Oversized Docker chunked body")
        send(line)
        if n == 0:
            for trailer in read_header_lines(stream):
                send(trailer)
            send(b"\r\n")
            return
        while n:
            chunk = read_exact(stream, min(n, CHUNK))
            send(chunk)
            n -= len(chunk)
        require(read_exact(stream, 2) == b"\r\n", "Malformed Docker chunk terminator")
        send(b"\r\n")


class DockerBindProxy:
    def __init__(self, daemon_path, project, expected, root=None):
        self.daemon_path, self.project, self.expected, self.root = daemon_path, project, expected, root
        self.accepted = set()
        self.helpers = set()
        self.errors = []
        self.lock = threading.Lock()
        self.temp = None
        self.server = None
        self.thread = None

    def __enter__(self):
        require(stat.S_ISSOCK(os.stat(self.daemon_path).st_mode), "Docker context is not a local Unix socket")
        # macOS has a short AF_UNIX pathname limit. mkdtemp is private (0700).
        self.temp = tempfile.TemporaryDirectory(prefix="ctbind-", dir="/tmp")
        path = str(Path(self.temp.name) / "docker.sock")
        proxy = self
        class Server(socketserver.ThreadingUnixStreamServer):
            daemon_threads = True
            block_on_close = False
        class Handler(socketserver.BaseRequestHandler):
            def handle(self):
                proxy.handle(self.request)
        try:
            self.server = Server(path, Handler)
            os.chmod(path, 0o600)
            self.thread = threading.Thread(target=self.server.serve_forever, daemon=True)
            self.thread.start()
            self.url = "unix://" + path
            return self
        except BaseException:
            if self.server is not None:
                self.server.server_close()
            self.temp.cleanup()
            raise

    def __exit__(self, *_):
        if self.server is not None:
            self.server.shutdown()
            self.server.server_close()
        if self.thread is not None:
            self.thread.join()
        self.temp.cleanup()

    def check(self):
        with self.lock:
            require(not self.errors and self.accepted == set(self.expected),
                    "Explicit loopback container creation was not verified for both services")
        print("Explicit loopback container requests verified for database and API gateway.", flush=True)

    def connect_backend(self):
        backend = socket.socket(socket.AF_UNIX, socket.SOCK_STREAM)
        try:
            backend.settimeout(1200)
            backend.connect(self.daemon_path)
            return backend
        except BaseException:
            backend.close()
            raise

    def handle(self, client):
        backend = None
        sent = False
        try:
            client.settimeout(1200)
            # Unbuffered, so a Docker hijack can switch to raw bidirectional bytes.
            with client.makefile("rb", buffering=0) as stream:
                first = stream.readline(8193)
                if not first:
                    return
                require(first.endswith(b"\r\n") and len(first) <= 8192, "Malformed Docker HTTP request")
                request = first[:-2].decode("ascii").split(" ")
                require(len(request) == 3 and request[2] in ("HTTP/1.0", "HTTP/1.1") and
                        request[0] in {"GET", "HEAD", "POST", "PUT", "DELETE", "PATCH"} and
                        request[1].startswith("/") and not request[1].startswith("//"), "Unexpected Docker HTTP request")
                method, target, _ = request
                route = urlsplit(target)
                require(not route.scheme and not route.netloc and not route.fragment, "Unexpected Docker request destination")
                raw = read_header_lines(stream)
                headers = {}
                for line in raw:
                    key, value = line[:-2].split(b":", 1)
                    headers.setdefault(key.lower(), []).append(value.strip().lower())
                size = body_size(headers)
                upgrade = b"upgrade" in b",".join(headers.get(b"connection", [])).split(b",") or b"upgrade" in headers
                if upgrade:
                    require(HIJACK_PATH.fullmatch(route.path) is not None and not headers.get(b"transfer-encoding"),
                            "Unexpected Docker hijack route")
                if headers.get(b"expect"):
                    require(headers[b"expect"] == [b"100-continue"], "Unexpected Docker expectation")
                    client.sendall(b"HTTP/1.1 100 Continue\r\n\r\n")
                decoded = unquote(route.path)
                # Treat alternate spellings of the creation endpoint as creation,
                # then require the exact canonical path instead of passing them on.
                is_create = decoded.rstrip("/").endswith("/containers/create")
                payload = None
                if is_create:
                    require(method == "POST" and not upgrade and size is not None and size <= 4 * CHUNK,
                            "Unsupported Docker container create framing")
                    helper_name = f"supabase_helper{secrets.token_hex(6)}_{self.project}"
                    service, host_port, data, rewritten_target = explicit_bootstrap_bindings(
                        self.project, self.expected, target, read_exact(stream, size), self.root, helper_name)
                    if rewritten_target != target:
                        first = f"{method} {rewritten_target} {request[2]}\r\n".encode("ascii")
                    payload = json.dumps(data, separators=(",", ":")).encode("utf-8")
                    with self.lock:
                        if service == "helper":
                            require(helper_name not in self.helpers and len(self.helpers) < 20,
                                    "Too many temporary bootstrap helpers")
                            self.helpers.add(helper_name)
                            print("Verified unpublished one-shot CLI helper request.", flush=True)
                        if host_port is not None:
                            require(service not in self.accepted, "Repeated temporary published service creation")
                            self.accepted.add(service)
                backend = self.connect_backend()
                filtered = []
                for line in raw:
                    key = line.split(b":", 1)[0].lower()
                    if key in (b"expect", b"proxy-connection") or (key == b"connection" and not upgrade):
                        continue
                    if payload is not None and key in (b"content-length", b"transfer-encoding"):
                        continue
                    filtered.append(line)
                if not upgrade:
                    filtered.append(b"Connection: close\r\n")
                if payload is not None:
                    filtered.append(b"Content-Length: " + str(len(payload)).encode("ascii") + b"\r\n")
                backend.sendall(first + b"".join(filtered) + b"\r\n")
                if payload is not None:
                    backend.sendall(payload)
                else:
                    forward_body(stream, backend.sendall, size)
                sent = True
                if upgrade:
                    readers = [client, backend]
                    while backend in readers:
                        ready, _, _ = select.select(readers, [], [], 1200)
                        require(ready, "Local Docker hijack timed out")
                        for src in ready:
                            dst = backend if src is client else client
                            data = src.recv(65536)
                            if data:
                                dst.sendall(data)
                            else:
                                readers.remove(src)
                                try:
                                    dst.shutdown(socket.SHUT_WR)
                                except OSError:
                                    pass
                else:
                    # A single HTTP request per connection prevents an unparsed
                    # second create request passing through a reused socket.
                    while True:
                        data = backend.recv(65536)
                        if not data:
                            break
                        client.sendall(data)
        except (Failure, ValueError, KeyError, TypeError, UnicodeError, OSError) as exc:
            # Client cancellations after forwarding (e.g. Docker log streams)
            # are not a rejected creation request. Do not print daemon details.
            if not sent:
                with self.lock:
                    self.errors.append("request-rejected")
                print("Local Docker adapter rejected bootstrap request: " + (str(exc) if isinstance(exc, Failure) else "unsupported request or local socket error"), flush=True)
                try:
                    message = b'{"message":"Temporary Docker bootstrap request rejected"}'
                    client.sendall(b"HTTP/1.1 400 Bad Request\r\nConnection: close\r\nContent-Type: application/json\r\nContent-Length: " + str(len(message)).encode("ascii") + b"\r\n\r\n" + message)
                except OSError:
                    pass
        finally:
            if backend is not None:
                backend.close()


def verify_explicit_service_ports(service, expected, configured, active, isolated):
    # Docker may retain the explicit published configuration after moving to
    # the internal bridge, with zero active bindings. Never accept extras.
    actual_config = {k: v for k, v in configured.items() if v}
    actual_active = {k: v for k, v in active.items() if v}
    if service not in expected:
        require(not actual_config and not actual_active, "Unexpected published service port")
        return
    internal_port, host_port = expected[service]
    exact = {internal_port: [{"HostIp": "127.0.0.1", "HostPort": str(host_port)}]}
    require(actual_config == exact and (actual_active == exact or (isolated and not actual_active)),
            "Explicit service port configuration or active mapping differs")


class LocalStack:
    def __init__(self, synthetic=False):
        self.synthetic = synthetic
        self.name = "ctstorage_" + secrets.token_hex(8)
        self.network = self.name + "_net"
        self.bootstrap = self.name + "_bootstrap"
        self.members = None
        self.gateway = None
        self.storage_cid = None
        self.created_networks = []
        self.helper_names = set()
        self.root = Path(tempfile.mkdtemp(prefix="ctstorage-"))
        self.env = local_env()
        self.started = False
        self.cid = None

    def run(self, args, label, env=None):
        result = subprocess.run(args, cwd=self.root, env=self.env if env is None else env, capture_output=True, text=True,
                                timeout=1200)
        if result.returncode and args[:2] == ["supabase", "start"]:
            # Empty bootstrap has no backup data. Expose only allowlisted
            # startup failure categories and known container identities.
            detail = result.stdout + "\n" + result.stderr
            indicators = ("unhealthy", "health check", "healthcheck", "failed to connect",
                          "connection refused", "port is already allocated", "network is unreachable",
                          "error response from daemon", "permission denied", "failed to start",
                          "context deadline exceeded", "no route to host", "timed out",
                          "failed to initialize", "invalid configuration", "invalid mount")
            reasons = [word for word in indicators if word in detail.lower()]
            services = sorted(set(re.findall(r"supabase_(?:db|kong|auth|rest|storage|imgproxy|realtime|meta)_" +
                                            re.escape(self.name), detail)))
            print("Empty bootstrap categories: " + (", ".join(reasons) or "not classified"), flush=True)
            if services:
                print("Bootstrap services mentioned: " + ", ".join(v.removesuffix("_" + self.name) for v in services),
                      flush=True)
            if self.synthetic:
                # Runner-generated stack only, never the real backup. Print
                # short failure messages after stripping credential-bearing
                # lines, URLs, tokens, and terminal escape sequences.
                for raw in detail.splitlines()[-70:]:
                    line = re.sub(r"\x1b\[[0-9;]*m", "", raw).strip()
                    if not re.search(r"error|fail|unhealthy|refused|timeout|health|denied|invalid", line, re.I):
                        continue
                    if re.search(r"password|secret|apikey|api.key|token|authorization|bearer|jwt|postgresql://|postgres://", line, re.I):
                        continue
                    line = re.sub(r"https?://[^\s]+", "[local URL]", line)
                    line = re.sub(r"[A-Za-z0-9_-]{24,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]+", "[redacted JWT]", line)
                    print("Synthetic bootstrap detail: " + line[:250], flush=True)
        require(result.returncode == 0, label + " failed (exit " + str(result.returncode) + ")")
        return result.stdout

    def docker(self, *args):
        return self.run(["docker", *args], "Local Docker " + args[0])

    def supabase(self, *args):
        return self.run(["supabase", *args], "Local Supabase " + args[0])

    def linked_guard(self):
        require(not (self.root / "supabase/.temp/project-ref").exists(), "Unexpected linked project")

    def start(self):
        require(shutil.which("docker") and shutil.which("supabase"), "Docker and Supabase CLI are required")
        ctx = unique_json(self.docker("context", "inspect"))
        require(len(ctx) == 1 and ctx[0]["Endpoints"]["docker"]["Host"].startswith("unix:///"),
                "Non-local Docker context")
        daemon_path = ctx[0]["Endpoints"]["docker"]["Host"][len("unix://"):]
        self.supabase("init")
        config = self.root / "supabase/config.toml"
        text = config.read_text()
        text, count = re.subn(r"(?m)^project_id\s*=\s*.*$", 'project_id = "' + self.name + '"', text)
        require(count == 1, "Unexpected generated project configuration")
        # Reserve distinct ephemeral ports. Release just before startup, and fail if
        # the resulting bindings differ. No private data is loaded until verified.
        sockets = []
        try:
            for section in ("api", "db"):
                s = socket.socket()
                sockets.append(s)
                s.bind(("127.0.0.1", 0))
                port = s.getsockname()[1]
                if section == "api":
                    self.port = port
                else:
                    self.db_port = port
                pattern = rf"(?m)(^\[{section}\][^\S\n]*\n(?:(?!\[)[^\n]*\n)*?^port\s*=\s*)\d+"
                text, count = re.subn(pattern, lambda m: m.group(1) + str(port), text, count=1)
                require(count == 1, "Unexpected generated port configuration")
            text, count = re.subn(r'(?m)^file_size_limit\s*=\s*"[^"]+"', 'file_size_limit = "512MiB"', text, count=1)
            require(count == 1, "Unknown Storage size-limit setting")
            config.write_text(text)
        finally:
            for s in sockets:
                s.close()
        self.linked_guard()
        starthelp = self.supabase("start", "--help")
        require("--network-id" in starthelp and "--exclude" in starthelp
                and "--no-backup" in self.supabase("stop", "--help"), "Unsupported local CLI")
        match = re.search(r"Names of containers to not start\.\s*\[([^]]+)\]", starthelp, re.I)
        require(match is not None, "Cannot identify local CLI services")
        names = {x.strip() for x in match.group(1).split(",")}
        keep = {"kong", "gotrue", "postgrest", "storage-api"}
        require(keep <= names, "Missing required Storage services")
        # The Storage service can depend on the image transformation sidecar
        # during its own startup even when the replay uses ordinary object GET.
        if "imgproxy" in names:
            keep.add("imgproxy")
        # Bootstrap with no backup data, using loopback-only port publication.
        # The CLI checks the host PostgreSQL port during start and cannot do so
        # on Docker's internal-only bridge. Do not load any private bytes here.
        self.make_network(self.bootstrap, internal=False)
        self.started = True
        expected = {"db": ("5432/tcp", self.db_port), "kong": ("8000/tcp", self.port)}
        with DockerBindProxy(daemon_path, self.name, expected, root=self.root) as proxy:
            try:
                self.run(["supabase", "start", "--network-id", self.bootstrap, "--exclude", ",".join(sorted(names - keep))],
                         "Local Supabase start", env=self.env | {"DOCKER_HOST": proxy.url})
                proxy.check()
            finally:
                self.helper_names.update(proxy.helpers)
        require(not self.remaining_helpers(), "One-shot bootstrap helper remained after CLI startup")
        members = self.verify_network(self.bootstrap, internal=False)
        self.members = {item["Id"] for item in members}
        print("Verified empty bootstrap service bindings; preparing internal-only network.", flush=True)
        self.linked_guard()
        status = self.supabase("status", "-o", "env")
        env = dict(re.findall(r'^([A-Z_]+)="([^"\r\n]+)"$', status, re.M))
        require(env.get("API_URL") in (f"http://127.0.0.1:{self.port}", f"http://localhost:{self.port}"),
                "Unexpected local API origin")
        self.service = env.get("SERVICE_ROLE_KEY")
        self.anon = env.get("ANON_KEY")
        require(self.service and self.anon and self.service != self.anon, "Missing local API credentials")
        require(self.catalog() == {"buckets": [], "objects": []}, "Not an empty local Storage catalog")

        # Adopt the same known containers and DNS aliases on a new internal
        # bridge, then remove the bootstrap bridge entirely. No API uploads
        # occur until every container has exactly the verified internal network.
        self.make_network(self.network, internal=True)
        for item in members:
            name = item["Name"].removeprefix("/")
            aliases = set(item["NetworkSettings"]["Networks"][self.bootstrap].get("Aliases") or [])
            aliases.add(name)
            require(all(re.fullmatch(r"[A-Za-z0-9_.-]{1,128}", alias) for alias in aliases),
                    "Unexpected local network alias")
            flags = [arg for alias in sorted(aliases) for arg in ("--alias", alias)]
            self.docker("network", "connect", *flags, self.network, item["Id"])
        for item in members:
            self.docker("network", "disconnect", self.bootstrap, item["Id"])
        self.docker("network", "rm", self.bootstrap)
        self.created_networks.remove(self.bootstrap)
        self.verify_isolation()
        self.linked_guard()
        require(self.catalog() == {"buckets": [], "objects": []}, "Storage catalog changed before isolation")
        self.docker("exec", self.storage_cid, "node", "--version")
        print("Verified internal-only service network; bootstrap bridge removed; private replay may start.",
              flush=True)
        self.wait_gateway()

    def make_network(self, name, internal):
        flags = ["--internal"] if internal else []
        self.docker("network", "create", *flags, "-o",
                    "com.docker.network.bridge.host_binding_ipv4=127.0.0.1", name)
        self.created_networks.append(name)

    def verify_network(self, name, internal):
        info = unique_json(self.docker("network", "inspect", name))[0]
        require(info["Internal"] is internal and info["Driver"] == "bridge"
                and info["Options"].get("com.docker.network.bridge.host_binding_ipv4") == "127.0.0.1",
                "Local bridge isolation or binding differs from expected")
        containers = info["Containers"]
        require(containers and len(containers) <= 8, "Unexpected local network membership")
        members = unique_json(self.docker("inspect", *containers))
        require(len(members) == len(containers) and
                (self.members is None or {item["Id"] for item in members} == self.members),
                "Local service membership changed")
        kong = None
        self.cid = self.storage_cid = None
        for item in members:
            require(item["Name"] in {f"/supabase_{service}_{self.name}" for service in BOOT_SERVICES}, "Unrelated container in local network")
            host = item["HostConfig"]
            require(set(item["NetworkSettings"]["Networks"]) == {name} and item["State"]["Running"] and
                    not host.get("Privileged") and not host.get("PublishAllPorts") and
                    host.get("PidMode") != "host" and host.get("IpcMode") != "host",
                    "Unsafe container configuration")
            for mount in item["Mounts"]:
                if mount["Type"] == "bind":
                    source = Path(mount["Source"])
                    require(self.root.resolve() in source.resolve().parents, "Unexpected host bind mount")
                elif mount["Type"] == "volume":
                    require(mount.get("Name", "").endswith("_" + self.name), "Unexpected shared volume")
                else:
                    require(mount["Type"] == "tmpfs", "Unknown mount type")
            active = item["NetworkSettings"].get("Ports") or {}
            configured = host.get("PortBindings") or {}
            try:
                verify_port_bindings(configured, active, isolated=internal)
                service_id = item["Name"].removeprefix("/supabase_").removesuffix("_" + self.name)
                verify_explicit_service_ports(service_id, {"db": ("5432/tcp", self.db_port), "kong": ("8000/tcp", self.port)},
                                              configured, active, internal)
            except Failure:
                service = item["Name"].removeprefix("/supabase_").removesuffix("_" + self.name)
                if service not in {"db", "kong", "auth", "rest", "storage", "imgproxy"}:
                    service = "other-service"
                phase = "internal-only" if internal else "empty-bootstrap"
                print(f"Storage binding diagnostic: phase={phase}; service={service}; "
                      f"configured=[{binding_summary(configured)}]; active=[{binding_summary(active)}]",
                      flush=True)
                raise
            if item["Name"] == "/supabase_kong_" + self.name:
                kong = configured.get("8000/tcp") or []
                addr = item["NetworkSettings"]["Networks"][name]["IPAddress"]
                require(ipaddress.ip_address(addr).version == 4 and ipaddress.ip_address(addr).is_private,
                        "Gateway address not a private IPv4 endpoint")
                self.gateway = addr
            if item["Name"] == "/supabase_db_" + self.name:
                self.cid = item["Id"]
            if item["Name"] == "/supabase_storage_" + self.name:
                self.storage_cid = item["Id"]
        require(len(kong or []) == 1 and kong[0]["HostPort"] == str(self.port)
                and self.cid and self.storage_cid and self.gateway,
                "Local gateway binding or required service differs from expected")
        return members

    def verify_isolation(self):
        self.verify_network(self.network, internal=True)
        names = self.docker("network", "ls", "--format", "{{.Name}}").splitlines()
        require(self.bootstrap not in names, "Externally routed bootstrap network still exists")

    def wait_gateway(self):
        import time
        api = StorageAPI(self)
        for attempt in range(20):
            self.verify_isolation()
            try:
                api.exchange("GET", "bucket", self.service)
                return
            except Failure:
                if attempt == 19:
                    raise Failure("Internal Storage API did not become ready after isolation") from None
                time.sleep(2)

    def catalog(self):
        sql = """select json_build_object('buckets',coalesce((select json_agg(json_build_array(id,public) order by id) from storage.buckets),'[]'::json),'objects',coalesce((select json_agg(json_build_array(bucket_id,name,(metadata->>'size')::bigint,metadata->>'mimetype') order by bucket_id,name) from storage.objects),'[]'::json));"""
        return unique_json(self.docker("exec", self.cid, "psql", "-X", "-w", "-U", "postgres",
                                     "-d", "postgres", "-At", "-v", "ON_ERROR_STOP=1", "-c", sql))

    def remaining_helpers(self):
        if not self.helper_names:
            return []
        require(all(re.fullmatch(r"supabase_helper[a-f0-9]{12}_" + re.escape(self.name), name)
                    for name in self.helper_names), "Unexpected temporary helper cleanup identity")
        existing = set(self.docker("container", "ls", "-a", "--format", "{{.Names}}").splitlines())
        return sorted(existing & self.helper_names)

    def close(self):
        for name in self.remaining_helpers():
            self.docker("container", "rm", "-f", "-v", name)
        if self.started:
            self.supabase("stop", "--no-backup")
        for name in reversed(self.created_networks):
            self.docker("network", "rm", name)
        for kind in ("container", "volume", "network"):
            extra = ["-a"] if kind == "container" else []
            names = self.docker(kind, "ls", *extra,
                                "--format", "{{.Names}}" if kind == "container" else "{{.Name}}").splitlines()
            require(not any(self.name in n for n in names), "Temporary stack resource remains")
        shutil.rmtree(self.root)


# Run the request from inside the already verified Storage container (Node is
# its runtime), not from the host. Only the private gateway IPv4 is addressed.
# The stdin wire format is one JSON header line followed by exact request bytes.
# No secrets or object paths are included in docker exec command arguments.
NODE_TRANSPORT = r"""
const http = require('node:http');
const net = require('node:net');
const crypto = require('node:crypto');
const { once } = require('node:events');
const fatal = () => process.exit(1);
process.on('uncaughtException', fatal);
process.on('unhandledRejection', fatal);
setTimeout(fatal, 180000).unref();
(async () => {
  const input = process.stdin[Symbol.asyncIterator]();
  let buffer = Buffer.alloc(0), cut = -1;
  while (cut < 0) {
    const chunk = await input.next();
    if (chunk.done) return fatal();
    buffer = Buffer.concat([buffer, chunk.value]);
    cut = buffer.indexOf(10);
    if ((cut < 0 && buffer.length > 16384) || cut > 16384) return fatal();
  }
  const p = JSON.parse(buffer.subarray(0, cut));
  if (!net.isIPv4(p.host) || !['GET', 'POST'].includes(p.method) ||
      !p.path.startsWith('/storage/v1/') || !Number.isSafeInteger(p.length) ||
      p.length < 0 || p.length > 536870912 ||
      !Number.isSafeInteger(p.max_response) || p.max_response < 0 ||
      p.max_response > 536870912) return fatal();
  const req = http.request({host: p.host, port:8000, method:p.method, path:p.path,
    headers:{...p.headers, 'Content-Length':String(p.length)}}, res => {
    const hash = crypto.createHash('sha256');
    let size = 0;
    res.on('error', fatal);
    res.on('data', chunk => {
      size += chunk.length;
      if (size > p.max_response) return fatal();
      hash.update(chunk);
    });
    res.on('end', () => {
      process.stdout.write(JSON.stringify({status:res.statusCode, size,
        sha256:hash.digest('hex'), mime:res.headers['content-type'] || '',
        encoding:res.headers['content-encoding'] || 'identity'}) + '\n');
    });
  });
  req.on('error', fatal);
  req.setTimeout(120000, fatal);
  let count = 0;
  async function send(chunk) {
    count += chunk.length;
    if (count > p.length) return fatal();
    if (chunk.length && !req.write(chunk)) await once(req, 'drain');
  }
  await send(buffer.subarray(cut + 1));
  for (;;) {
    const chunk = await input.next();
    if (chunk.done) break;
    await send(chunk.value);
  }
  if (count !== p.length) return fatal();
  req.end();
})().catch(fatal);
"""


def transport(command, meta, body, env, cwd):
    proc = subprocess.Popen(command, cwd=cwd, env=env, stdin=subprocess.PIPE,
                            stdout=subprocess.PIPE, stderr=subprocess.DEVNULL)
    try:
        proc.stdin.write(json.dumps(meta, separators=(",", ":")).encode("ascii") + b"\n")
        if isinstance(body, bytes):
            proc.stdin.write(body)
        elif body is not None:
            for chunk in iter(lambda: body.read(CHUNK), b""):
                proc.stdin.write(chunk)
        proc.stdin.close()
        proc.stdin = None
        output, _ = proc.communicate(timeout=190)
        require(proc.returncode == 0 and 0 < len(output) < 4096, "Internal Storage transport failed")
        result = unique_json(output.decode())
        require(set(result) == {"status", "size", "sha256", "mime", "encoding"},
                "Unexpected internal Storage response")
        return result
    except (OSError, ValueError, subprocess.TimeoutExpired):
        raise Failure("Internal Storage transport failed") from None
    finally:
        if proc.poll() is None:
            proc.kill()
            proc.wait()


class StorageAPI:
    def __init__(self, stack):
        self.stack = stack
        self.service, self.anon = stack.service, stack.anon

    def exchange(self, method, path, key, body=None, length=0, headers=None, expected=(200,),
                 max_response=CHUNK):
        meta = {"host": self.stack.gateway, "method": method, "path": "/storage/v1/" + path,
                "length": length, "max_response": max_response,
                "headers": {"apikey": key, "Authorization": "Bearer " + key,
                            "Accept-Encoding": "identity"} | (headers or {})}
        result = transport(["docker", "exec", "-i", self.stack.storage_cid, "node", "-e", NODE_TRANSPORT],
                           meta, body, self.stack.env, self.stack.root)
        require(result["status"] in expected, "Unexpected local Storage HTTP " + str(result["status"]))
        require(result["encoding"].lower() == "identity", "Unexpected response encoding")
        return result

    def create(self, bucket, public):
        body = json.dumps({"id": bucket, "name": bucket, "public": public}).encode()
        self.exchange("POST", "bucket", self.service, body, len(body),
                      {"Content-Type": "application/json"}, (200, 201))

    def upload(self, key, obj):
        path, size, checksum, mime = obj
        require(digest_file(path) == (size, checksum), "Backup bytes changed before replay")
        with path.open("rb") as f:
            self.exchange("POST", "object/" + encoded(key), self.service, f, size,
                          {"Content-Type": mime, "x-upsert": "false"}, (200, 201))

    def download(self, key, obj, public):
        _, size, checksum, mime = obj
        prefix = "object/public/" if public else "object/authenticated/"
        result = self.exchange("GET", prefix + encoded(key), self.anon if public else self.service,
                               max_response=size)
        require(result["mime"].split(";")[0].strip().lower() == mime.lower(),
                "Storage delivery MIME differs from backup")
        require((result["size"], result["sha256"]) == (size, checksum), "Storage round-trip checksum differs")

    def reject_duplicate(self, key, mime):
        # Synthetic regression only: attempt an incompatible replacement of
        # an existing path using the same no-upsert API contract.
        body = b"synthetic attempted replacement (must be rejected)"
        self.exchange("POST", "object/" + encoded(key), self.service, body, len(body),
                      {"Content-Type": mime, "x-upsert": "false"}, (400, 409))

    def deny_private(self, key):
        for prefix in ("object/public/", "object/authenticated/"):
            self.exchange("GET", prefix + encoded(key), self.anon, expected=(400, 401, 403, 404))


def encoded(key):
    return "/".join(quote(x, safe="") for x in (key[0], *key[1].split("/")))


def replay(stack, buckets, objects):
    api = StorageAPI(stack)
    for bucket, public in buckets.items():
        api.create(bucket, public)
    for key, obj in objects.items():
        stack.verify_isolation()
        api.upload(key, obj)
    stack.verify_isolation()
    if stack.synthetic:
        key = next(iter(objects))
        api.reject_duplicate(key, objects[key][3])
        print("Duplicate upload denied without overwrite; original bytes will be rechecked.",
              flush=True)
    actual = stack.catalog()
    require({tuple(b) for b in actual["buckets"]} == set(buckets.items()) and
            len(actual["buckets"]) == len(buckets), "Restored bucket inventory differs")
    require({tuple(o) for o in actual["objects"]} ==
            {(b, n, o[1], o[3]) for (b, n), o in objects.items()} and
            len(actual["objects"]) == len(objects), "Restored object inventory differs")
    for index, (key, obj) in enumerate(objects.items(), 1):
        stack.verify_isolation()
        api.download(key, obj, False)
        if buckets[key[0]]:
            api.download(key, obj, True)
        else:
            api.deny_private(key)
        print(f"Storage object round-trip verified: {index}/{len(objects)}", flush=True)
    stack.verify_isolation()
    return {"storage_api_restore_tested": True, "storage_files_verified": len(objects),
            "storage_bytes": sum(o[1] for o in objects.values()),
            "public_objects_verified": sum(buckets[b] for b, _ in objects),
            "private_objects_verified": sum(not buckets[b] for b, _ in objects),
            "storage_bucket_flags_verified": len(buckets),
            "logical_database_restore_tested_here": False, "hosted_changes": False}


def synthetic_backup(root, large=False):
    buckets = [{"id": "public-media", "public": True}, {"id": "private-media", "public": False}]
    items = [("public-media", "nested/space test.txt", b"public fixture\n", "text/plain"),
             ("private-media", "audio/example.bin", bytes(range(256)) * 1024, "application/octet-stream")]
    inventory, copy = [], []
    for b, name, data, mime in items:
        path = root / "storage" / b / name
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_bytes(data)
        inventory.append({"bucket": b, "name": name, "size": str(len(data))})
        copy.append("\t".join([b, name, json.dumps({"size": len(data), "mimetype": mime})]))
    if large:
        # 253 MiB exceeds the total of the pinned 46-object snapshot. A single
        # successful transfer therefore covers its worst possible object size.
        b, name, mime = "private-media", "recordings/large-replay.mp4", "video/mp4"
        path = root / "storage" / b / name
        path.parent.mkdir(parents=True, exist_ok=True)
        block = bytes(range(256)) * (CHUNK // 256)
        with path.open("xb") as f:
            for _ in range(253):
                f.write(block)
        size = 253 * CHUNK
        inventory.append({"bucket": b, "name": name, "size": str(size)})
        copy.append("\t".join([b, name, json.dumps({"size": size, "mimetype": mime})]))
    (root / "data.sql").write_text('COPY "storage"."objects" ("bucket_id", "name", "metadata") FROM stdin;\n' +
                                   "\n".join(copy) + "\n\\.\n")
    for name in ("roles.sql", "schema.sql", "rollback-reference.json", "managed-schema-reference.sql"):
        (root / name).write_text("synthetic fixture\n")
    (root / "inventory.json").write_text(json.dumps({"buckets": buckets, "objects": inventory, "counts": {}}))
    manifest = []
    for file in root.rglob("*"):
        if file.is_file():
            size, checksum = digest_file(file)
            manifest.append({"path": str(file.relative_to(root)), "bytes": size, "sha256": checksum})
    (root / "checksums.json").write_text(json.dumps(manifest))
    (root / "receipt.json").write_text(json.dumps({"counts": {}, "storage_files": len(inventory),
                                                    "storage_bytes": sum(int(i["size"]) for i in inventory),
                                                    "storage_buckets": len(buckets)}))


def transport_self_test():
    # The Node runtime is in the actual Storage container; CI also has Node
    # locally so exercise its framing/streaming on generated bytes first.
    node = shutil.which("node")
    if not node:
        print("Host Node unavailable; in-container transport will be verified by synthetic integration.",
              flush=True)
        return
    from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
    import threading
    payload = bytes(range(256)) * 8193
    class Handler(BaseHTTPRequestHandler):
        def log_message(self, *args):
            pass
        def do_POST(self):
            data = self.rfile.read(int(self.headers["Content-Length"]))
            self.send_response(201 if data == payload and self.path == "/storage/v1/object/test.bin" else 400)
            self.end_headers()
        def do_GET(self):
            if self.path == "/storage/v1/redirect":
                self.send_response(302)
                self.send_header("Location", "http://127.0.0.1:" + str(server.server_port) + "/storage/v1/object")
                self.end_headers()
                return
            self.send_response(200)
            self.send_header("Content-Type", "application/octet-stream")
            self.send_header("Content-Length", str(len(payload)))
            self.end_headers()
            try:
                self.wfile.write(payload)
            except OSError:
                pass
    with ThreadingHTTPServer(("127.0.0.1", 0), Handler) as server:
        thread = threading.Thread(target=server.serve_forever, daemon=True)
        thread.start()
        cmd = [node, "-e", NODE_TRANSPORT.replace("port:8000", f"port:{server.server_port}", 1)]
        meta = {"host": "127.0.0.1", "path": "/storage/v1/object/test.bin",
                "method": "POST", "length": len(payload), "max_response": CHUNK, "headers": {}}
        try:
            import io
            post = transport(cmd, meta, io.BytesIO(payload), local_env(), Path.cwd())
            require(post["status"] == 201, "Internal streaming upload fixture failed")
            get = meta | {"method": "GET", "length": 0, "max_response": len(payload)}
            result = transport(cmd, get, None, local_env(), Path.cwd())
            require(result["size"] == len(payload) and result["sha256"] == hashlib.sha256(payload).hexdigest(),
                    "Internal streaming download fixture failed")
            redirect = transport(cmd, get | {"path": "/storage/v1/redirect"}, None, local_env(), Path.cwd())
            require(redirect["status"] == 302, "Unexpected transport redirect following")
            for bad in (get | {"max_response": 1}, get | {"path": "http://example.invalid/"},
                        get | {"host": "example.invalid"}):
                try:
                    transport(cmd, bad, None, local_env(), Path.cwd())
                except Failure:
                    pass
                else:
                    raise Failure("Unsafe transport fixture accepted")
        finally:
            server.shutdown()
            thread.join()
    print("Internal transport streaming, exact digest, redirect refusal and response limit tests passed.", flush=True)


def copy_header_self_test(root):
    path = root / "copy-header-fixture.sql"
    row = 'public-media\tfile.txt\t{"size": 3, "mimetype": "text/plain"}\n'
    terminator = "\\.\n"
    headers = [
        'COPY storage.objects (bucket_id, name, metadata) FROM stdin;\n',
        'COPY "storage"."objects" ("bucket_id", "name", "metadata") FROM stdin;\n',
        'COPY "storage".objects (bucket_id, "name", metadata) FROM stdin; \n',
    ]
    other = 'COPY "public"."example" ("body") FROM stdin;\n'
    expected = {("public-media", "file.txt"): (3, "text/plain")}
    for header in headers:
        # Header-like text inside another table's COPY must be ignored.
        path.write_text(other + headers[1] + terminator + header + row + terminator)
        require(dump_objects(path) == expected, "Quoted/unquoted COPY fixture failed")
    reordered = 'COPY "storage"."objects" ("metadata", "name", "bucket_id") FROM stdin;\n'
    path.write_text(reordered + '{"size": 3, "mimetype": "text/plain"}\tfile.txt\tpublic-media\n' + terminator)
    require(dump_objects(path) == expected, "Reordered COPY columns failed")
    good = headers[1] + row + terminator
    cases = (
        other + headers[1] + terminator,  # no real Storage header
        headers[1] + row,                # truncated target
        good + other + "unfinished\n",  # truncated other table
        good + good,                     # duplicated target
        headers[1] + row + row + terminator,  # duplicate object
        'COPY "storage"."objects" ("bucket_id", "name", "name") FROM stdin;\n' + terminator,
        'COPY "storage"."objects" ("bucket_id", "name") FROM stdin;\n' + terminator,
        'COPY "storage"."objects" ("bucket_id", "name", "metadata") FROM stdin WITH CSV;\n',
        'COPY "Storage"."objects" ("bucket_id", "name", "metadata") FROM stdin;\n' + row + terminator,
        headers[1] + "bad\trow\n" + terminator,
        terminator + good,
    )
    for invalid in cases:
        path.write_text(invalid)
        try:
            dump_objects(path)
        except Failure:
            pass
        else:
            raise Failure("Invalid or ambiguous COPY fixture accepted")
    path.unlink()
    print("Storage COPY header tests passed: quoted/unquoted/mixed, reordered and unrelated blocks; 11 unsafe cases rejected.", flush=True)


def docker_bind_proxy_self_test():
    from http.client import HTTPConnection
    from http.server import BaseHTTPRequestHandler
    import copy
    project = "ctstorage_fixture"
    expected = {"db": ("5432/tcp", 31001), "kong": ("8000/tcp", 31002)}
    target = f"/v1.43/containers/create?name=supabase_db_{project}"
    base = {"Image": "fixture", "Env": ["FIXTURE=keep"], "HostConfig": {"PortBindings": {"5432/tcp": [{"HostIp": "", "HostPort": "31001"}]}},
            "NetworkingConfig": {"EndpointsConfig": {"bootstrap": {}}}}
    service, port, result, route = explicit_bootstrap_bindings(project, expected, target, json.dumps(base).encode())
    require(service == "db" and port == 31001 and route == target and result["HostConfig"]["PortBindings"]["5432/tcp"][0]["HostIp"] == "127.0.0.1" and
            result["Env"] == base["Env"] and result["NetworkingConfig"] == base["NetworkingConfig"], "Explicit binding transformation failed")
    unsafe = []
    for address in ("0.0.0.0", "::", "192.0.2.1", "::1"):
        item = copy.deepcopy(base)
        item["HostConfig"]["PortBindings"]["5432/tcp"][0]["HostIp"] = address
        unsafe.append((target, item))
    for field, value in (("PublishAllPorts", True), ("Privileged", True), ("PortBindings", {}),
                         ("PortBindings", {"5432/tcp": [{"HostPort": "1234"}]}),
                         ("PortBindings", {"5432/tcp": [{"HostPort": "31001"}, {"HostPort": "31001"}]})):
        item = copy.deepcopy(base)
        item["HostConfig"][field] = value
        unsafe.append((target, item))
    unsafe += [(target.replace(project, "other"), base), (target.replace("supabase_db_", "supabase_storage_"), base),
               (target.replace("containers/create", "containers/%63reate"), base)]
    helper_target = "/v1.43/containers/create?platform=linux%2Famd64"
    helper_name = f"supabase_helper0123456789ab_{project}"
    helper = {"Image": "fixture", "HostConfig": {"PortBindings": {}, "AutoRemove": True}}
    hs, hp, hd, hr = explicit_bootstrap_bindings(project, expected, helper_target, json.dumps(helper).encode(), helper_name=helper_name)
    require(hs == "helper" and hp is None and hd == helper and parse_qs(urlsplit(hr).query)["name"] == [helper_name],
            "Unnamed helper scoping failed")
    unsafe += [(helper_target, base), (target + "&name=other", base), (target + "&unknown=x", base)]
    for key, value in (("NetworkMode", "host"), ("Binds", ["/etc:/data"]), ("Devices", [{}]), ("PublishAllPorts", True)):
        bad = copy.deepcopy(helper)
        bad["HostConfig"][key] = value
        unsafe.append((helper_target, bad))
    for url, item in unsafe:
        try:
            explicit_bootstrap_bindings(project, expected, url, json.dumps(item).encode(), helper_name=helper_name)
        except Failure:
            pass
        else:
            raise Failure("Unsafe bootstrap request accepted")

    received = []
    try:
        with socket.socket(socket.AF_UNIX, socket.SOCK_STREAM):
            pass
        unix_fixture = True
    except PermissionError:
        unix_fixture = False
    class Server(socketserver.ThreadingUnixStreamServer if unix_fixture else socketserver.ThreadingTCPServer):
        daemon_threads = True
    class TCPFixtureProxy(DockerBindProxy):
        # Only mock-test transport. Production instantiates DockerBindProxy
        # directly and requires a real local Unix socket, never a TCP daemon.
        def __enter__(self):
            proxy = self
            class Handler(socketserver.BaseRequestHandler):
                def handle(self):
                    proxy.handle(self.request)
            self.server = Server(("127.0.0.1", 0), Handler)
            self.thread = threading.Thread(target=self.server.serve_forever, daemon=True)
            self.thread.start()
            return self
        def __exit__(self, *_):
            self.server.shutdown()
            self.server.server_close()
            self.thread.join()
        def connect_backend(self):
            return socket.create_connection(self.daemon_path, timeout=5)
    ProxyFixture = DockerBindProxy if unix_fixture else TCPFixtureProxy
    def endpoint(proxy):
        return proxy.url[len("unix://"):] if unix_fixture else proxy.server.server_address
    class Daemon(BaseHTTPRequestHandler):
        protocol_version = "HTTP/1.1"
        def log_message(self, *_):
            pass
        def answer(self, code, data):
            self.send_response(code)
            self.send_header("Content-Length", str(len(data)))
            self.send_header("Connection", "close")
            self.end_headers()
            self.wfile.write(data)
            self.close_connection = True
        def do_GET(self):
            require(self.headers.get("Connection") == "close", "Docker connection was not scoped to one request")
            self.answer(200, b"OK")
        def do_POST(self):
            if self.path.endswith("/attach"):
                self.send_response(101)
                self.send_header("Connection", "Upgrade")
                self.send_header("Upgrade", "tcp")
                self.end_headers()
                self.wfile.flush()
                self.connection.sendall(self.connection.recv(4))
                self.close_connection = True
                return
            payload = json.loads(self.rfile.read(int(self.headers["Content-Length"])))
            received.append((self.path, payload))
            self.answer(201, b'{}')
        def do_PUT(self):
            require(self.headers.get("Transfer-Encoding") == "chunked", "Docker chunk framing changed")
            require(self.rfile.read(14) == b"4\r\nDATA\r\n0\r\n\r\n", "Docker chunk bytes changed")
            self.answer(200, b"OK")
    class Client(HTTPConnection):
        def __init__(self, path):
            super().__init__("docker", timeout=5)
            self.path = path
        def connect(self):
            self.sock = socket.socket(socket.AF_UNIX if unix_fixture else socket.AF_INET, socket.SOCK_STREAM)
            self.sock.settimeout(5)
            self.sock.connect(self.path)
    def request(proxy, method, route, body=None):
        c = Client(endpoint(proxy))
        try:
            c.request(method, route, body=body, headers={"Content-Type": "application/json"} if body is not None else {})
            r = c.getresponse()
            return r.status, r.read()
        finally:
            c.close()
    with tempfile.TemporaryDirectory(prefix="cttest-", dir="/tmp") as directory:
        path = str(Path(directory) / "daemon.sock")
        server = Server(path if unix_fixture else ("127.0.0.1", 0), Daemon)
        daemon = path if unix_fixture else server.server_address
        thread = threading.Thread(target=server.serve_forever, daemon=True)
        thread.start()
        try:
            with ProxyFixture(daemon, project, expected) as proxy:
                require(request(proxy, "GET", "/_ping") == (200, b"OK"), "Docker ping relay failed")
                require(request(proxy, "POST", target, json.dumps(base)) == (201, b"{}"), "Docker DB create relay failed")
                api = copy.deepcopy(base)
                api["HostConfig"]["PortBindings"] = {"8000/tcp": [{"HostPort": "31002"}]}
                require(request(proxy, "POST", target.replace("supabase_db_", "supabase_kong_"), json.dumps(api)) == (201, b"{}"), "Docker gateway create relay failed")
                require(len(received) == 2 and all(next(iter(p["HostConfig"]["PortBindings"].values()))[0]["HostIp"] == "127.0.0.1" for _, p in received), "Daemon did not receive explicit loopback bindings")
                require(request(proxy, "POST", helper_target, json.dumps(helper)) == (201, b"{}"), "Unnamed Docker helper relay failed")
                require(len(received) == 3 and len(proxy.helpers) == 1 and received[-1][1] == helper and
                        parse_qs(urlsplit(received[-1][0]).query)["name"][0] in proxy.helpers, "Unnamed helper not scoped before forwarding")
                c = Client(endpoint(proxy))
                try:
                    c.request("PUT", "/containers/fixture/archive", body=iter([b"DATA"]), encode_chunked=True)
                    r = c.getresponse()
                    require(r.status == 200 and r.read() == b"OK", "Chunked request relay failed")
                finally:
                    c.close()
                with socket.socket(socket.AF_UNIX if unix_fixture else socket.AF_INET, socket.SOCK_STREAM) as c:
                    c.settimeout(5)
                    c.connect(endpoint(proxy))
                    c.sendall(b"POST /v1.43/containers/fixture/attach HTTP/1.1\r\nHost: docker\r\nConnection: Upgrade\r\nUpgrade: tcp\r\nContent-Length: 0\r\n\r\n")
                    with c.makefile("rb", buffering=0) as stream:
                        require(b"101" in stream.readline(), "Docker hijack handshake failed")
                        read_header_lines(stream)
                        c.sendall(b"ECHO")
                        require(read_exact(stream, 4) == b"ECHO", "Docker hijack relay failed")
                proxy.check()
            with ProxyFixture(daemon, project, expected) as proxy:
                # The adapter must reject unsafe requests before reaching daemon.
                require(request(proxy, "POST", unsafe[0][0], json.dumps(unsafe[0][1]))[0] == 400 and len(received) == 3,
                        "Unsafe container creation reached mock daemon")
                require(request(proxy, "POST", target.replace("containers/create", "containers/%63reate"), json.dumps(base))[0] == 400 and len(received) == 3,
                        "Encoded container create bypassed adapter")
        finally:
            server.shutdown()
            server.server_close()
            thread.join()
    print("Explicit Docker binding tests passed: 19 unsafe requests denied, unpublished unnamed helper scoped; " +
          ("Unix-socket" if unix_fixture else "mock loopback TCP (Unix sockets unavailable here)") +
          " relay, chunked copy and hijack verified.", flush=True)


def self_test():
    docker_bind_proxy_self_test()
    with tempfile.TemporaryDirectory() as name:
        root = Path(name)
        copy_header_self_test(root)
        synthetic_backup(root)
        buckets, objects = load_backup(root, synthetic=True)
        require(len(buckets) == len(objects) == 2, "Fixture round-trip failed")
        require(encoded(("bucket", "a b/x?#.txt")) == "bucket/a%20b/x%3F%23.txt", "Path escaping failed")
        require(copy_value(r"a\tb\\c\x21") == "a\tb\\c!", "COPY unescape failed")
        for relative in ("../data.sql", "storage//x", "/etc/passwd"):
            try:
                safe_file(root, relative)
            except Failure:
                pass
            else:
                raise Failure("Unsafe path was accepted")
        path = next(iter(objects.values()))[0]
        path.write_bytes(b"tampered")
        try:
            load_backup(root, synthetic=True)
        except Failure:
            pass
        else:
            raise Failure("Corrupt backup was accepted")
    loopback = {"8000/tcp": [{"HostIp": "127.0.0.1", "HostPort": "12345"}]}
    require(binding_summary(loopback) == "ipv4-loopback-exact/fixed=1", "Loopback diagnostic failed")
    require(binding_summary({"x": [{"HostIp": "0.0.0.0", "HostPort": "1234"},
                                    {"HostIp": "::", "HostPort": ""},
                                    {"HostIp": "::1", "HostPort": "1234"},
                                    {"HostIp": "192.168.99.14", "HostPort": "1234"}]})
            == "ipv4-wildcard/fixed=1, ipv6-loopback/fixed=1, ipv6-wildcard/dynamic-or-invalid=1, non-loopback/fixed=1",
            "Redacted binding category diagnostics failed")
    require(binding_summary({"x": None}) == "none", "Empty binding diagnostic failed")
    print("Redacted binding diagnostics passed; strict isolation policy remains unchanged.", flush=True)
    expected_services = {"kong": ("8000/tcp", 12345)}
    verify_explicit_service_ports("kong", expected_services, loopback, loopback, False)
    verify_explicit_service_ports("kong", expected_services, loopback, {}, True)
    verify_explicit_service_ports("storage", expected_services, {}, {}, True)
    for service, configured, active, internal in (("kong", {}, loopback, False),
                                                   ("kong", loopback, {}, False),
                                                   ("storage", loopback, loopback, True),
                                                   ("kong", loopback, {**loopback, "9000/tcp": loopback["8000/tcp"]}, True)):
        try:
            verify_explicit_service_ports(service, expected_services, configured, active, internal)
        except Failure:
            pass
        else:
            raise Failure("Unexpected explicit port inventory accepted")
    verify_port_bindings(loopback, loopback)
    verify_port_bindings({"8000/tcp": [{"HostIp": "", "HostPort": "12345"}]}, loopback)
    for bad in ("0.0.0.0", "::", "192.168.1.1", ""):
        try:
            verify_port_bindings({}, {"8000/tcp": [{"HostIp": bad, "HostPort": "12345"}]})
        except Failure:
            pass
        else:
            raise Failure("Unsafe active binding accepted")
    verify_port_bindings(loopback, {}, isolated=True)
    try:
        verify_port_bindings(loopback, {})
    except Failure:
        pass
    else:
        raise Failure("Missing bootstrap port accepted")
    transport_self_test()
    print("Storage backup validation, path encoding, COPY decoding, tamper and port isolation tests passed.", flush=True)


def execute(root, synthetic=False, preflight=False):
    buckets, objects = load_backup(root, synthetic)
    print(f"Verified {len(objects)} Storage files, {sum(o[1] for o in objects.values())} bytes.", flush=True)
    if preflight:
        print("Offline preflight only. No API replay or hosted changes.")
        return
    if not synthetic:
        require(os.isatty(0) and input("Type REHEARSE STORAGE LOCAL: ") == "REHEARSE STORAGE LOCAL",
                "Local Storage replay not authorized")
    stack = LocalStack(synthetic=synthetic)
    try:
        print("Starting empty loopback-only bootstrap, then isolating the stack before replay.", flush=True)
        stack.start()
        receipt = replay(stack, buckets, objects)
    finally:
        print("Removing only the uniquely named disposable local stack.", flush=True)
        stack.close()
    receipt["temporary_local_environment_removed"] = True
    receipt["synthetic_fixture"] = synthetic
    receipt["backup_checksums_verified"] = True
    receipt["original_database_metadata_restored_here"] = False
    if not synthetic:
        receipt.update({"project": PROJECT, "backup_version": 4, "backup_finished_utc": FINISHED,
                        "backup_manifest_sha256": digest_file(root / "checksums.json")[1]})
    print(json.dumps(receipt, indent=2))


def main():
    os.umask(0o077)
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("backup", nargs="?", type=Path)
    group = parser.add_mutually_exclusive_group()
    group.add_argument("--self-test", action="store_true")
    group.add_argument("--synthetic", action="store_true")
    group.add_argument("--preflight-only", action="store_true")
    args = parser.parse_args()
    self_test()
    if args.self_test:
        require(args.backup is None, "Self-test does not accept a backup")
        return
    if args.synthetic:
        require(args.backup is None, "Synthetic mode does not accept a backup")
        with tempfile.TemporaryDirectory() as name:
            root = Path(name)
            synthetic_backup(root, large=True)
            execute(root, synthetic=True)
    else:
        root = args.backup
        if root is None:
            root = Path.home() / "Clear-Talks-backups"
            matches = []
            for path in root.glob("*/receipt.json"):
                if not path.is_symlink() and not path.parent.is_symlink():
                    try:
                        if unique_json(path.read_text()).get("finished_utc") == FINISHED:
                            matches.append(path.parent)
                    except (ValueError, OSError, Failure):
                        pass
            require(len(matches) == 1, "Expected one pinned backup; specify its folder")
            root = matches[0]
        execute(root.expanduser(), preflight=args.preflight_only)


if __name__ == "__main__":
    try:
        main()
    except Failure as exc:
        print("Stopped: " + str(exc))
        print("No hosted changes were made. Storage replay is not certified.")
        raise SystemExit(1) from None
    except Exception:
        # Never emit SQL rows, object names, credentials, or command stderr.
        print("Stopped: unexpected local error. No hosted changes were made.")
        raise SystemExit(1) from None

