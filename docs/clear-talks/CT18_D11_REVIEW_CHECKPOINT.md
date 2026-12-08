# CT18-D11 — isolated review migration and activation checkpoint

Scope: protected Preview for Clear Talks Review only (mfyxyyclygeeklvbhawi). Production yqqzohrlhiitctwacdad excluded.

## Read-only preflight on November 29
ACTIVE_HEALTHY PostgreSQL 17, 28 migration registry entries (prior grouped installations), 7 auth accounts, 5 active memberships, 149 role grants, 13 stories, 2 revisions, zero storage objects. CT18 dashboard and quick-link RPCs absent; article audio catalog and bucket absent. No writes performed. Do not infer exact migration contents from count alone; reconcile each existing object, ACL, bucket and migration registry against prior CT17 evidence. Verify backup or approved synthetic rebuild recovery before any hosted schema mutation.

## Required repository adoption
Current forward manifest ends at 59 (poll review tools). Hosted baseline previously through 58; verify actual 59 separately. Rehearse candidates in order:
60. supabase/staged/ct18_notification_receipts.sql
61. supabase/staged/ct18_dashboard_metrics.sql
62. supabase/staged/ct18_quick_links.sql
63. supabase/staged/ct18_direct_messages.sql
64. supabase/staged/ct18_article_audio.sql

Generate migration paths with pinned Supabase CLI in isolated CI or local workspace. Preserve exact candidate bytes, update forward manifest and both cumulative and real local harnesses so no candidate executes twice, retain all positive/negative regression checks. Verify all 43 workflows against exact adoption commit. No CLI available in current connector/runtime, so filenames not fabricated and adoption not performed in this patch. Do not run bulk push/reset or invent registry entries.

## Gate matrix
| Flag | Required |
|---|---|
| CT_POLL_REVIEW_TOOLS_ENABLED | 59 + prior poll workflow, public poll gate still false |
| CT_NEWSROOM_NOTIFICATION_RECEIPTS_ENABLED | 60 + verified access, source permissions |
| CT_NEWSROOM_DASHBOARD_METRICS_ENABLED | 61 + exact Owner/team and personal scope tests |
| CT_NEWSROOM_QUICK_LINKS_ENABLED | 62 + two-user isolation and Owner shared link control |
| CT_NEWSROOM_DIRECT_MESSAGES_ENABLED | 63 + multi-user verified active membership, revocation and inbox checks |
| CT_NEWSROOM_GLOBAL_SEARCH_ENABLED | Scoped newsroom and existing module flags, verify exact results by role |
| CT_ARTICLE_AUDIO_ENABLED | 64 + private draft flag + real audio upload and independent review tests |
| CT_NEWSROOM_ANALYTICS_ENABLED | Keep false: provider configuration, collection, privacy approval needed |
| CT_ARTICLE_AUDIO_PUBLIC_PLAYBACK_ENABLED | Keep false: service credential and real range/rights security checks needed |

All flags default false in .env.example. Set only after corresponding verified migration on exact branch Preview scope; no production/shared environment changes. Do not activate worker, Azure, public polls, real newsletter, billing or external scheduling. Audio playback service credential is powerful; do not create or expose automatically. Keep registered-reader audio disabled until its authorization path is implemented.

## Dashboard-only acceptance sequence
- Verify exact deployed commit and review URL with protected Vercel session; never create shareable bypass URL.
- Sign in as Owner, check counters against synthetic data, team/personal scope, six-widget alignment at desktop and narrow layouts, actual no-scroll target where content fits. Missing provider data is dash/unavailable, not zero.
- Verify sidebar independent scroll, collapse, account menu, mobile search, Ctrl/Cmd+K, footer links, quick-link dialog keyboard/touch, shared/personal separation, save/edit/delete.
- Sign in as Editor and restricted writer/freelancer; compare module/search visibility, own/pinned conversations, notification acknowledgments, access loss. Reader denied newsroom. Verify anonymous denies private endpoints.
- Test actual private synthetic MP3/WAV and independent review before enabling audio UI; verify quota, actual bytes, revoked roles, no public URL. Article public playback remains off pending explicit credential approval and range/rights tests.
- Record screenshots and role/viewport/expected/actual for dashboard first, then page-by-page. No real identities/passwords or tokens in chat or evidence.

Outstanding: exact CI, generated migration adoption, hosted recovery approval, branch configuration, real signed-in tests, direct locale toggle, shared/personal quick-link ordering, true analytics provider, registered-only audio, historical preview, full editorial lifecycle, Library image optimizer (CT18-L1). Ads/help remain intentionally Coming soon.

CT41 updates the still-staged CT18 quick links candidate with larger stored logos and atomic scoped ordering; verify no prior installation before using the initial candidate, otherwise prepare a non-destructive ALTER/CREATE OR REPLACE upgrade. Hosted adoption still pending.
