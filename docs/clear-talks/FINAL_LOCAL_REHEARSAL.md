# Final local rehearsal (operator handoff)
This runbook consolidates the two independent local recovery proofs into a single Mac session. **Synthetic gate passed; run only when the Mac operator is ready and explicitly authorizes both local-only checkpoints.** No hosted service should be connected, changed, or promoted.

## Preflight and inputs
- The fixed backup is version 4, finished `2026-12-17T01:52:53.108154+00:00`, project `yqqzohrlhiitctwacdad`, 52 checksummed files/46 objects/264,727,670 Storage bytes.
- Download the saved standalone `clear_talks_recovery_check_v22.py` to Downloads. Its SHA-256 is `362f493d24af07065c3c5a83b1361cd76fbd96653c42f6c348962b3e604abea9`. This utility pins the successful 14-stage synthetic SQL candidate `3445d3c5ab957b54c885f763ff44535c06cf6eb3`.
- The existing checkout is `$HOME/clear-talks-pcr-rehearsal`; the Storage verifier is read from the exact corrected Git blob without a checkout/reset or changing the working tree. Both scripts verify the backup before starting Docker. If there are multiple copies of the backup, select one explicit verified folder for both tools.
- Docker must be running on the local machine. Supabase CLI is required; no hosted URI/password/key is needed. Keep the production site unchanged.

## One session, two explicit approvals
When ready, run the following sequence in a subshell. STORAGE_BLOB is the **exact corrected script blob**, based on the successful synthetic stress run 50388632676 with a parser-only compatibility correction verified by offline tests. Both preflights must pass before the real local rehearsals. The two original interactive confirmation prompts remain separate; they must not be piped, automated, or bypassed.

```zsh
(
  set -eu
  REPO="$HOME/clear-talks-pcr-rehearsal"
  RECOVERY="$HOME/Downloads/clear_talks_recovery_check_v22.py"
  STORAGE_BLOB='f83b1a3c6ad44e6f59700e6ad7880820568d8fc9'
  test "$(shasum -a 256 "$RECOVERY" | awk '{print $1}')" = '362f493d24af07065c3c5a83b1361cd76fbd96653c42f6c348962b3e604abea9'
  git -C "$REPO" fetch origin work/unified-newsroom-2026-12-15
  STORAGE="$(mktemp -t ct-storage-replay)"
  trap 'rm -f "$STORAGE"' EXIT
  git -C "$REPO" cat-file blob "$STORAGE_BLOB" > "$STORAGE"
  test "$(git hash-object "$STORAGE")" = "$STORAGE_BLOB"
  python3 "$RECOVERY" --repo "$REPO" --preflight-only
  python3 "$STORAGE" --preflight-only
  python3 "$RECOVERY" --repo "$REPO"
  python3 "$STORAGE"
)
```

Type `REHEARSE LOCAL` and, when prompted for the separate Storage rehearsal, `REHEARSE STORAGE LOCAL`. A nonzero exit stops the session; do not bypass a failed guard. Share only the two final safe receipts, not dumps, file paths, credentials, or private content. No production permission is granted by either receipt.

## Required evidence
Logical receipt: pinned v4 snapshot and 14 digest-matching ordered migrations, 18 independent production fingerprint matches, all original protected projections unchanged, all constraints/security/default-off checks passed, local environment removed, hosted changes false. Storage receipt: same v4 snapshot, 46 exact object paths, 264,727,670 bytes, complete inventory and bucket flag check, public reads and private denials, SHA-256 round trips, isolated network and local cleanup. The independent API recreation does not retain original object UUIDs/ownership/timestamps; logical restore preserves metadata separately. These are complementary tests, not a combined actual full-service recovery.

## Production gate before availability-only promotion (historical)
Read-only Vercel checks on 2026-12-18 still show the public alias on deployment `dpl_y2kRCvDEs8YrgT6n1o69Tn29zfSY` (main `f5c0140`), while production-target artifact `dpl_4Cwvutc5xeHfGhC8MGqLKSkY2hkA` (`6d2cee9`) is READY but not assigned the public alias. GitHub compare confirms the successful unified candidate `3445d3c` is 35 commits ahead of `6d2cee9`, zero behind, with exactly the 14 additive staged SQL files and no tracked migration file changes between them. This is ancestry evidence, not authorization to promote. Keep production unpublished feature switches and alias unchanged. After successful operator receipts, resolve the intended deployment/configuration pairing, inspect live public surfaces and authenticated owner access without synthetic publishing to production, then obtain explicit approval for any hosted change. No article uploads or production migration until release readiness is separately recorded.


## Isolated Storage stress replay passed — December 18

- [50388632676](https://github.com/0445968/02022/actions/runs/50388632676) passed on `df6224a377864b6b12f8d9d249d949ff2cff888e`; foundation [50388632731](https://github.com/0445968/02022/actions/runs/50388632731) also passed. The final test verified three generated files, 265,551,887 total bytes (including one 253 MiB private object, larger than the recorded real backup's entire Storage byte count), one public/two private, two bucket flags, actual Storage upload and exact hash download, anonymous private denial and duplicate no-upsert rejection followed by original-byte verification. The temporary local environment was removed. Both `synthetic_fixture: true` and `hosted_changes: false` were recorded.
- The previously accepted application and 14 staged SQL migrations have not changed: GitHub compare against `3445d3c` lists only test, workflow and documentation changes. Current production target remains separate from the live alias. [FINAL_LOCAL_REHEARSAL.md](FINAL_LOCAL_REHEARSAL.md) pins the actual tested Storage source and the verified local v22 file. Operator can perform both actual backup checks when back at the Mac, but real backup replay and production readiness remain unverified. No deployment or production writes were authorized or performed.

## Separate existing-release public availability incident (before promotion)

Before the separately authorized promotion, the live alias served an older frontend whose public media query is denied by the modern database. See [PUBLIC_AVAILABILITY_RECOVERY.md](PUBLIC_AVAILABILITY_RECOVERY.md) for the exact incident, read-only fingerprint and hosted build evidence, and the independent local smoke. Availability-only recovery is separate from the actual backup and unified rollout gates: it must preserve the existing database, not apply any unified SQL, and require its own verified artifact and explicit promotion approval. Do not perform the Mac rehearsals as a prerequisite merely to investigate the public outage; actual backup rehearsals remain mandatory for the unified rollout and historical upload approval.

## Current public availability update — December 18, 2026

The operator explicitly authorized the availability-only promotion of existing READY artifact `dpl_4Cwvutc5xeHfGhC8MGqLKSkY2hkA` (`6d2cee9365f048a6299873f3876f764165b2ac66`); Vercel confirms the public domain now routes to that artifact. Public English and Spanish homepages, representative published articles, and decoded Storage images passed direct live checks. Read-only database counts and access checks are unchanged; recent deployment error/fatal log query found no groups. See [PUBLIC_AVAILABILITY_RECOVERY.md](PUBLIC_AVAILABILITY_RECOVERY.md) for the precise scope and limitations.

This supersedes earlier alias/status observations only. No new SQL, configuration changes, unified activation or historical upload occurred. Actual v4 fourteen-stage SQL replay, actual Storage API byte replay and authorized authenticated owner/historical acceptance remain outstanding. Historical uploads and unified production migration remain blocked.

## Actual Mac preflight correction
The operator's v22 logical offline preflight passed all 14 pinned SQL files and the 52-file checksums, 33 managed table headers, both routine bodies and all 39 managed policies. The Storage verifier stopped before Docker with `Missing or unfinished Storage COPY`. The previous parser only recognized unquoted `storage.objects`; the logical verifier already supports quoted identifiers and found the Storage block. The corrected Storage parser supports lowercase quoted/unquoted identifiers, tracks unrelated COPY sections and refuses malformed, duplicate, truncated and unsupported cases. Prior transport, network isolation, inventory, byte integrity and non-overwrite gates are unchanged. Local offline tests passed; actual backup preflight and actual API replay remain unverified. The command above pins the corrected script blob and avoids Zsh variable-colon interpolation. The previously successful full synthetic Storage stress run was on the earlier parser; the new quoted-format fixture is covered by the corrected offline tests.
