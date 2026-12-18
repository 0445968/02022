#!/usr/bin/env python3
"""Replay verified Storage bytes in a fresh, disposable, unlinked local stack.

Never connect to a hosted service or import a SQL dump. This test complements,
not replaces, the isolated logical database restoration.
"""
import argparse
import hashlib
import http.client
import json
import os
from pathlib import Path
import re
import secrets
import shutil
import socket
import subprocess
import tempfile
from urllib.parse import quote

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


def dump_objects(path):
    rows, columns = {}, None
    seen = False
    # Never execute any part of the dump.
    with path.open(encoding="utf-8") as f:
        for physical in f:
            line = physical.rstrip("\r\n")
            if columns is None:
                m = re.fullmatch(r'COPY storage\.objects \(([^)]+)\) FROM stdin;', line)
                if m:
                    require(not seen, "Repeated Storage COPY")
                    seen = True
                    columns = [c.strip().strip('"') for c in m.group(1).split(",")]
                    require(len(columns) == len(set(columns)) and
                            {"bucket_id", "name", "metadata"} <= set(columns), "Invalid Storage COPY header")
                continue
            if line == r"\.":
                columns = None
                continue
            fields = line.split("\t")
            require(len(fields) == len(columns), "Invalid Storage COPY row")
            row = dict(zip(columns, fields))
            key = (copy_value(row["bucket_id"]), copy_value(row["name"]))
            metadata = unique_json(copy_value(row["metadata"]))
            mime = metadata.get("mimetype")
            require(isinstance(mime, str) and MIME.fullmatch(mime), "Unknown object MIME; refusing to guess")
            require(key not in rows, "Duplicate Storage COPY object")
            rows[key] = (int(metadata["size"]), mime)
    require(seen and columns is None, "Missing or unfinished Storage COPY")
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


def verify_port_bindings(configured, active):
    for bindings in active.values():
        for b in bindings or []:
            require(b["HostIp"] == "127.0.0.1" and b["HostPort"].isdigit()
                    and 1 <= int(b["HostPort"]) <= 65535, "Non-loopback or dynamic host binding")
    for port, bindings in configured.items():
        for b in bindings or []:
            require(b["HostIp"] in ("", "127.0.0.1") and b["HostPort"].isdigit()
                    and {"HostIp": "127.0.0.1", "HostPort": b["HostPort"]} in (active.get(port) or []),
                    "Configured port does not match active loopback binding")


class LocalStack:
    def __init__(self, synthetic=False):
        self.synthetic = synthetic
        self.name = "ctstorage_" + secrets.token_hex(8)
        self.network = self.name + "_net"
        self.root = Path(tempfile.mkdtemp(prefix="ctstorage-"))
        self.env = local_env()
        self.started = self.created = False
        self.cid = None

    def run(self, args, label):
        result = subprocess.run(args, cwd=self.root, env=self.env, capture_output=True, text=True,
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
        # Docker image downloads can occur before private data enters the stack.
        self.docker("network", "create", "--internal", "-o",
                    "com.docker.network.bridge.host_binding_ipv4=127.0.0.1", self.network)
        self.created = True
        self.started = True
        self.supabase("start", "--network-id", self.network, "--exclude", ",".join(sorted(names - keep)))
        self.verify_isolation()
        self.linked_guard()
        status = self.supabase("status", "-o", "env")
        env = dict(re.findall(r'^([A-Z_]+)="([^"\r\n]+)"$', status, re.M))
        require(env.get("API_URL") in (f"http://127.0.0.1:{self.port}", f"http://localhost:{self.port}"),
                "Unexpected local API origin")
        # The only accepted credentials come from the fresh unlinked local CLI.
        self.service, self.anon = env.get("SERVICE_ROLE_KEY"), env.get("ANON_KEY")
        require(self.service and self.anon and self.service != self.anon, "Missing local API credentials")
        require(self.catalog() == {"buckets": [], "objects": []}, "Not an empty local Storage catalog")

    def verify_isolation(self):
        info = unique_json(self.docker("network", "inspect", self.network))[0]
        require(info["Internal"] is True and info["Driver"] == "bridge"
                and info["Options"].get("com.docker.network.bridge.host_binding_ipv4") == "127.0.0.1",
                "Local network is not internal and loopback-only")
        containers = info["Containers"]
        require(containers and len(containers) <= 8, "Unexpected local network membership")
        members = unique_json(self.docker("inspect", *containers))
        kong = []
        for item in members:
            require(item["Name"].endswith("_" + self.name), "Unrelated container in local network")
            host = item["HostConfig"]
            require(set(item["NetworkSettings"]["Networks"]) == {self.network} and
                    not host.get("Privileged") and not host.get("PublishAllPorts") and
                    host.get("PidMode") != "host" and host.get("IpcMode") != "host",
                    "Unsafe container configuration")
            for mount in item["Mounts"]:
                # An empty CLI stack may mount its own temp config or a uniquely
                # named Docker volume. No backing host project or Docker socket.
                if mount["Type"] == "bind":
                    source = Path(mount["Source"])
                    require(self.root.resolve() in source.resolve().parents, "Unexpected host bind mount")
                elif mount["Type"] == "volume":
                    require(mount.get("Name", "").endswith("_" + self.name), "Unexpected shared volume")
                else:
                    require(mount["Type"] == "tmpfs", "Unknown mount type")
            active = item["NetworkSettings"].get("Ports") or {}
            configured = host.get("PortBindings") or {}
            verify_port_bindings(configured, active)
            if item["Name"] == "/supabase_kong_" + self.name:
                active = item["NetworkSettings"]["Ports"]
                kong = active.get("8000/tcp") or []
            if item["Name"] == "/supabase_db_" + self.name:
                self.cid = item["Id"]
        require(kong == [{"HostIp": "127.0.0.1", "HostPort": str(self.port)}] and self.cid,
                "Local gateway binding or database differs from expected")

    def catalog(self):
        sql = """select json_build_object('buckets',coalesce((select json_agg(json_build_array(id,public) order by id) from storage.buckets),'[]'::json),'objects',coalesce((select json_agg(json_build_array(bucket_id,name,(metadata->>'size')::bigint,metadata->>'mimetype') order by bucket_id,name) from storage.objects),'[]'::json));"""
        return unique_json(self.docker("exec", self.cid, "psql", "-X", "-w", "-U", "postgres",
                                     "-d", "postgres", "-At", "-v", "ON_ERROR_STOP=1", "-c", sql))

    def close(self):
        if self.started:
            self.supabase("stop", "--no-backup")
        if self.created:
            self.docker("network", "rm", self.network)
        for kind in ("container", "volume", "network"):
            extra = ["-a"] if kind == "container" else []
            names = self.docker(kind, "ls", *extra,
                                "--format", "{{.Names}}" if kind == "container" else "{{.Name}}").splitlines()
            require(not any(self.name in n for n in names), "Temporary stack resource remains")
        shutil.rmtree(self.root)


class StorageAPI:
    def __init__(self, port, service, anon):
        self.port, self.service, self.anon = port, service, anon

    def exchange(self, method, path, key, body=None, headers=None, expected=(200,)):
        conn = http.client.HTTPConnection("127.0.0.1", self.port, timeout=120)
        try:
            auth = {"apikey": key, "Authorization": "Bearer " + key, "Accept-Encoding": "identity"}
            conn.request(method, "/storage/v1/" + path, body=body, headers=auth | (headers or {}))
            response = conn.getresponse()
            require(response.status in expected, "Unexpected local Storage HTTP " + str(response.status))
            require(response.getheader("Content-Encoding", "identity").lower() == "identity",
                    "Unexpected response encoding")
            return conn, response
        except BaseException:
            conn.close()
            raise

    def create(self, bucket, public):
        body = json.dumps({"id": bucket, "name": bucket, "public": public}).encode()
        conn, response = self.exchange("POST", "bucket", self.service, body,
                                       {"Content-Type": "application/json"}, (200, 201))
        conn.close()

    def upload(self, key, obj):
        path, size, checksum, mime = obj
        # Recheck immediately before transmitting; no overwrite on conflicts.
        require(digest_file(path) == (size, checksum), "Backup bytes changed before replay")
        with path.open("rb") as f:
            conn, response = self.exchange("POST", "object/" + encoded(key), self.service, f,
                                           {"Content-Type": mime, "Content-Length": str(size),
                                            "x-upsert": "false"}, (200, 201))
            conn.close()

    def download(self, key, obj, public):
        _, size, checksum, mime = obj
        prefix = "object/public/" if public else "object/authenticated/"
        conn, response = self.exchange("GET", prefix + encoded(key), self.anon if public else self.service)
        try:
            h, count = hashlib.sha256(), 0
            require(response.getheader("Content-Type", "").split(";")[0].strip().lower() == mime.lower(),
                    "Storage delivery MIME differs from backup")
            for chunk in iter(lambda: response.read(CHUNK), b""):
                count += len(chunk)
                require(count <= size, "Unexpected extra object bytes")
                h.update(chunk)
            require((count, h.hexdigest()) == (size, checksum), "Storage round-trip checksum differs")
        finally:
            conn.close()

    def deny_private(self, key):
        for prefix in ("object/public/", "object/authenticated/"):
            conn, response = self.exchange("GET", prefix + encoded(key), self.anon,
                                           expected=(400, 401, 403, 404))
            conn.close()


def encoded(key):
    return "/".join(quote(x, safe="") for x in (key[0], *key[1].split("/")))


def replay(stack, buckets, objects):
    api = StorageAPI(stack.port, stack.service, stack.anon)
    for bucket, public in buckets.items():
        api.create(bucket, public)
    for key, obj in objects.items():
        api.upload(key, obj)
    stack.verify_isolation()
    actual = stack.catalog()
    require({tuple(b) for b in actual["buckets"]} == set(buckets.items()) and
            len(actual["buckets"]) == len(buckets), "Restored bucket inventory differs")
    require({tuple(o) for o in actual["objects"]} ==
            {(b, n, o[1], o[3]) for (b, n), o in objects.items()} and
            len(actual["objects"]) == len(objects), "Restored object inventory differs")
    for index, (key, obj) in enumerate(objects.items(), 1):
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


def synthetic_backup(root):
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
    (root / "data.sql").write_text("COPY storage.objects (bucket_id, name, metadata) FROM stdin;\n" +
                                   "\n".join(copy) + "\n\\.\n")
    for name in ("roles.sql", "schema.sql", "rollback-reference.json", "managed-schema-reference.sql"):
        (root / name).write_text("synthetic fixture\n")
    (root / "inventory.json").write_text(json.dumps({"buckets": buckets, "objects": inventory, "counts": {}}))
    manifest = [{"path": str(p.relative_to(root)), "bytes": digest_file(p)[0], "sha256": digest_file(p)[1]}
                for p in root.rglob("*") if p.is_file()]
    (root / "checksums.json").write_text(json.dumps(manifest))
    (root / "receipt.json").write_text(json.dumps({"counts": {}, "storage_files": len(items),
                                                    "storage_bytes": sum(len(i[2]) for i in items),
                                                    "storage_buckets": len(buckets)}))


def self_test():
    with tempfile.TemporaryDirectory() as name:
        root = Path(name)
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
    verify_port_bindings(loopback, loopback)
    verify_port_bindings({"8000/tcp": [{"HostIp": "", "HostPort": "12345"}]}, loopback)
    for bad in ("0.0.0.0", "::", "192.168.1.1", ""):
        try:
            verify_port_bindings({}, {"8000/tcp": [{"HostIp": bad, "HostPort": "12345"}]})
        except Failure:
            pass
        else:
            raise Failure("Unsafe active binding accepted")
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
        print("Starting a fresh unlinked loopback-only internal local stack.", flush=True)
        stack.start()
        receipt = replay(stack, buckets, objects)
    finally:
        print("Removing only the uniquely named disposable local stack.", flush=True)
        stack.close()
    receipt["temporary_local_environment_removed"] = True
    receipt["synthetic_fixture"] = synthetic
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
            synthetic_backup(root)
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
