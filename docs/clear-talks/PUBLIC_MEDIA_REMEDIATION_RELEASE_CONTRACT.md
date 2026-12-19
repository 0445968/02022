# Public media remediation — rollout and rollback contract

**Status:** development design; **NOT production-authorized**. No hosted SQL, Storage mutations, Vercel deployment, or changes to the pinned 14 release SQL files are authorized by this document.

## Verified starting state

- Production `public.media_public_assets` is a security-barrier view owned by postgres, **not** a security-invoker view. Definition MD5 (pretty form) `1cd66c034feeee850e4ba113a70d81a1`. It publishes ten display columns and has 12 visible records, 11 under its historical fixed-story exception.
- `storage.buckets(id='media')` is **public**. There are 25 Storage objects, all mapped to media records; only 12 currently qualify for the public view. 13 have a Storage URL that can be fetched independently of view ACL; 4 have a potentially nonpublic media state. A public bucket is **not** restricted by the view's RLS.
- The existing public bilingual site renders approved images using existing URLs. Existing availability smoke and the new full Supabase invoker smoke passed, but did not test bucket cutover.
- Synthetic invoker prototype uses a private 10-column RLS projection synchronized by media-row trigger and a privileged fixed-predicate boolean guard. The view itself is security-invoker with security-barrier. It does not remove all privileged code. Audit query performance and concurrency before choosing this architecture for production.

## Delivery design and explicit security/availability tradeoff

The current `media` bucket should become **delivery-only**, never a general editorial upload area. New originals, drafts, revoked and expired files belong in a separate nonpublic bucket. Preserve published canonical paths by retaining *only* authorized delivery copies under the same `media/<path>` location. This keeps current article image URLs stable **for copies whose rights remain valid**.

A public bucket does not support atomic, per-file revocation tied to PostgreSQL transactions. Copy/delete via Storage and metadata mutation are separate operations. Therefore keeping `media` public **cannot guarantee immediate revocation** if an approval is withdrawn or a license expires while a delivery copy remains. A periodic cleanup alone is NOT an adequate confidentiality guarantee for private originals. Until strict revocation is implemented and tested, use the conservative path: move all originals to private storage, serve published-only copies from a gated private-delivery endpoint (signed requests or application proxy), then migrate public article URLs; explicitly test/cache/rollback external URLs. That option entails a deliberate URL transition. **Do not claim both permanent old public URLs and hard instantaneous revocation with only a bucket flag/view change.**

## Pre-cutover gate (read-only)

1. Pin production view definition, owner, ACL, RLS policies, object metadata inventory and content digests; reconcile independently against approved backup. Avoid exposing private object names or signed URLs in public CI logs.
2. Audit all 25 object references: featured images, story bodies/translations, short covers, podcast and promotional use, authors, homepage placements, direct editorial preview, and any external embedding. The 13 not returned by the view must not be considered unused solely on that basis. Classify four potentially nonpublic-state objects individually before any move.
3. Inventory clients and API code referencing raw Supabase public URLs, `media_public_assets`, `media_assets`, or `storage.from('media')`. Preserve owner upload/preview privileges and public anonymous rendering in both languages.
4. Complete a bounded real local Supabase Storage round-trip with exact bytes and bucket flags; perform synthetic concurrency test (`scripts/public-media-invoker-concurrency-synthetic.sh`) and one combined performance gate. Check normal and legacy exception paths, embargo crossing, expiry crossing, revocation and deletion, crash/retry idempotency.
5. Fix all privileged function names/search paths and leave no dynamic SQL ingestion from untrusted roles; ensure new functions have public execute revoked by default. Review RLS with a separate public reader and signed-in nonstaff reader, plus owner role.
6. Validate the real 12-row projection parity and published article image URLs against the fixed allowlist; do not use live production rows as synthetic test fixtures.

## Safe rollout sequence — requires separate production approval

**A. Parallel private origin, no cutover:** Create an independent private bucket. Copy bytes from the 25 public objects and verify exact SHA-256, metadata and per-object ACL privately. Retain original public copies. Add idempotent, auditable delivery lifecycle logic and private-origin reads; do not rewrite published story URLs yet.

**B. New serving path:** Deploy and test a publication-gated private delivery route/edge worker with explicit authenticated owner preview, public-only checks and correct cache/expiry semantics. It must fail closed without exposing service-role keys and handle language-neutral object IDs. Verify English and Spanish article/homepage and existing external image consumers. Prepare rollback routes before any old link changes.

**C. Database security fix:** In a separately reviewed migration with exact live catalog preconditions, create and backfill the RLS projection, restrictive grants, synchronizing trigger and fixed eligibility policy. Transition only `public.media_public_assets` to security-invoker after the new source and API privileges pass real anonymous/reader REST tests. All ten columns and visibility must match the current view. Preserve/recheck legacy fixed exceptions; avoid broadening `anon` access to the raw editorial media table or private schema. Do not generate an arbitrary live predicate with dynamic SQL.

**D. Storage cutover:** Only after all served public URLs can use the gated path, switch article/media display URLs to the new route. Check that the prior 12 eligible images still load and that known noneligible URLs cannot be retrieved. Move/revoke public-bucket copies only after this check, with previously verified private duplicates. Converting the old `media` bucket to private breaks unmodified external Supabase public links; plan an explicit compatibility/deprecation window and browser/cache validation. Do not delete objects merely because they are absent from the public view.

**E. Post-cutover:** Check both language homepages, article pages, owner previews, initial uploads, media approval/revocation, deletion, privacy, licensing and legacy archive. Re-run the Supabase security advisor and public unauthorized-access probes. Monitor lock waits, errors, query latency and CPU against a before/after window. Allow historic uploads only after unrelated production blockers also clear.

## Stop conditions and rollback

- Any unexpected view row/column delta, nonstaff raw access, missing approved image, uncontrolled private-public URL or unverified byte hash => **stop**, preserve original copies and release alias.
- Until Stage D, rollback the application to prior deployed source and restore the prior view with its captured definition and grants inside a controlled transaction; never disable RLS or broaden base-media ACL to recover availability.
- After Stage D, rollback must also restore **verified public delivery copies and routing** for eligible images. A SQL-only rollback cannot repair missing Storage objects or broken third-party image URLs.
- Privilege changes from the obsolete homepage RPC containment remain separate from this media migration and must not be accidentally reverted.
- No production migration should run until the original source predicate is reviewed and frozen, the double-write delivery protocol has a failure/retry specification, the full database+Storage rollback has been rehearsed, and owner authorization has been obtained.

## Cost controls

Keep the 10k-row performance + concurrency job at manual dispatch, run once at a source-pinned release candidate; do not trigger every push. Reuse successful full-stack invoker smoke 50426739126 unless code it covered materially changes. Batch app/Storage/projection changes into one audited candidate, stage on existing work branch, and promote only after exact checks; do not create multiple preview deployments solely for visual tweaks.


## Synthetic performance and concurrency acceptance — PASS (2026-12-19 UTC)

One source-pinned synthetic combined run succeeded: [GitHub Actions 50485123466](https://github.com/0445968/02022/actions/runs/50485123466), job 155775378639 at commit c67b259b28af84e5e0d8ae40453705bcbf865d6d. PostgreSQL 17.12 emitted `synthetic_invoker_projection_contract_passed` and `synthetic_media_concurrency_contract_passed`. A bounded indexed 10k-row fixture measured a materialized baseline of **1.376 ms** and the invoker query at **1.775 ms**; these are directional synthetic point-in-time measurements, NOT production p95/p99, concurrency throughput, CPU or capacity certification. The two-session test checked that an anonymous reader sees the previous committed eligible record while a rights-restriction update remains uncommitted, cannot see the record after commit, and sees a coherent approved caption after a later rights restoration; delete revocation also passed. All fixture, role, eligibility, and catalog checks passed.

The combined job is triggered by a single unique marker file and remains manually dispatchable; no subsequent automatic run is needed. Do not misrepresent this as closure of the public-bucket exposure risk: **25 public objects; 12 eligible via view; 13 not in view; states overlap (3 unapproved, 1 restricted, 1 archived, 3 trashed).** Full private-origin serving and public URL/caching migration, actual historic allowlist validation, production load monitoring, and database + Storage cutover/rollback rehearsal remain open. No hosted mutations occurred.


## Feature-flagged private media delivery implementation (2026-12-19)

At commit cc465150f27b36e17909999cc458db5b351a04f4, the work branch contains a **disabled-by-default** Next.js route `/api/public-media/[id]`, pure canonical path and public body remapping helpers (`lib/permissions/public-media-delivery.ts`), and opt-in integration in `lib/services/public-editorial-media.ts`. It does not alter the database view or buckets. Route requires BOTH `CT_PRIVATE_PUBLIC_MEDIA_DELIVERY_ENABLED=true` and `CT_PRIVATE_MEDIA_BUCKET=media-origin` and refuses DEV_AUTH_BYPASS. Anonymous PostgREST access to `media_public_assets` must return an eligible ID and canonical public Storage URL under the exact configured Supabase origin; only then does a server-side service-role client read the corresponding `media-origin` private-bucket object. No signed Storage URL is generated or redirected to a client; responses are bounded to 10 MiB, allowed image formats, no-store, nosniff, GET/HEAD and no byte ranges. Unapproved, unknown or malformed IDs and private objects not in the approved projection fail closed. Public homepage featured images and projected article-body images switch to this URL only while the flag is enabled; default presentation remains unchanged. This is a **private serving path**, not a migration or proof that old public URLs are revoked.

Contract test `tests/public-media-delivery.test.mjs` covers canonical path validation (including encoded traversal), feature-off parity, ID validation, refusal to remap noneligible article images, and flag/security contract. GitHub foundation run [50489938714](https://github.com/0445968/02022/actions/runs/50489938714) passed for source cc465150f27b36e17909999cc458db5b351a04f4 (job 155790156116). This is a pure Node test, not a full app build, Next HTTP route integration, actual private object roundtrip or replay of production files. Before flag activation require real local Supabase private bucket with 12+ verified public objects, private original checks, tests of missing/tampered metadata, public-route request handling with real images in English/Spanish, storage bytes/digests, full typecheck/build and rollback rehearsal. Public bucket still exposes 25 objects; do not call the security warning resolved. Avoid premature flag enablement or key exposure. Privileged Storage reads are server-only, but check for a remaining authorization-to-download race during the release rehearsal.
