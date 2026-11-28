# CT16 translation release and verification runbook

Status: **not approved for activation**. All steps below are release gates, not evidence of completed production work. No secrets belong in GitHub, chat, screenshots or test logs.

## Current architecture
- Existing independent English/Spanish articles and poll-label drafts; proposals are version-bound, private, actor-bound and separately reviewed.
- Tracked migration 56 creates an unprovisioned NOLOGIN worker role. A separate restricted LOGIN is required; the app must not use a database owner, postgres, service_role, or broad staff API credential for translation.
- Saved source fingerprint and target version are checked on preview, reservation, each send and storage. Auth is freshly revalidated at the same boundaries. No retry after uncertain reservation or provider failure.
- Maximum app request: 20,000 conservative UTF-16 code units. Provider batches max 5,000 units and 25 segments. Deadline and request duration may stop a long job; no automatic refund or resend. Reservation is not the Azure bill.
- Azure receives plain translatable segments only, standard en/es. es-CO is the editorial and number/date locale. Reviewed sentence reuse is limited to verified same-path fields or a single plain paragraph; changed human-edited sentences, deletions and ambiguous alignment need manual editorial intervention. No general sentence selection or rich-text alignment execution yet.

## Acceptance in disposable environments
1. Exact PR head: all 43 workflows green. Keep cumulative migration manifest and staged bytes identical. Verify npm install/lock and quality gates.
2. Real local Auth, Storage, RLS, browser selective apply, role expiry, budget replay, actual restricted PostgreSQL login and synthetic provider only. No live Azure network. Assert object JSON storage and no publication or ballot change.
3. Verify browser scope changes invalidate quote and confirmation. Unsaved manual poll edits prevent sending. Check bilingual UI, mobile layout, stale source/target and retry lock. Current real local driver does not validate hosted TLS/pooler; that is a separate gate.
4. Evaluate representative bilingual fixtures against Colombian editorial standards: correct facts, names and institutions, source currency and amounts, protected names, choice meaning and punctuation; no claims of Colombian-specific Azure model. Glossary remains owner-managed and local, no provider glossary/model by default.
5. Restore verified production backup into an isolated environment with explicit authorization. Reconcile actual hosted migration history, Auth, Storage, RLS/grants, security and performance advisors, policies and actual non-synthetic data shape; no assumption synthetic tests prove hosted readiness.

## Provision only after explicit approval
- Confirm the actual Supabase project, project-specific direct/pooler host, verified TLS CA and expected restricted database identity. Use private secure environment settings. No fallback to elevated credentials or unverified TLS. Provision a unique restricted LOGIN with inherited worker-role access only; no admin option, no other membership, no superuser/role/database creation, replication or RLS bypass. Validate actual effective ACL and transaction-pool behavior. The current product parser requires an explicit port and CA; actual hosted certificate chain/connection must be verified before use.
- Apply only approved reconciled migrations, with backup and rollback plan. Keep app and database flags off until confirmed; no direct production SQL from test code.
- Enable manual bilingual editorial and review features first; keep external execution off. Configure Owner character cap and budget window; approve provider privacy, region, free/paid tier, retention and usage costs. Check Azure endpoint/region/key privately, never use browser-exposed variables. Validate TLS and identity with preview-only test; verify no reservation on preview.
- Separately authorize one limited synthetic Azure smoke test, reconcile local reservation and Azure actual usage, verify proposal and independent review, then approve wider staff enablement. Never auto-publish or translate reader page views.
- Activate CT_TRANSLATION_WORKER_ENABLED only after worker connection verified. CT_TRANSLATION_AZURE_APPROVED is independent and remains false until approval. Disable both plus database spend gate immediately for incident response, revoke the restricted login membership/rotate secret if needed, retain all reservation/proposal/audit history; reconcile any uncertain request before retrying.
- Do not merge or deploy production as a side effect of verification. User review and release authorization required.

## Open limitations
Actual hosted restore, TLS/pooler, real provider smoke test, provider usage reconciliation, scoped glossary guidance in non-Owner review, arbitrary sentence/paragraph execution, richer stable alignment and complete bilingual/mobile acceptance are not established. Manual fallback remains available. 

Candidate 57 adds bounded, source-scoped editorial terminology suggestions. Pending cumulative and real platform verification and formal migration adoption; keep CT_TRANSLATION_TERMINOLOGY_GUIDANCE_ENABLED=false until then. Owner-only global administration/history stays restricted. No glossary transmitted to Azure.

R4aj: migration 57 adopted after 43/43 CI; selected sentence/whole verified field or sole plain paragraph proposals now implemented, pending exact successor CI. Explicit sentence selection is positional and requires all other source sentences and boundaries unchanged and unique. No complex rich text or arbitrary cross-paragraph selection. Explicit replacement of reviewed wording remains proposal-only and independently reviewed. Existing limits apply.

R4aj additional disposable browser test: restart built application with preview flag on and no connection or Azure credentials; actual fail-closed endpoint and disabled execution checks, mocked quote rendering and actual scoped glossary UI/mobile visibility. This is not a successful hosted connection or enabled real provider browser test. Pending exact successor CI.

R4ak: added proposal-review target gate and poll manual edit lock during execution. Prior enabled-preview browser assertions passed, final SQL command argument corrected with pre/post reservation count check. Exact successor CI required.

R4ak: candidate 58 Owner cap controls permit only revision-bound character limit edits; never enable budget/spending, never refund historical reservations. Default-off until adopted and tested. Exact successor CI required.

R4al: migration 58 adopted after 43/43 exact predecessor CI, including actual Owner browser cap changes and unchanged preview reservations. No provider call or hosted worker login. The review environment currently has only the earlier 38 forward migrations; see CT16_CONSOLIDATED_ACCEPTANCE.md for the next hosted review-only gates. Explicit sentence/paragraph retranslation is implemented only for verified supported scope; complex alignment remains manual. No new feature expansion unless review findings require it.
