# Public availability recovery — December 18, 2026
Status: public availability incident confirmed; exact-source local smoke revised after a guarded fixture setup failure and its corrected run is in progress. Neither a production promotion nor a migration is authorized by this document.

## Observations (read-only)
- The public custom production alias `https://clear-talks.vercel.app/` redirects to `/en`. The browser rendered the Next.js server-side application error (digest `1978362307`) despite HTTP 200.
- The alias served deployment `dpl_y2kRCvDEs8YrgT6n1o69Tn29zfSY`, source `f5c0140fb2db165e43303a064f7bc15b765d4505` (main). Its runtime logs report SQLSTATE 42501, permission denied for table `media_assets`, in homepage placements and related public story reads. The older public query embeds the editorial base media table directly.
- The modern database deliberately revokes anonymous SELECT on the base table. Do **not** regrant it, disable RLS, expose the service role, or route public reads through an unrestricted privileged client.
- Read-only checks on project `yqqzohrlhiitctwacdad`: all 18 protected relation digests match the independently captured December 17 backup; 24 stories (18 published), 43 versions, 5 revisions, 25 media records, 46 Storage metadata objects, 7 buckets, 19 homepage slots and 1 layout draft. Original owner archive/publication checks and the two verified owner RPC definitions/attributes/ACL contracts match. All 113 application tables inspected have RLS; all six new unified tables were absent.
- Under the actual anonymous role: base media SELECT denied; the approved `media_public_assets` projection readable (12 eligible records), with only public display fields; 18 public stories and 19 active placements readable, 14 placements with approved images. This confirms database-side public access prerequisites, not complete browser availability.
- Newer READY production-target deployment `dpl_4Cwvutc5xeHfGhC8MGqLKSkY2hkA` is not serving the current alias. Source `6d2cee9365f048a6299873f3876f764165b2ac66` uses `featured_image_id` plus the approved public projection with `CT_STAFF_ACCESS_V2_ENABLED=true`. Project-level production flag metadata currently records the modern access and owner publication flags enabled. The actual deployed snapshot's runtime flags and protected URL were not independently verified; direct deployment access requires authentication. These observations do not certify that artifact.

## Verified hosted build-time configuration (read-only)
The original Vercel build events for candidate `dpl_4Cwvutc5xeHfGhC8MGqLKSkY2hkA` show it cloned branch `release/pcr-modern-owner-2026-12-08` at `6d2cee9` on December 16, 03:41:58 UTC. Build `bld_mfba5fh30` logged the source's exact success marker, `PCR modern hosted gate: public and server credentials verified against production; read-only.` repeatedly (first observed 03:42:05 UTC), compiled successfully, and finished deployment at 03:43:05 UTC.

At that exact SHA, `next.config.js` invokes `scripts/pcr-production-hosted-gate.cjs` for hosted production builds. That gate requires the exact release branch, production target, approved build flag, expected production Supabase origin, all modern access/publication flags (including `CT_STAFF_ACCESS_V2_ENABLED=true` and `DEV_AUTH_BYPASS=false`), and no unapproved active CT_ flags. It then performs bounded read-only anonymous story and privileged Auth connectivity probes before emitting the success marker. The separate design-preview gate cannot apply to this production branch.

This establishes the exact candidate's **build-time** flags, credential-type validation and successful read-only production pairing without retrieving credential values. It does not establish current runtime rendering or authorize a promotion. The protected deployment's live URL has not been independently verified; an authorized session is still necessary for that check.

## Existing release qualification (not the unified candidate)
The dedicated workflow `.github/workflows/pcr-existing-release-homepage-smoke.yml` builds the exact newer source without editing release runtime code or SQL. It overlays only disposable test scripts, using the previously tested fixture harness at `eef6df65d241e659b5b441d37de0e1ca02d2c94b`. It starts a fresh unlinked local platform; verifies the explicit 60-forward/13-existing-post-cutover inventory; prepares existing staged dependencies and **no** unified migration; checks the six unified tables remain absent. All SQL replay here is on synthetic empty infrastructure, never on hosted production or on the real backup.

### Initial run and correction
Run [50391228837](https://github.com/0445968/02022/actions/runs/50391228837) successfully reached the entire existing-release additive migration set, verified all 23 staged story projections, excluded unified tables, denied anonymous base media access, and successfully uploaded actual synthetic Storage bytes. It stopped before build/browser testing: intentionally guarded live content rejected direct SQL with `Live story changes require reviewed publication`. This was a fixture setup error, not evidence that the newer homepage failed.

Corrected run: [50403056952](https://github.com/0445968/02022/actions/runs/50403056952), source change `2653d85bf2b00c90095d7649ea8ab71d90e14e1b`; foundation [50403056941](https://github.com/0445968/02022/actions/runs/50403056941) passed. The candidate smoke result remains pending at this checkpoint.

The revised test seeds the historical sample stories, placements and image while the legacy fixture is first built, before installing the forward publication guard. After all migrations, it verifies the fixtures survived, explicitly attempts a live headline change in a local subtransaction, requires the exact denial and checks that the original story projection remains unchanged. No trigger, ACL, application, or migration is altered. It also requires the old embedded homepage query to fail via real anonymous REST, making the old-versus-new read path distinction explicit.

The smoke requires:
- Anonymous raw media API permission denial and approved-only projection with a real approved/draft catalog pair.
- A real synthetic uploaded image, exact byte delivery and active homepage selection; canonical synthetic URL mapped only to the local Storage object.
- Build of the exact current unpromoted source with modern public media enabled.
- English and Spanish public homepage real article links and decoded approved image, and article heading on each public article route. HTTP 200 alone is not accepted.
- No browser JavaScript error or raw media ACL failure in the newer runtime.

The smoke is synthetic and focused: it neither certifies the actual Vercel artifact/environment nor reruns all editorial features. An image/catalog fixture is seeded through the local SQL owner only before the modern guard is installed, so it does not assert that an editorial approval workflow was tested here. Previous full unified synthetic service acceptance remains separate.

## Release decision
1. Check the dedicated run and retain its result (if it fails, diagnose without touching production).
2. Use the captured successful hosted build gate and verify the exact candidate artifact's current runtime rendering from an authorized session; take no shortcut around deployment protection.
3. Seek explicit approval for **availability-only** promotion. Confirm target and alias immediately before promotion and confirm protected publication/media checks are unchanged. Do not run any hosted SQL for this availability fix. Test both public languages, real article rendering, images and anonymous denial after promotion. If unsuccessful, stop and reassess; the old deployment is already broken, so a blind rollback is not a verified recovery.
4. Continue the unified release separately. Actual December 17 backup Storage API replay and historical publication browser acceptance on the Mac remain outstanding. V22 must be run on the operator's computer; separately verify the full 14 candidate SQL files and protected original content. No production approval is implied by synthetic green runs or this document.

No hosted database, Storage, deployment, alias or environment setting changes were made during this investigation.
