# PCR-05B — Local owner and complete manifest rehearsal

Status: tooling prepared, compilation and offline self-tests passed; actual restored-data SQL execution NOT yet performed. No production authorization.

Operator-local clear_talks_recovery_check_v16.py replaces v15, SHA256 c282257027b2eb99bba076fbc1fa838ddacf1b09ac53d69c754f75f1902e319d. Delivered privately in chat. Do not commit backup or account identifiers. Pinned source remains 6218651f8f3d3b99037571e4635a65173abb7f9d, exact 60-file forward manifest. All files obtained from immutable Git commit, hashed, executed individually through verified network-none disposable PostgreSQL socket as postgres, stopping on first error. No hosted credentials or remote SQL. Original v14 backup restore, exact 92-policy reconciliation and cleanup checks retained.

Before migration 11, prompt operator privately for confirmed existing Owner email, exact one eligible verified legacy editor, explicit REHEARSE LOCAL acknowledgement. No identity inference or password required. SQL over stdin with local transaction role postgres, advisory lock and request-reason audit context; empty scoped membership/grant baseline required. Create one active indefinite employee Owner membership, one role, exact 41 all-scope capabilities from pinned role-presets.ts, 43 audit events required. No other role grant or override, no change to legacy authorship or existing role flags. Scope and identity fingerprint checked after each subsequent migration. This is proposed local bootstrap, not hosted grant approval.

Capture original columns of 15 protected tables (stories, revisions, versions, media, bylines, homepage slots/drafts, categories/tags, profiles, story taxonomy links, Auth users/identities and Storage objects). Compare counts and complete original-column row digests after each migration; new columns excluded. Sensitive row hashes stay in process, not receipt. Any change stops, including an intended backfill that must be separately reviewed before proceeding. Final checks require all 60 successful, single scoped owner and original 41 grants, zero unprotected public/private base tables, assignment and self-publication schema present. SQL migration execution and privileges have not been runtime tested; role/managed schema differences may stop the rehearsal. Do not bypass guards or retry blindly.

Operator commands after cloning/fetching new release branch:
```
python3 ~/Downloads/clear_talks_recovery_check_v16.py --repo "$HOME/clear-talks-pcr-rehearsal" --preflight-only
python3 ~/Downloads/clear_talks_recovery_check_v16.py --repo "$HOME/clear-talks-pcr-rehearsal"
```
Default backup is previously verified v14 snapshot. Optional positional backup folder. Requires local Docker/Supabase CLI. Paste only safe receipt or last non-sensitive failure line. No real backup contents in chat or GitHub. Temporary environment removed on exit. All 60 manifest migrations are candidates, not production instructions. Staged quick-links/dashboard/translation history SQL, real Auth/Storage service restoration, updated owner publication/scheduling and exact app acceptance remain separate gates.

Read-only Vercel primary project search for west-island-times returned zero matches following user-confirmed deletion. Existing Clear Talks production and review unchanged. Weighted modern readiness estimate 27%, not runtime test score.
