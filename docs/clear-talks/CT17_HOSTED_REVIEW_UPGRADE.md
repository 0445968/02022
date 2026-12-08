# CURRENT — CT17 migration delta installed successfully

CT17 hosted review delta successfully installed November 28, 2026 UTC 21:13–21:15, after explicit user approval of review-only upgrade and synthetic reconstruction fallback if necessary. Target mfyxyyclygeeklvbhawi only; preflight matched 8 grouped records, 7 verified test identities, 12 stories, 2 revisions, 5 active staff and disabled gates. All 20 exact hash-checked SQL files 39–58 from verified code 64908ecefb446a7407946f4d60937590c473e6c2 returned success individually; registry now 28 records (8 baseline groups plus 20 review-only delta records). No failures or reconstruction. Post-upgrade: 7 test identities (zero non-test), 12 stories/8 published, 2 revisions/9 versions, 129 prior grants, 5 staff, no media bytes, zero RLS-off tables, zero dev policies, zero permits/schedules, scheduler/public polls/newsletter/translation budget false, cap_revision 0, zero translation reservations, ct_translation_worker NOLOGIN/non-superuser/no bypass RLS. Advisor findings unchanged (projection view ERROR, leaked-password WARN, no-policy INFO, four performance findings); no production write or real provider call. New assignment capability grants are not automatic and need explicit reviewed presets; verify actual role RPCs, then enable branch-specific manual review flags and protected preview. Real browser sessions, actual storage upload and manual acceptance not yet verified. No backup purchased, no loss/rebuild.

## Actual review-only registry
| Manifest index | Registry version | Name |
|---:|---|---|
| 39 | 20261128211314 | `review_20261127050000_ct16_owner_dashboard` |
| 40 | 20261128211317 | `review_20261127053000_ct16_comment_article_groups` |
| 41 | 20261128211335 | `review_20261127154150_ct16_story_types` |
| 42 | 20261128211353 | `review_20261127173913_ct16_work_assignments` |
| 43 | 20261128211356 | `review_20261127204156_ct16_work_overview` |
| 44 | 20261128211359 | `review_20261127205525_ct16_editorial_privileges` |
| 45 | 20261128211419 | `review_20261127221612_ct16_homepage_visibility` |
| 46 | 20261128211423 | `review_20261127223151_ct16_story_translations` |
| 47 | 20261128211428 | `review_20261128005941_ct16_poll_translations` |
| 48 | 20261128211431 | `review_20261128030244_ct16_linked_poll_placements` |
| 49 | 20261128211435 | `review_20261128053207_ct16_translation_retirement` |
| 50 | 20261128211458 | `review_20261128153350_ct16_translation_budget` |
| 51 | 20261128211501 | `review_20261128155239_ct16_translation_memory` |
| 52 | 20261128211505 | `review_20261128160342_ct16_translation_proposals` |
| 53 | 20261128211509 | `review_20261128165522_ct16_translation_revision_proposals` |
| 54 | 20261128211512 | `review_20261128171420_ct16_translation_poll_proposals` |
| 55 | 20261128211517 | `review_20261128173908_ct16_translation_revision_execution` |
| 56 | 20261128211541 | `review_20261128180231_ct16_translation_worker_role` |
| 57 | 20261128211544 | `review_20261128185138_ct16_translation_terminology_guidance` |
| 58 | 20261128211548 | `review_20261128191247_ct16_translation_budget_controls` |

---
Historical preflight (recovery gate satisfied by user-approved synthetic reconstruction fallback; do not rerun):

# CT17 — Isolated hosted review upgrade
2026-11-28. Current application baseline `64908ecefb446a7407946f4d60937590c473e6c2`; 43/43 applicable checks passed. PR #56 remains draft. **Do not apply production migrations.** This document is a read-only preflight and exact delta plan, not authorization or evidence of hosted migration completion.

## Current evidence
CT17 read-only hosted preflight, exact 64908ecefb446a7407946f4d60937590c473e6c2: 43/43 green, cumulative 46181908335, real 46181908000 (711 PASS lines), quality 46181908493. Exact READY Preview dpl_46vWRdQM4ZXaYG9FYPAb5GwfCXZX, branch metadata verified. Current branch-specific Preview public URL verified review ref; DEV_AUTH_BYPASS, CT_PUBLIC_POLLS_ENABLED, CT_NEWSLETTER_SEND_ENABLED false. Secret values not retrieved, actual runtime key binding and browser session still unverified. Review mfyxyyclygeeklvbhawi: registry 8 grouped CT15 baseline records through 38; 7 verified @example.test users, 7 profiles, 5 active staff, 1 Owner role, 129 grants, 12 stories/8 published, 2 revisions, 8 reviews, zero reviewed schedules/permits/media objects, 0 dev policies/RLS-off tables; all 9 legacy hardened functions and zero direct legacy trigger execution grants. DB scheduler, public polls, newsletter delivery false; no worker roles. Public security-barrier projection views reader_public_profiles/media_public_assets still owner-context; exact projected fields and media filters reviewed, do not change blindly. Advisor ERROR remains; four performance advisory types, leaked password protection warning. No backup/snapshot status tool, no recoverable backup verified. Existing consent covered earlier synthetic review installation; no specific CT16 delta/backup authorization located. No hosted write or manual deployment performed. Exact 20-file delta/rollback gate and preview checklist documented in docs/clear-talks/CT17_HOSTED_REVIEW_UPGRADE.md. Next: verify recovery point on review project, confirm review-only delta authorization, apply 39–58 only with per-stage checks, then preview-only flags/browser review. Production and real providers untouched.

## Target guard and recovery
- Review only: `mfyxyyclygeeklvbhawi` (Clear Talks Review). Production `yqqzohrlhiitctwacdad` is excluded. Current review registry contains exactly eight records with versions 20261126180426, 20261126180509, 20261126180526, 20261126180556, 20261126180610, 20261126180621, 20261126180632, 20261126180739. These are grouped synthetic install and review hardening; do not use migration repair, reset, db push or replay 1–38. No assumption that live has same schema.
- Before any delta writes, verify a usable recovery point from the review project's dashboard Backups or encrypted logical backup/recovery path that preserves the seven test users' account/session usability and current synthetic stories, revisions, role grants, and private data. Managed backup availability and retention not established. Verify restoration procedure and scope; do not copy production data or keys. If no backup is available, a separately explicitly approved synthetic rebuild/reseed recovery is an alternative only if loss of current review work and recreation of test accounts is acceptable. No automatic deletion/reset or cost-bearing resource.
- Record backup date/identifier or approved rebuild plan (no dump, credentials, passwords, tokens or private content in GitHub). Confirm authorization for this specific review-only upgrade. Recheck all read-only invariants immediately before the first write. Stop if schema, gate, registry, or data counts unexpectedly differ.
- Apply ordered, exact bytes from verified commit. Use a migration runner that preserves transaction boundaries; separate each migration, never concatenate across enum commits. Record actual registry version, repo path, exact blob SHA, return status and validation. No unverified manual edits. Stop on first failure; inspect SQLSTATE and migration registry before retry; no blind reruns or privilege broadening. Reconcile any partially applied step rather than assuming rollback.

## Exact reviewed delta (20 files)
Git blob hashes (not raw SHA256) identify exact content at verified commit. Fetch from exact commit, verify before execution. All paths under supabase/migrations/.
| Index | Filename | Git blob |
|---:|---|---|
| 39 | `20261127050000_ct16_owner_dashboard.sql` | `b6f2740cc21bf428942124c033167a6a0596ae76` |
| 40 | `20261127053000_ct16_comment_article_groups.sql` | `512543f84e4092ca71d56763fb39128a3591687e` |
| 41 | `20261127154150_ct16_story_types.sql` | `59cd35e65ac5efb5a47a492cd7eceec4bdf0347f` |
| 42 | `20261127173913_ct16_work_assignments.sql` | `983b960292e186c626fecd852003cc47d6c7ba8b` |
| 43 | `20261127204156_ct16_work_overview.sql` | `90c1cb72b94e42de606c335423c19899bdd7f2c5` |
| 44 | `20261127205525_ct16_editorial_privileges.sql` | `8ce3a68dd9ebc22c3d85283f919fa53e59bdb56f` |
| 45 | `20261127221612_ct16_homepage_visibility.sql` | `bfafcc85263de80764c0d568e67f6666dddf435c` |
| 46 | `20261127223151_ct16_story_translations.sql` | `6aca7da9310205e408a99d7cfd308aff8902c16d` |
| 47 | `20261128005941_ct16_poll_translations.sql` | `25b6c578be97996c0804536caf76916ed6365df1` |
| 48 | `20261128030244_ct16_linked_poll_placements.sql` | `a6db0f75c3de09644458e057ebc8678c50a95df3` |
| 49 | `20261128053207_ct16_translation_retirement.sql` | `7e837f9c78ba9b0ff0318f653353367fb5e940f2` |
| 50 | `20261128153350_ct16_translation_budget.sql` | `05c3139b940d919c7d2754cd754c31115957512a` |
| 51 | `20261128155239_ct16_translation_memory.sql` | `a89642dbb5bcd1b5eddca6ed096ea40f4a33d9b6` |
| 52 | `20261128160342_ct16_translation_proposals.sql` | `065692db065d7063da6f2672463b84020744e798` |
| 53 | `20261128165522_ct16_translation_revision_proposals.sql` | `c2c109eddb64aa5c455ad94f0d8ed2f7db0d33fd` |
| 54 | `20261128171420_ct16_translation_poll_proposals.sql` | `9ea5128da6a8b44f8728375d351fd7195d3133c0` |
| 55 | `20261128173908_ct16_translation_revision_execution.sql` | `c569b8ab63f0c644da9ec4bb909faf9e5d4cffba` |
| 56 | `20261128180231_ct16_translation_worker_role.sql` | `cafd3a5a57d4296ba218c46c2b65df64b054122f` |
| 57 | `20261128185138_ct16_translation_terminology_guidance.sql` | `f0a5898f1ca0c9889daca4c2f2c8c9a61fed0589` |
| 58 | `20261128191247_ct16_translation_budget_controls.sql` | `7934e1b9efc425bfbcb253891cec1f742fecf498` |

## Stage checks
| After | Verify |
|---|---|
| 39–40 | Scoped Owner aggregate and article-grouped moderation, no anon/reader staff access |
| 41 | Story type columns in story/revision/version, non-null defaults, preserve current live and revision counts; old review and schedule fingerprints may no longer match, require new review rather than override |
| 42–44 | Standalone work assignments/overview, default grant boundaries, Owner exception/bypass/byline/quota safeguards, no implicit grants to users; verify current 129 prior grants and explicitly reconcile proposed new capability grants separately |
| 45 | Homepage visibility and snapshot/history shape; preserve saved selections |
| 46–49 | Linked article and poll lifecycle, retire/access coherence, poll placement; no new public translations from migration alone |
| 50–55 | Budget default disabled, private memory/proposals/revision/poll storage, no live provider, existing usage unchanged |
| 56–58 | NOLOGIN worker role only, no worker login or provider secrets, scoped glossary and cap controls, no enabled flag mutation, private audits/ACLs |

Re-run table RLS, direct API ACLs, verified actor and owner/reviewer checks, exact policy invariants, advisor output, synthetic account counts, fixture stories/revisions and zero unexpected scheduled work or permits. No test credentials in logs. SQL impersonation is not actual authenticated browser acceptance.

## Security advisor disposition
- Review public views `reader_public_profiles` (id, display_name fallback, avatar_url only) and `media_public_assets` (id, URL, alt/caption/credit, dimensions and display/decorative metadata; approved, rights not unknown/restricted, embargo and expiry respected, not superseded/trashed) use security_barrier and owner context. Both are intentionally projected to anon/authenticated. This is a **review finding, not signoff**; verify direct raw-table access denied and column projection/rights filtering under actual reader and anonymous roles. No real hosted media rows available; use authorized synthetic upload and permission checks after upgrade. Do not toggle invoker or grant underlying private columns broadly; production schema differs. Record owner-approved rationale or tested migration if necessary. Private assigned_approved_media view not public; verify scoped access separately.
- 33 RLS-enabled/no-policy tables in preflight have no direct anon/authenticated SELECT; deny-by-default intentional for private RPC-managed data. Check other ACL operations too. Leaked password protection disabled warning: evaluate actual Auth plan/config and safe remediation, no unsolicited plan upgrade. Performance advisors summarize unindexed_foreign_keys, auth_rls_initplan, unused_index and multiple_permissive_policies; inspect concrete affected objects on upgraded schema, avoid dropping indexes based on synthetic workload.
- Legacy hardened trigger functions: 9 empty search_path, zero directly callable anon/authenticated legacy trigger functions. Preserve review-only hardening.

## Protected Preview and testing
- Correct Vercel Clear Talks Enterprise project, branch `feature/ct15-framework-rehearsal-2026-11-24`. Exact verified deployment ready; SSO protection configured. Branch-scoped URL points to review project, dev bypass/public polls/newsletter sends explicitly false. No Azure, translation worker credential or external scheduler/provider key seen in available variable metadata. Existing review keys not retrieved; verify review-specific key identity via actual authorized session/connection, not printing secrets.
- Only after database upgrade and verification, enable applicable CT16 manual review flags on exact branch Preview scope (story types, work assignments/overview/search, editorial privileges, homepage visibility, poll placements, story/poll translations, language sync, terminology/usage/preview/alignment/proposal review/cap settings as supported). Verify dependencies from current .env.example and service gates. Keep worker execution/real provider, real scheduler, email, public polls and billing disabled; preview-only worker quote requires separately verified restricted connection and is not needed for manual review. Do not alter existing production settings, shared preview env or domains.
- Check protected actual browser sign-in and role isolation with existing user-held synthetic credentials; exact Preview origin and callback configuration only. Verify desktop/tablet/phone, EN/ES, all requested modules and actual synthetic media upload. User review is not yet ready. Real restored-data acceptance and production release separately authorized.

## Operator action required before migration
Confirm a usable review-only recovery point or explicitly approve synthetic rebuild recovery if no backup is available, and approve migration 39–58 only on `mfyxyyclygeeklvbhawi`. No production changes, data transfer, or provider activation. Dashboard: https://supabase.com/dashboard/project/mfyxyyclygeeklvbhawi/database/backups . No credentials or dump to chat.


## CT17 — protected preview flags and hosted role checks

CT17 continuation: hosted SQL role simulation passed Owner team total=12/personal dashboard and cap revision 0 reads; editor, staff_writer, freelancer, moderator, reader, legacy denied Owner dashboard and cap reads; anonymous execute and authenticated direct audit-table ACL denied. Actual JWT/browser verification remains distinct. Created exactly 21 new branch-specific Preview environment flags on correct project prj_U7CSmTY3XlCycCnfEiCtkt61fK1O; verified all 21 scopes and CT_TRANSLATION_WORKER_ENABLED=false, CT_TRANSLATION_AZURE_APPROVED=false, CT_TRANSLATION_BUDGET_CONTROLS_ENABLED=true; public URL rechecked review ref before create. 19 review feature flags true: story types, work assignments/overview/search, editorial privileges, homepage visibility, poll placements, story/poll translations, reader language sync, usage, terminology, preview, alignment, three proposal review flags, terminology guidance, budget controls. No secret retrieval, no production/shared env edits, no provider connection. New docs-only branch commit triggers Git integration Preview with these flags; verify exact build and runtime next. Existing 129 grants unchanged; add new assignment permissions via audited Owner preset review only, not direct grants. Hosted test login and actual media upload still pending, projection-view advisory requires further evaluation; user holds test passwords. Do not claim ready for full UAT until deployment and role/access checks verified.


## CT17 — hosted permissions and user review entry

CT17 hosted functional checkpoint: exact d69b47ad966d55b5f95d81ff5924d116f86f20b7 43/43 CI green (real 46190961339, cumulative 46190961588, quality 46190961366). READY Preview dpl_8cCKTNuVS578eacsf7QKnJQWFUYh; branch alias https://clear-talks-git-feature-ct15-fram-202153-clear-talks-enterprise.vercel.app matches branch-specific NEXT_PUBLIC_SITE_URL, Supabase URL points to isolated review. No production change. On review ref mfyxyyclygeeklvbhawi, applied only 20 proposed scoped assignment capabilities through existing audited revision-bound staff_save_preset_grants for eight non-owner presets; prior 129 grants preserved, total 149, all eight revisions=2, Owner 41 grants unchanged. One synthetic multi-assignee work item created via Owner RPC; verified editor team read, freelancer personal read and in_progress update, staff writer personal read, unassigned moderator empty, reader denied, anonymous denied. Hosted SQL role simulation also verifies exact public profile/media projection column sets, 7 public test profile projections, no raw anonymous profiles/media, no unrelated raw reader profiles; no hosted media data yet. Existing security-definer view advisor remains open, plus leaked password warning and performance notices; no direct grant broadening. Actual Vercel SSO/browser and application password login not verified by connector: protected fetch would create a shareable bearer URL, and no existing origin-scoped authenticated browser session available. Do not disable protection, create share URL, request passwords in chat, or claim completed browser acceptance. User can open protected stable branch alias using their existing Vercel/team and synthetic account credentials; start with login/logout, dashboard and sample assignment, then UAT checklist. User test account credentials remain with user. Azure worker/public polls/newsletter/scheduler disabled; actual production-data restore/release separate. No reset, no paid resource, no production or external provider calls.

See docs/clear-talks/CT17_USER_REVIEW_CHECKLIST.md.
