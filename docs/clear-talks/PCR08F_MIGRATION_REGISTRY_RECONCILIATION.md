# PCR-08F — production migration history reconciled

2026-12-12. Operator supplied completed cutover journal for production yqqzohrlhiitctwacdad, backup finished 2026-12-12T16:07:49.081692+00:00, accepted source 951292a8258af5a943ef8c18024c301ec901d54a, staged deployment dpl_63ruiPmcBuJUq9QdWB6id6riLAs4. 65 unique sequential records, well-formed SHA-256 digests, all protected_projection_match true; completed true, in_flight null, all eight final staged checks true, zero unprotected, owner bootstrap and identity verified, protected legacy projections verified, activation probe rolled back. The operator journal predates permanent activation recorded in PCR08E. The journal was parsed and its 60 timestamped versions matched against the pinned manifest; file bytes were verified by the operator runner, not independently hashed again in the hosted session.

Production registry schema was absent before repair. In one guarded transaction created standard Supabase migration metadata schema/table (version text primary key, name text, statements text[]); revoked application-role access and inserted the exact 60 forward timestamped version/name records. This was a metadata-only repair, not SQL migration replay. Statements intentionally NULL: the original immutable SQL is in Git and the cutover journal is the authoritative application evidence. Supabase list_migrations returned exactly 60 matching versions and names; independent SQL verified registry inaccessible to anon/authenticated, 23 stories (18 published), 25 media/25 storage objects, one activated archive-enabled owner, zero owner publication events.

The following five additional applied staged files lack timestamped migration filenames; recorded separately rather than inventing versions:

| Position | File | SHA-256 |
|---|---|---|
| 61 | supabase/staged/ct18_dashboard_metrics.sql | 51deb74a622e40e04ce1203c905b4d4c129183c402e57b79afbe298511cb0f08 |
| 62 | supabase/staged/ct21_dashboard_history.sql | 518c6638418d48b37bfc55d21ecc3884b65722199e0e897f996d7cdf0bbff8a2 |
| 63 | supabase/staged/ct33_translation_dashboard_history.sql | f4ba83c52a9afe36711f9c41dd948fe4f907cd69cd568d1648510419697cbb8b |
| 64 | supabase/staged/ct18_quick_links.sql | 8d887fca4d90269bccdf72fe335f563fb96284ff56ed6d59e3ad8d9f1cae637f |
| 65 | supabase/staged/pcr06_owner_editorial_publication.sql | 97a42362cf14b43f918b022743c32d03f4823d527c16edf9fd513bba7da86ee8 |

23 historical files remain excluded; this is not a generic db push-compatible baseline. Never bulk repair, replay or push historical/staged SQL; future migration development must reconcile the restored historical baseline and explicitly version any subsequent changes. Review project connection check returned ECONNREFUSED (read-only; no Preview changes). Production registry checked independently against documented CLI metadata shape.

No public promotion. Actual authenticated Owner hosted verification remains mandatory. Keep article uploads on hold.