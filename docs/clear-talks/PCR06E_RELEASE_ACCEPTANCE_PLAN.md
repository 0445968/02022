# PCR-06E — modern owner release acceptance plan

Release parent 335aed64225bf71f2d05ef310619e18f3e3a0ad7. Source inspection only, no SQL or browser acceptance performed yet. Production and Preview must remain untouched.

## Configuration proposal (not applied)
Use explicit per-environment values; do not clone Preview configuration. Keep hosted build guard until acceptance.

Candidate true values, subject to actual restored schema and feature tests:
- CT_STAFF_ACCESS_V2_ENABLED, CT_STAFF_ONBOARDING_ENABLED, CT_STORY_TYPES_ENABLED
- CT_STORY_REVIEW_ENABLED, CT_REVIEWED_PUBLICATION_ENABLED, CT_EDITORIAL_PRIVILEGES_ENABLED, CT_PCR_OWNER_EDITORIAL_PUBLICATION_ENABLED
- CT_STORY_TRANSLATIONS_ENABLED
- CT_WORK_ASSIGNMENTS_ENABLED, CT_WORK_OVERVIEW_ENABLED, CT_WORK_SEARCH_ENABLED, CT_EDITORIAL_CALENDAR_ENABLED
- CT_HOMEPAGE_HISTORY_ENABLED, CT_HOMEPAGE_VISIBILITY_ENABLED
- CT_NEWSROOM_DASHBOARD_METRICS_ENABLED and CT_NEWSROOM_QUICK_LINKS_ENABLED only after their staged SQL and actual data acceptance.
- Other reader, private media, moderation and profile/byline flags need explicit dependency and access verification; do not blindly enable them.

Must remain false for initial candidate: DEV_AUTH_BYPASS, legacy CT_OWNER_LAUNCH_MODE, CT_REVIEWED_SCHEDULING_ENABLED, CT_STAFF_ADMIN_MUTATIONS_ENABLED, CT_STAFF_OVERRIDE_MUTATIONS_ENABLED, CT_STAFF_PRESET_MUTATIONS_ENABLED, CT_STAFF_INVITATIONS_ENABLED, CT_REVIEW_INBOX_ENABLED, CT_NEWSROOM_DIRECT_MESSAGES_ENABLED, CT_NEWSLETTER_SEND_ENABLED, CT_TRANSLATION_WORKER_ENABLED, CT_TRANSLATION_AZURE_APPROVED, CT_NEWSROOM_ANALYTICS_ENABLED (unless real provider separately authorized), CT_PUBLIC_POLLS_ENABLED. Review other integrations individually. Azure usage may display unavailable, never sample data. Existing Vercel legacy flags remain unchanged until controlled cutover.

## Exact staged execution boundary
1. Repeat isolated v16 restored backup and 60 immutable manifest migrations at their verified source digest, using original protected-column comparisons. Confirm 41-grant verified local owner bootstrap and no unintended new role grants.
2. Reconcile and rehearse quick links, dashboard history, translation history if needed, and pcr06_owner_editorial_publication.sql (current candidate). Verify paths, hashes, exact final function definitions, schema differences and protected projections. New generated pcr_feed_at must not block archive-only comparison. SQL must stop on unexpected guard definition.
3. Locally activate explicit owner identity with recorded reason. Archive activation separate and false by default; exercise denial before enabling it. Never use hosted credentials or identity in CI fixtures. No real backups committed to repository.
4. Test owner/editor authenticated REST/RPC, anon, other existing account, unauthorized role, additional active membership, revoked/expired identity, missing activation, direct publication and old self-publish bypass, stale fingerprint, request replay/conflict, rights restrictions and private draft visibility. Test prior existing public content and bylines/media projections and actual Auth/Storage service access.
5. Test new article (other byline), saved revision, historical draft and first publication, actual publication date vs original date, immutable provenance, chronological public lists, search, manual homepage placement, exclusion from automatic homepage/notice/trending, archive-only operation. Validate no new mail/syndication. Translation: source first, blank or stale target denied, matched language/access/date, manually refresh changed source, valid target publish and revision, public EN/ES links, historical translated date and archive behavior. Do not bypass original translation trigger. Confirm existing linked source access-transition restrictions.
6. Scheduler: calendar and personal assignments remain available; owner direct schedule-create and due worker denied/paused, no new cron. Existing cancellation and health behavior retained. Manual owner schedule implementation is deferred; UI must not imply otherwise.
7. Test standalone and linked personal assignments, default owner selection, edit/status, due dates, filters, calendar/dashboard, modern shell with no team/review nav, genuine unavailable integrations, modern editor and public pages. Require exact build/typecheck/test and browser results. No claim from static checks alone.

## Remaining gates
Staged migration and service acceptance, actual owner/editor browser path, legacy media/byline compatibility, flags completeness, production drift/readiness, backup refresh and new explicit deployment authorization. No production deployment or upload approval.

Targeted source inspections for PCR-06E: 12/12 passed. Weighted readiness estimate 65%, not verified test coverage.