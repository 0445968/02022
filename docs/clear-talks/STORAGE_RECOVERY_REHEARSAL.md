# Clear Talks Storage recovery rehearsal
## Scope and release gate
The v4 backup contains 46 verified Storage objects (264,727,670 bytes). Its logical database rehearsal matched the independently captured production fingerprint for 18 protected relations and preserved the protected projections of 116 application relations through the original ten candidate migrations. Those results do not prove that files can be recreated through Storage APIs.

The separate `scripts/clear-talks-storage-restore-check.py` utility verifies the pinned v4 snapshot, checks every manifest file, independently matches the Storage inventory to the text COPY records in `data.sql` without executing SQL, and replays bytes through a fresh local Supabase API. It preserves exact object paths, bucket public/private flags, content type, file length, and SHA-256; refuses overwrites; reads every object through the service API; tests public delivery of public objects and anonymous denial for private objects. It uses a uniquely named unlinked local stack with an internal Docker network and verified loopback-only bindings. No production credentials or hosted URLs are accepted. The synthetic workflow uses generated files only.

The logical backup's original object UUIDs, timestamps, ownership, application references, managed policies, and original role flags belong to the **separate** logical restore evidence. This fresh API replay does not preserve those values or establish an integrated logical-plus-object restore. Its receipt must not be interpreted as certification of a production recovery or approval to deploy.

## Operator instructions (hold until synthetic CI passes)
Run from the current rehearsal checkout on the Mac with Docker Desktop and the Supabase CLI available. First run the offline checks:
```sh
python3 "$HOME/clear-talks-pcr-rehearsal/scripts/clear-talks-storage-restore-check.py" --preflight-only
```
When the current synthetic Storage workflow has passed and local rehearsal is authorized, run without `--preflight-only`. Use the exact confirmation phrase the script prints. The tool uses its pinned backup timestamp, or accepts the explicit backup folder as a positional argument. Do not share backup inventory, dumps, keys, or object paths. Share only the counts/status receipt.

A failure is a failed or incomplete rehearsal. Do not bypass isolation checks. No production migration, article upload, external distribution, or deployment is authorized by this procedure.

## Status
- The foundation and complete synthetic platform acceptance on `3445d3c5ab957b54c885f763ff44535c06cf6eb3` passed (GitHub Actions runs 50294212410 and 50294212291). It includes historical publication browser acceptance, immutable video/Shorts/audio releases and revisions, caption tracks, transcript seeking, author/owner/public authorization, and exact approved bilingual RSS enclosure delivery.
- Offline Storage utility tests pass; the dedicated real synthetic Storage API round-trip is a separate pending CI gate. The actual v4 files remain on the operator's Mac and have not been replayed.

- Dedicated workflow 50295058903 completed its offline checks, then stopped during empty local Supabase startup (exit 1), before object replay. The next attempt retains isolation, includes the Storage image sidecar when listed by the CLI, and emits bounded empty-bootstrap diagnostics. Actual backup replay is not authorized yet.

- CI 50295769187 confirmed that the CLI’s empty bootstrap itself requires the host PostgreSQL port, which was unavailable on the internal Docker bridge (ECONNREFUSED); no replay took place. The next revision boots an empty loopback-only stack, preserves the observed service identities and aliases while moving all services to a separate internal-only bridge, and removes the externally routed bootstrap network before inspecting the empty catalog again. Each upload/download uses Node’s HTTP client inside the verified Storage service, with a bounded stdin/out protocol to the private gateway IP, no external URL, and exact streaming SHA-256. Rechecks network membership between objects. Offline protocol, port, and integrity fixtures passed; real synthetic replay remains pending. Do not run actual backup replay until that CI gate passes.


- **Real synthetic API PASS:** [50387970257](https://github.com/0445968/02022/actions/runs/50387970257), commit `31428dbcbb45b9d3ed66ba311558f213bd680f50`. Verified empty bootstrap removed, exact internal-only service network, two recreated objects (262,159 bytes), one public and one private, both bucket flags, exact SHA-256 reads, private anonymous denials, complete local resource cleanup, and no hosted changes. Foundation [50387970426](https://github.com/0445968/02022/actions/runs/50387970426) also passed. This is synthetic evidence, not replay of the actual v4 files.
- Strengthening before the final operator session: a generated 253 MiB private object (larger than the total of the real 46-object snapshot) stresses the streaming transport and configured upload limit; a mismatched same-path upload using `x-upsert: false` must be denied and original bytes must still match. The large manifest/size check passed locally; real CI stress replay is pending. Real receipts will separately identify the pinned snapshot, backup manifest checksum, and non-restoration of original database metadata here. See [FINAL_LOCAL_REHEARSAL.md](FINAL_LOCAL_REHEARSAL.md) for consolidated instructions after approval.
