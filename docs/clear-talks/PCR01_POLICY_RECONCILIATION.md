# PCR-01 — Recovery policy reconciliation (2026-12-08)

Production remains untouched. v12 logical restoration succeeded, but the exact policy snapshot comparison failed. The disposable database was cleaned up before detailed differences were captured. Do not infer that only Storage policies differed.

A local-only v13 diagnostic revision retains the v12 restore and isolation path, adding exact policy identity comparisons by schema/table/name, counts of missing/extra/changed/exact policies grouped by public/auth/storage, and counts of changed permissive/roles/cmd/qual/with_check fields. The previous exact snapshot equality check remains unchanged; ordering-only mismatch can now be distinguished separately. No policy definitions, identifiers, expressions, role names, backup records or credentials need to be shared in the diagnostic receipt. Five self-test suites and Python compilation passed; actual v13 restore has not yet run. v13 is delivered separately to the operator, not a hosted migration.

Review the resulting policy diagnostic counts before designing any repair. Do not blindly replay managed schema SQL or overwrite production. If missing managed policies are the cause, reconcile exact private rollback definitions in a disposable environment and verify access behavior. Any public policy differences require specific review. Actual Auth and Storage service restore still not tested.

Vercel environment inventory returned a truncated result: 74 visible variable records, branch-specific preview configuration visible, production values not established. Do not treat lack of visible production entries as proof of absence. Confirm actual production database binding and deployment flags separately before cutover; no secret values in GitHub or chat.

Historical draft safeguards from dbf0f2b44a39abeb4c75fea48cf61515663b1482 remain candidate-only. Eight source checks passed, runtime browser/integration evidence outstanding. No release authorization. Keep the initial release limited to owner-only public-media-compatible drafts until verified; historical publishing requires separate feed/order/side-effect acceptance.
