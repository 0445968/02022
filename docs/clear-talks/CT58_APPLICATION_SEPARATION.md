# CT58 — independent application build foundation

## Architecture and current state
One Git repository, one existing shared database per environment, two eventual Vercel projects. Existing root app stays the source of truth and its build remains the only configured deployment. The reviewed route inventory is explicit in apps/route-ownership.json (164 app files; 14 shared, 40 web, 110 newsroom). Shared authentication entry pages and callback, root layouts and read-only avatar API are transitional common routes; they require independent cross-origin verification. No endpoint permissions were relaxed.

- `apps/web/generated`: public locale pages, reader portal, public APIs and newsletter delivery owner.
- `apps/newsroom/generated`: staff pages and APIs, editorial publication/media/placement endpoints, private invitation redemption, newsroom root redirect.
- Shared components, styles, assets, types, services and pinned dependency manifest are copied from tracked root files only, never local env files. This is an intermediate generated-source architecture, not yet a final npm workspace layout. No duplicate editable source trees or lockfile changes.

## Local or disposable CI
Run `npm ci` at root. Generate with `npm run split:prepare -- web` and `npm run split:prepare -- newsroom`, or build directly using `npm run split:build -- web --build` and `npm run split:build -- newsroom --build` in a fresh checkout. Existing generated directories are never overwritten. Supply only disposable review environment values through the process; no copied secrets. Generated paths are excluded from root lint/typecheck and Git. The independent builds and runtime behavior are not yet verified. No Vercel project creation is authorized by this candidate.

## CT59 acceptance gates
1. Explicit configured origins (no request-controlled open redirects). Separate host-scoped sessions by default; avoid broad parent-domain cookies. Preserve verified staff identity and independent RLS/mutation checks, and test login/logout/password recovery on both origins.
2. Replace relative cross-app links: public account to Newsroom, staff back-to-news, live article links, public author/profile links and invitation entry URLs. Legacy public /newsroom URLs get an approved redirect only at cutover; no CORS relaxation.
3. Draft preview remains staff-only, never public cache or shareable unrestricted preview. Published output reads existing database, with independently verified revalidation/invalidation. Preserve locale and query/fragment safety.
4. Public newsletter worker only on web; translation/scheduler ownership only on intended staff/DB service. No duplicate jobs, external mail, paid provider, or live activation.
5. Build both candidates, verify route tables, real authenticated denial matrix and public rendering on disposable local data. Audit client bundles, root metadata/noindex, asset links and same-origin API calls. Then adopt stable root directories/config for Vercel. Cross-app account callback and reader-avatar projection must be verified, not assumed.
6. Do not change the existing project root, production domains, live data, auth settings or flags until reviewed release and rollback gates pass.

## Verification
CT57 had 40 successful workflows, two failed from the same five obsolete source assertions and two in progress at inspection. CT58 updates those assertions to check equivalent early denial and per-module probe/result linkage. No tests removed. New inventory tests require explicit ownership on route additions. Candidate builds and hosted latency remain unverified.
