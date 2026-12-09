# PCR-05C — actual production backup migration rehearsal PASSED (2026-12-08)

Operator supplied sanitized v16 receipt. Parsed receipt successfully: 60 ordered positions, 60 distinct paths, 60 well-formed SHA256 values, all 60 protected_projection_match=true. Pinned modern source 6218651f8f3d3b99037571e4635a65173abb7f9d; repository manifest at that commit independently contains 60 unique paths. Individual SQL hashes not independently recomputed against repository in this turn; evidence is the operator-local runner receipt, not hosted execution.

- Backup baseline original release bf9e7d79462c95e188f29d96f7fc2051fbc64614. Checksums and logical database restore verified; schema role postgres, roles/data supabase_admin, 269 local pg_attver normalizations, 4 managed compatibility columns, 33 COPY headers.
- Socket isolation, loopback only and Docker network none verified. Temporary local environment removed. Hosted changes false.
- 23 stories (18 published), 43 versions, 5 revisions, 25 media, 4 Auth accounts, 21 homepage slots, 1 homepage draft, 3 original editorial-flag accounts. 25 media files / 25,891,441 bytes verified; actual Storage API restoration NOT tested.
- Initial restored policies 88 public exact and 4 missing Storage; after locally recreating 4 Storage policies, exact set and ordered snapshot match all 92, zero differences. This is the pre-migration recovery baseline, not a claim that the final policies are unchanged by the intended migrations.
- local_owner_bootstrap_verified=true, owner_grant_count=41, full_manifest_sql_rehearsal_passed=true, protected_legacy_projections_verified=true. Final unprotected=0, assignment_schema=true, self_publication_schema=true. Original account flags retained; scoped single Owner is local only.
- staged_sql_rehearsal_passed=false, service_acceptance_passed=false. These remaining gates were not executed by manifest-only v16. Do not promote or authorize content entry yet.

Next: consolidate staged quick-links/dashboard/translation history SQL dependency rehearsal with modern single-owner publishing path and focused acceptance tests. Include stories with other author bylines, archived dates and feed behavior; do not bypass publication integrity. Verify personal assignments, public media projections and real Auth/Storage service access. Avoid unnecessary repeated backup restorations; final exact candidate requires a fresh appropriate rehearsal and separately authorized hosted cutover. Existing production and Preview are unchanged.

Weighted modern readiness estimate 38% (15% reconciliation + 23% of 25% database rehearsal weight); this is milestone judgment, not test coverage. No raw receipt, backup, private identity, or secret committed.
