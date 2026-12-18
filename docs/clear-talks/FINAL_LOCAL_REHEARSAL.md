# Final local rehearsal (operator handoff)
This runbook consolidates the two independent local recovery proofs into a single Mac session. **Do not run it before the assistant confirms the final synthetic gate and supplies an immutable Storage script source commit.** No hosted service should be connected, changed, or promoted.

## Preflight and inputs
- The fixed backup is version 4, finished `2026-12-17T01:52:53.108154+00:00`, project `yqqzohrlhiitctwacdad`, 52 checksummed files/46 objects/264,727,670 Storage bytes.
- Download the saved standalone `clear_talks_recovery_check_v22.py` to Downloads. Its SHA-256 is `362f493d24af07065c3c5a83b1361cd76fbd96653c42f6c348962b3e604abea9`. This utility pins the successful 14-stage synthetic SQL candidate `3445d3c5ab957b54c885f763ff44535c06cf6eb3`.
- The existing checkout is `$HOME/clear-talks-pcr-rehearsal`; the Storage verifier is read from the exact approved commit without a checkout/reset or changing the working tree. Both scripts verify the backup before starting Docker. If there are multiple copies of the backup, select one explicit verified folder for both tools.
- Docker must be running on the local machine. Supabase CLI is required; no hosted URI/password/key is needed. Keep the production site unchanged.

## One session, two explicit approvals
Once approved, run the following sequence in a subshell. Replace STORAGE_SOURCE with the **exact full 40-character commit SHA supplied after synthetic CI passes** (not the branch name or a moving HEAD). Both preflights must pass before the real local rehearsals. The two original interactive confirmation prompts remain separate; they must not be piped, automated, or bypassed.

```zsh
(
  set -eu
  REPO="$HOME/clear-talks-pcr-rehearsal"
  RECOVERY="$HOME/Downloads/clear_talks_recovery_check_v22.py"
  STORAGE_SOURCE='REPLACE_WITH_APPROVED_COMMIT_SHA'
  test "$STORAGE_SOURCE" != 'REPLACE_WITH_APPROVED_COMMIT_SHA'
  test "$(shasum -a 256 "$RECOVERY" | awk '{print $1}')" = '362f493d24af07065c3c5a83b1361cd76fbd96653c42f6c348962b3e604abea9'
  git -C "$REPO" fetch origin work/unified-newsroom-2026-12-15
  STORAGE="$(mktemp -t ct-storage-replay)"
  trap 'rm -f "$STORAGE"' EXIT
  git -C "$REPO" show "$STORAGE_SOURCE:scripts/clear-talks-storage-restore-check.py" > "$STORAGE"
  python3 "$RECOVERY" --repo "$REPO" --preflight-only
  python3 "$STORAGE" --preflight-only
  python3 "$RECOVERY" --repo "$REPO"
  python3 "$STORAGE"
)
```

Type `REHEARSE LOCAL` and, when prompted for the separate Storage rehearsal, `REHEARSE STORAGE LOCAL`. A nonzero exit stops the session; do not bypass a failed guard. Share only the two final safe receipts, not dumps, file paths, credentials, or private content. No production permission is granted by either receipt.

## Required evidence
Logical receipt: pinned v4 snapshot and 14 digest-matching ordered migrations, 18 independent production fingerprint matches, all original protected projections unchanged, all constraints/security/default-off checks passed, local environment removed, hosted changes false. Storage receipt: same v4 snapshot, 46 exact object paths, 264,727,670 bytes, complete inventory and bucket flag check, public reads and private denials, SHA-256 round trips, isolated network and local cleanup. The independent API recreation does not retain original object UUIDs/ownership/timestamps; logical restore preserves metadata separately. These are complementary tests, not a combined actual full-service recovery.

## Production gate (separate)
Read-only Vercel checks on 2026-12-18 still show the public alias on deployment `dpl_y2kRCvDEs8YrgT6n1o69Tn29zfSY` (main `f5c0140`), while production-target artifact `dpl_4Cwvutc5xeHfGhC8MGqLKSkY2hkA` (`6d2cee9`) is READY but not assigned the public alias. GitHub compare confirms the successful unified candidate `3445d3c` is 35 commits ahead of `6d2cee9`, zero behind, with exactly the 14 additive staged SQL files and no tracked migration file changes between them. This is ancestry evidence, not authorization to promote. Keep production unpublished feature switches and alias unchanged. After successful operator receipts, resolve the intended deployment/configuration pairing, inspect live public surfaces and authenticated owner access without synthetic publishing to production, then obtain explicit approval for any hosted change. No article uploads or production migration until release readiness is separately recorded.
