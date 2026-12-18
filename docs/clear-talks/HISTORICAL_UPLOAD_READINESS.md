# Historical uploads — Batch 7.5 readiness gate
Approved as a priority checkpoint on 2026-12-16. This is separate from launch and unified multimedia activation.
## Scope
Existing production owner workflow for written news, opinion/editorials and ordinary articles with approved inline/featured images. No new structured or recording formats. Historical chronology uses originally_published_at, the protected pcr_archive_original_at marker and pcr_feed_at; published_at remains actual site publication. Never fabricate an old actual publication timestamp. No bulk import or migration is authorized by this document.
## Required evidence before approval
- Verify exact current production deployment SHA/alias, project pairing and isolation from review; keep all experimental unified feature flags off. Verify active owner-only publication and archive settings; do not silently enable.
- Obtain a fresh consistent DB/Auth/Storage backup with inventory, checksums and restore evidence. Record baseline counts and hashes using scripts/historical-content-fingerprint.sql on the matching project, without printing row content. Include original files, not just storage metadata. Never reuse December 12 backup as current evidence.
- Restore the same fresh snapshot into a genuinely isolated target (no production URL/keys, outbound notifications, jobs, provider writes or live alias). Capture fingerprint before and after applying exact pinned staged migrations in dependency order. Require identical hashes for all pre-existing article, version, revision, category/tag, approved media and Storage records; new candidate tables/buckets may be additive but must not modify existing rows. Capture separate original object byte hashes. Investigate any difference, do not waive without explicit review. Confirm all staged constraints/triggers compile and validate against the real snapshot.
- In isolated review with the actual owner-authenticated workflow, create a written draft with an original historical timestamp, author, category, cover and inline image; autosave, reopen, save version, preview, publish via authorized owner RPC. Verify actual publication date is current, original date and feed sort date remain historical, no fresh-news announcement, public page and image delivery work for anonymous reader, private draft/version data remains inaccessible. Repeat with opinion and linked bilingual historical copies. Check editing existing published content preserves archive provenance. Test rejected unauthorized publish and archive marker mutation. Use synthetic records only in review.
- Verify existing production pages/media with read-only requests, and owner production editor access using existing authorized session. No public synthetic articles or hidden production test uploads. If actual browser access is unavailable, record blocker; no unconditional upload approval.
- Record PASS/FAIL/BLOCKED for every item, exact repo SHA, snapshot identifiers and timestamps, CI, restore and browser evidence, rollback boundaries. No keys, private story text or user identities in receipts.
## Decision
Only issue **PRODUCTION READY — HISTORICAL WRITTEN ARTICLE UPLOADS APPROVED** after all required evidence is complete. If any gate fails or cannot be verified, keep uploads on hold and record the concrete blocker. Do not require unfinished multimedia features to pass, but their future migrations must not damage written content.
## After approval
User may continue uploading ordinary written articles on the existing live production deployment. Keep review isolated. At the eventual release freeze, obtain a fresh consistent backup including all intervening uploads, compare current production against that backup rather than the old baseline, and repeat the exact candidate migration replay and recovery checks. Never restore an old snapshot over newly uploaded articles. Vercel rollback alone cannot undo SQL. Future production migration/promotion requires its own authorization.
## Current status
2026-12-17 operator-provided v21 isolated rehearsal receipt: **SQL recovery PASS; historical upload approval still BLOCKED.** No hosted writes, deployments, or promotion.

### Verified recovery evidence
- Backup v4 finished 2026-12-17T01:52:53.108154Z. Verified 52 files including 46 Storage objects / 264,727,670 bytes, 33 managed COPY table headers. Restored counts: 24 stories (18 published), 43 versions, five revisions, 25 media, four Auth accounts, three editorial accounts, 19 homepage slots, one homepage draft.
- Database restoration, modern baseline and all 18 independently captured production fingerprints passed; 116 original protected relations compared after every candidate migration and unchanged. All 39 managed policies matched the original snapshot and were reconstructed from the verified dump reference (eight multiline). Four known Auth additive compatibility columns recovered only in the disposable local environment.
- Exact candidate source `aa08dc0b44cf8f942da8f1b5107243fe8b713aaf` (contract workflow 50092932632 successful). All ten staged SQL files ran in dependency order, all 16 candidate constraints validated, original row projections preserved. RLS all application tables, owner configured, anonymous publication denied, authenticated RPC available, new release table empty, recording and structured settings disabled, and local owner archive authorization probe all passed. Network-none, no host port, isolated Unix socket and cleanup were verified.
- Local bootstrap default grants caused a restored public owner-publication RPC ACL discrepancy during earlier runs. v21 independently verified underlying routine contracts against production catalog metadata and recovered the public RPC ACL locally to exactly postgres/authenticated; no RLS or routine configuration repair was needed. This is targeted owner-publication security fidelity, not an exhaustive audit of every routine ACL. Source backup and hosted database were not modified.
- Operator receipt is evidence of local execution, not independently run hosted SQL. Actual Storage API restore and synthetic owner browser publication acceptance explicitly remain untested.

### Current live deployment discrepancy (read-only Vercel verification, 2026-12-17)
- Public alias `clear-talks.vercel.app` still resolves to READY deployment `dpl_y2kRCvDEs8YrgT6n1o69Tn29zfSY`, source `f5c0140fb2db165e43303a064f7bc15b765d4505` (main; December 8). Confirmed independently by deployment lookup and alias lookup.
- Latest READY production-target deployment `dpl_4Cwvutc5xeHfGhC8MGqLKSkY2hkA`, source `6d2cee9365f048a6299873f3876f764165b2ac66` (`release/pcr-modern-owner-2026-12-08`), is separate and has only its release branch alias `clear-talks-git-release-pcr-moder-1f08de-clear-talks-enterprise.vercel.app`. This production-target artifact is not an isolated review database. Do not create synthetic tests there or repoint aliases without explicit approval.
- Verify exact production-target database configuration and flags, existing public media/read-only routes and owner editor, then resolve which deployment must serve actual public publishing. Public alias mismatch blocks approval of live historical uploads. No promotion authorized or performed.

### Remaining gates
1. Confirm correct environment pairing and staging/alias intent; verify on the correct artifact without publishing test content to production.
2. Isolated review actual Storage API restoration and owner-authenticated historical written/opinion/bilingual publication plus edit/provenance/browser denial acceptance, using only synthetic editorial test data in review and keeping any restored real backups local and isolated.
3. Read-only existing production public pages/media and existing authorized owner editor smoke check. Record explicit PASS for each gate before issuing upload approval.

**Do not upload historical articles yet**. Future different candidate source requires its own pinned replay; never restore this snapshot over newer production content.


### Pinned migration receipt
All files in `supabase/staged/`; every original projection matched.

| Position | SQL file | SHA-256 |
|---:|---|---|
| 1 | `unified_editorial_spec.sql` | `f1cdec7e53cf02e022a551e34357281fc8ed1df209b99e7c532aa40237063262` |
| 2 | `unified_multimedia_library.sql` | `1aeaff57b9d39f79e23d21fb72b9bc7cd9394982524d66e9ceb60efd5df0ab4d` |
| 3 | `unified_editorial_blocks.sql` | `7e90a4a0dd8e55dd5f9b556516ad426c7ca7a456928f916de9bd974d01e8bc32` |
| 4 | `unified_editorial_relationships.sql` | `dd1c1eb84ffe7a26bbee4f0fa0a88340ab5e073fbc9447f62f314607aaef025c` |
| 5 | `unified_story_video_release.sql` | `2f43c9241329e0985ecd8a63f33459bb4cd6645ddcdd5451d872d520f5efeddd` |
| 6 | `unified_recording_owner_publication.sql` | `0163393ee24db729afe6504843ff5ad2ff8f8e82d84877934e2d7a2ca8ba53f4` |
| 7 | `unified_bilingual_recording_sources.sql` | `e1486e0e52e295e6775a5ac81ad2368a6e8c47e79ec887773ccb010ef22785b1` |
| 8 | `unified_podcast_distribution.sql` | `71606dcadc717759ee1d19bc2d1f65fb4d807c86fdcbc5423dc9f4357a099c46` |
| 9 | `unified_public_video_directory.sql` | `d0a37903234cba5a06f9dca44fdec4ec12e98fe33c90e7f1ca351cc59a5ec1c0` |
| 10 | `unified_homepage_video_playlist.sql` | `c49bb6eff248d59394d2550e85620b58245f28a728ce7f4f338ae02f9f9215b0` |

### Unified candidate synthetic browser acceptance package (2026-12-17)

- The existing isolated PCR owner acceptance workflow now also runs on the unified-newsroom work branch. In that mode it requires the exact 60 original forward migrations, 13 explicitly enumerated post-cutover migrations, five staged multimedia dependency files, and the ten previously rehearsed candidate SQL digests. It does not apply production-ID repair SQL or the retention scheduling job. The fingerprint comparison is a synthetic original story projection guard, not a replacement for the operator's 116-relation actual-backup proof.
- The browser extension creates disposable historical news and opinion drafts through the cookie-authenticated create/save/version APIs, using the existing author/category fixture and an owner-approved synthetic cover/inline image. It reopens the editor, follows the actual preview/review/publish controls, checks archive/feed provenance and absence of new-story notices, and requires anonymous public pages and decoded images. The existing separately tested linked historical Spanish publication and owner/reader denial cases remain part of the same run.
- Synthetic Storage coverage exports anonymous-readable approved image bytes, re-ingests them through the private upload and approval APIs under an independent catalog identity, verifies exact SHA-256 and replay identity, and tests denial of private source and draft/version reads. It does **not** restore the 46 real backed-up Storage objects. It uses no production keys, content, external services or alias writes.
- Local JavaScript syntax and exact migration inventory/digest/opt-in regression checks passed. End-to-end GitHub Actions result pending. This package does not approve real uploads, verify UI autosave, restore real Storage bytes, exercise a linked translated draft from the browser, or clear the live alias discrepancy. Update this ledger with observed CI outcomes; do not infer a service PASS from the test implementation.

### Synthetic acceptance run 50210579017 — partial PASS, stopped at build

- GitHub's unified foundation contract run 50210579025 succeeded. Real local services applied all 28 additional explicitly listed SQL files (13 post-cutover, five staged dependencies, ten exact candidate files), preserving the synthetic original story projection at every stage. The existing real Auth owner/reader boundaries, inactive/archive activation checks, denied direct/stale publication, audit/idempotency, original-date chronology, linked historical Spanish publication, personal assignments, real Storage upload/download byte equality and reader upload denial all passed.
- The Next application compiled, then TypeScript failed at UnifiedRecordingControls.tsx line 20 because an unknown liveBody value was used directly as a conditional React child. The next source commit explicitly converts the condition to boolean and prints bounded redacted compiler errors on failure. The historical news/opinion browser and synthetic media roundtrip extension therefore did not execute in this run. Stack cleanup succeeded. Rerun acceptance on the corrected source; no production or actual-backup gate is cleared by this result.

### Synthetic acceptance run 50211600552 — build and Storage round trip PASS, browser fixture stopped

- Foundation run 50211600422 passed. The existing 28 SQL stages and real service checks passed again. Full Next build succeeded; owner browser Auth/onboarding, seven newsroom routes, personal task form, synthetic private image upload, rights approval, anonymous private-byte denial, exact exported/restored public-byte hashes, independent catalog identity and idempotent approval passed. A historical news draft was created and saved with expected byline/date/category/cover/inline image/version.
- The test harness used Playwright-style read.ok() on a native Fetch Response rather than its boolean read.ok. Corrected without weakening the anonymous draft/version denial test. Also corrected public homepage automatic fallback to exclude PCR historical imports under the active PCR flags; explicitly placed historical articles remain supported. Browser publication and anonymous public image decoding were not reached in run 50211600552. Actual backup Storage restoration still requires the operator-local backup; no production or alias change applied.
- New Shorts curation SQL is an additional staged file after the ten pinned candidate migrations; the ten actual-backup digests were not changed. This new extension is included in synthetic acceptance, not in the earlier v21 actual-backup receipt; final actual-data replay must cover the extension too.
