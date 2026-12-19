# Clear Talks — Clean-slate launch candidate (December 19, 2026)

**One consolidated development commit. Not a production reset.** The user accepts removing current stories and media, but the production release remains gated by verified independent backups, Storage byte removal, scoped authorization at cutover, and acceptance testing. Never auto-apply staged SQL.

## Core simplification

Historic story/media UUID exceptions and URL parity can be retired at cutover. Keep production account and user records, editorial profiles, author links, staff permissions, homepage layout structure, site settings, categories, translations management infrastructure, editorial templates and current code. Clearing story/media content will remove related comments, collections, reviews, drafts, assignments, podcast content and history; author headshots referring to deleted media become NULL via their existing foreign key. Editorial profile accounts themselves must survive.

## Exact current baseline (read-only audit)

At the time of planning: 24 stories and 25 media assets; 4 Supabase auth accounts. Storage buckets: media public 25 objects, video-shorts private 16, multimedia-originals private 4, editorial-video-delivery private 1, media-drafts/podcast-delivery/short-caption-delivery private 0. Backups and storage hashes must be reverified at cutover. Other buckets, settings and accounts are not cleanup targets.

## Release procedure (two-stage, not automated)

**Stage 0 — freeze and rollback:** Stop editorial writes, verify backup v4 and actual database+Storage restore receipts. Capture exact catalog/ACL fingerprints, counts and bucket byte hashes. Do not attempt a SQL-only rollback for Storage. If backup coverage or owner identity mismatches, stop.

**Stage 1 — controlled media cleanup:** With separate scoped production approval, restrict the existing public media bucket so it is private. Delete approved **only** the inventoried editorial content objects through Supabase Storage API, checking exact byte hashes and verifying the eight listed buckets are empty. Do not DELETE directly from storage.objects using SQL; physical bytes would remain. Do not touch auth buckets or unrelated user files. Verify 4 auth accounts and staff identities stay intact. Old article images and URLs will stop working as user has accepted their removal.

**Stage 2 — database reset:** Apply `supabase/staged/ct_clean_slate_editorial_reset.sql` **only after** supplying `SET ct.clean_slate_reset_authorized='yes'` and a verified 64-character backup digest with `SET ct.clean_slate_backup_sha256='...'` in the same psql connection; transaction checks 24 stories, 25 media, 4 auth users, now-private media bucket and zero selected Storage objects. FK-ordered row deletion uses an explicitly reviewed content-table allowlist and refuses unapproved dependent tables; no TRUNCATE CASCADE, no editorial_profiles/auth.users DELETE. Homepage layout drafts preserved. Revalidate counters and author/owner account visibility.

**Stage 3 — security SQL:** Apply `supabase/staged/ct_clean_slate_media_security.sql` with strict empty-catalog and original-view fingerprint checks. This creates private `media-origin`, only approved image read/copy RLS for authorized staff, ten-field mirrored private presentation table, a fixed privileged eligibility function, and security-invoker public view. The historical unknown-rights UUID exception is gone. Do not give anon SELECT on base media_assets. New approved image records retain canonical legacy-path metadata, but their actual bytes live **only** in private `media-origin`. Public browser rendering must use `/api/public-media/[id]`, not the canonical metadata URL.

**Stage 4 — app cutover:** Set `CT_PRIVATE_PUBLIC_MEDIA_DELIVERY_ENABLED=true`, `CT_PRIVATE_MEDIA_BUCKET=media-origin`, `CT_MEDIA_PRIVATE_DRAFTS_ENABLED=true` (plus existing production security flags). Release the application with no public-media fallback. Private drafts approved by staff copy+verify SHA-256 into private media-origin; access is verified on every request through live `media_public_assets`. Test anonymous vs signed-in nonstaff, owner upload/approval, public English and Spanish homepages and article bodies, revoked/expired/embargoed rights, missing object, private originals, Storage listing denial and publisher retry. Exact prior public URLs intentionally become invalid.

**Stage 5 — certification:** Compare SQL advisors, media RLS, CPU, request latency, real page assets and feature flags. Verify at least one entirely new article and image end-to-end; historic uploads only after passing that sequence. Rehearse rollback using both data AND Storage copy from backup; do not roll back by re-enabling unprotected public content exposure.

### Stop conditions and honest limitations

The SQL reset and view migration are staged, not run or full-stack tested yet. Their exact production catalog preconditions may need adjustment if content or schema changes. Feature-off application path retains old behavior in development only. We cannot claim the Critical Security Definer warning fixed until the SQL replacement is applied and verified, and the current public media bucket remains exposed until Stage 1. Do not ask for another deployment just to test documentation changes. No actual content deletion is part of this commit.

## Candidate verification snapshot

- Consolidated app/guard contract CI: [foundation 50500409602](https://github.com/0445968/02022/actions/runs/50500409602) — PASS (post-test assertion repair).
- PostgreSQL 17.12 simulated new schema: [clean-slate 50500409659](https://github.com/0445968/02022/actions/runs/50500409659) — PASS, 8 Node contract tests and `clean_slate_private_origin_invoker_passed`. This uses an exact synthetic fixture, not production files or real Storage API.
- Additional production read-only check: the 51-table editorial reset allowlist has **zero foreign-key dependencies outside the allowlist that require delete/cascade**; the preserved editorial profiles are referenced by SET NULL and are not deleted. The actual production reset has not run; transactional behavior and triggers still need rehearsal.
- A full TypeScript typecheck is added as a single additional CI gate. Build/deploy, real private Storage API promotion and rollback rehearsal are not certified by unit/synthetic tests.

## Validated consolidated gate — 2026-12-19 UTC

PASS: [GitHub Actions 50500643466](https://github.com/0445968/02022/actions/runs/50500643466), job 155822996956 at commit f294471ef4629bc2c7557d510fe8182f0c3f8388: eight pure contract tests, entire application TypeScript check (`tsc --noEmit`), isolated PostgreSQL 17.12 private-origin/security-invoker test (`clean_slate_private_origin_invoker_passed`). Production FK inventory read-only check found zero unapproved external restrictive dependencies among the 51 explicit reset tables. This is **not** a production Storage API or database reset test, Next browser-image acceptance, media-origin copy with real signed-in owner, deploy, or disaster recovery rehearsal. Production was not changed.

Current release blockers: verified latest backup+bytes and restore, controlled public bucket private/purge sequence, rehearsed 51-table reset against a full disposable production-schema restore (including triggers and homepage relationships), staff RLS Storage cross-bucket promotion under real Supabase services, full bilingual browser publishing/read check, production release and monitoring. Stop if any gate fails. User's willingness to discard legacy content does not authorize wiping staff accounts, ownership, site configuration or unrelated objects.

## Production taxonomy trigger finding

Read-only live schema audit found 6 user DELETE triggers among the 51 target relations. In particular `ct06c_guard_live_category` and `ct06c_guard_live_tag` call `newsroom_private.guard_live_story_relation()`, which **rejects deletion from published stories without a reviewed publication permit**. Merely ordering FK deletions will fail. The reset now performs a strict preflight (including both triggers' enabled states), disables ONLY those two named taxonomy guards inside the same PostgreSQL transaction, deletes allowed content while other triggers and FK constraints remain active, then re-enables both before COMMIT. PostgreSQL rolls back trigger DDL if any deletion or check fails. Production writes must remain frozen for the whole cutover. The isolated reset fixture includes nonempty categories/tags and deliberately rejecting synthetic guards to exercise the exact staged SQL. This fixture is structurally representative, NOT a full production-schema restore.

## Stale homepage selections after content deletion

Read-only production audit: `public.homepage_layout_drafts` contains one 19-selection JSON array, all with `storyId` strings; `newsroom_private.homepage_versions` contains ten nonempty historical selection snapshots (current homepage revision 61, latest retained version 60). These are JSON references and have no foreign keys to the story table. The reset now empties **only** both story-selection arrays, retains their draft/version rows and their metadata, and preserves `newsroom_private.homepage_arrangement`, `homepage_visibility`, `homepage_revision`, and page-design configuration. A synthetic fixture seeds stale selection arrays and verifies they become empty. No production homepage changes have been applied.
