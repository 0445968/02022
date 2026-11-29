# CT19 — Owner-first production launch (2026-11-29)

User-directed priority change: make Clear Talks usable by the owner alone as soon as safely possible. Team and complex workflows are postponed, not removed. This supersedes CT18's dashboard-first rollout order; retain the complete master blueprint and later CT18 candidates.

## Launch acceptance
- Verify the existing real owner account is the only active authorized editorial operator; do not infer identity from legacy byline profiles or grant privileges automatically. Verify anonymous, reader, and legacy non-owner denial on actual database/API routes. Keep DEV_AUTH_BYPASS false.
- Existing public homepage, navigation, published story pages, desktop/mobile, EN/ES manual content.
- Owner newsroom login/logout, compact dashboard (story counts, basic navigation), Stories list with search/highlights, sorting and draft indicator, create/edit/preview/save draft and direct publish/update/unpublish; preserve article versions and current public content.
- Library upload/metadata/featured-image selection and Authors/byline management; prioritize the requested CT18-L1 client-side batch optimizer and editable metadata extraction. Do not claim it implemented until real browser and metadata fixture verification. Page Editor basic homepage management and safe preview/publish.
- Keep existing reader functionality intact; advanced reader portal, polls, comments enhancements, translation automation, scheduling, analytics, audio playback, quick links and advanced search are nonblocking unless owner explicitly requests them before launch. Manual bilingual publishing remains important.
- Explicitly deferred: internal messaging, all staff/freelancer onboarding, team/permissions manager UI, assignments, notifications, reports, formal editorial reviews, help center, ads. Do not disable underlying security or bypass required review gates in a migrated schema. Do not require independent team reviewer for the legacy single-owner publishing workflow.
- Launch mode CT_OWNER_LAUNCH_MODE defaults false. It reduces presentation and background dashboard requests only; not an authorization mechanism. Existing server/DB access guards remain intact; cannot use it alone to restrict access to a single owner. Disable deferred feature flags for rollout after dependency review.

## Verified starting point
- Feature branch prior to CT19: 36cc5fa2c69403d3a21aea712a901bc3a941233e, 43/43 GitHub checks succeeded; Vercel statuses succeeded. Those checks are NOT evidence of the new CT19 commit or actual production database compatibility.
- Production main: f5c0140fb2db165e43303a064f7bc15b765d4505.
- Read-only production preflight yqqzohrlhiitctwacdad: migration registry empty, stories and story_revisions and editorial_profiles present, staff_memberships and staff_role_presets absent, 4 auth accounts, 23 stories, 22 Storage objects. No production changes. Existing legacy accounts require explicit role audit before launch. Do not bulk-apply 64 migrations, reset, restore over production, or promote the entire feature branch blindly.
- Prefer a compatibility-verified minimal release using the existing schema and legacy authorized owner publishing flow, with unneeded gated features disabled. If legacy authorization or RLS is inadequate, stop and address the minimum security-critical change on isolated review first; security is not deferred. Preserve source data and obtain verified recovery plan and explicit production approval.

## Next executable batch
1. Verify exact CT19 successor CI, including legacy and flag-off paths. Inspect current Vercel project and production settings without secret values; reconcile exact production schema dependencies and build a limited release candidate. Do not enable owner launch flag in production yet.
2. Test on an isolated legacy-compatible copy, with actual authenticated owner login and non-owner denial, create/save/publish/revise/revert, existing story/asset counts, upload, homepage and both languages. Complete CT18-L1 optimizer as prioritized independent code work. Avoid touching team migration adoption or provider provisioning unless necessary for the minimal release.
3. Obtain owner acceptance and explicit production deployment approval with backup/recovery and rollback procedure; deploy only verified candidate to correct production Vercel/Supabase targets. Perform read-only live checks first, use controlled owner test content only with approval. Resume deferred modules later.

No date promise or production write authorized by scope change alone.
