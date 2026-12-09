-- PCR-01 read-only release gate. Compare with approved backup receipt.
-- Run on intended production database only; never execute staged DDL from this check.
-- No identities, story contents, credentials or private rollback data returned.
WITH counts AS (
 SELECT jsonb_build_object(
  'stories',(SELECT count(*) FROM public.stories),
  'published',(SELECT count(*) FROM public.stories WHERE status='published'),
  'versions',(SELECT count(*) FROM public.story_versions),
  'revisions',(SELECT count(*) FROM public.story_revisions),
  'media',(SELECT count(*) FROM public.media_assets),
  'auth_accounts',(SELECT count(*) FROM auth.users),
  'homepage_slots',(SELECT count(*) FROM public.homepage_slots),
  'homepage_drafts',(SELECT count(*) FROM public.homepage_layout_drafts),
  'editorial_accounts',(SELECT count(*) FROM public.profiles WHERE is_author OR is_editor)
 ) AS actual
), storage_inventory AS (
 SELECT count(*) AS files, coalesce(sum((metadata->>'size')::bigint),0) AS bytes,
 count(*) FILTER (WHERE metadata->>'size' IS NULL) AS unknown_sizes
 FROM storage.objects
), policies AS (
 SELECT count(*) FILTER (WHERE schemaname='public') AS public_count,
 count(*) FILTER (WHERE schemaname='storage') AS storage_count,
 count(*) FILTER (WHERE schemaname='auth') AS auth_count,
 count(*) FILTER (WHERE policyname LIKE 'ct19_%') AS staged_count
 FROM pg_policies
), guards AS (
 SELECT to_regclass('public.staff_memberships') IS NULL
    AND to_regnamespace('newsroom_private') IS NULL AS legacy_schema,
 NOT EXISTS(SELECT 1 FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
 WHERE n.nspname='public' AND c.relkind IN ('r','p') AND NOT c.relrowsecurity) AS public_rls,
 EXISTS(SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='stories' AND column_name='originally_published_at') AS archive_date_exists,
 (SELECT public FROM storage.buckets WHERE id='media') IS TRUE AS public_media_bucket,
 (SELECT count(*) FROM public.media_assets WHERE nullif(btrim(internal_notes::text),'') IS NOT NULL OR nullif(btrim(rights_notes::text),'') IS NOT NULL) AS sensitive_note_rows,
 (SELECT count(*) FROM auth.users u JOIN public.profiles p ON p.id=u.id WHERE p.is_editor AND u.email_confirmed_at IS NOT NULL AND NOT coalesce(u.is_anonymous,false) AND u.deleted_at IS NULL AND (u.banned_until IS NULL OR u.banned_until<=now())) AS eligible_editors
), rpc AS (
 SELECT coalesce(jsonb_object_agg(p.proname,jsonb_build_object('security_definer',p.prosecdef,'anon_execute',has_function_privilege('anon',p.oid,'EXECUTE'),'authenticated_execute',has_function_privilege('authenticated',p.oid,'EXECUTE'))),'{}'::jsonb) AS access
 FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
 WHERE n.nspname='public' AND p.oid IN (to_regprocedure('public.publish_story_revision(uuid,uuid)'),to_regprocedure('public.publish_homepage_layout(jsonb,uuid)'))
)
SELECT jsonb_build_object('counts',counts.actual,
 'backup_counts_match',counts.actual='{"media":25,"stories":23,"versions":43,"published":18,"revisions":5,"auth_accounts":4,"homepage_slots":21,"homepage_drafts":1,"editorial_accounts":3}'::jsonb,
 'storage',to_jsonb(storage_inventory),
 'backup_storage_matches',storage_inventory.files=25 AND storage_inventory.bytes=25891441 AND storage_inventory.unknown_sizes=0,
 'policies',to_jsonb(policies),'guards',to_jsonb(guards),'rpc_acl',rpc.access,
 'baseline_checks_pass',counts.actual='{"media":25,"stories":23,"versions":43,"published":18,"revisions":5,"auth_accounts":4,"homepage_slots":21,"homepage_drafts":1,"editorial_accounts":3}'::jsonb
 AND storage_inventory.files=25 AND storage_inventory.bytes=25891441 AND storage_inventory.unknown_sizes=0
 AND policies.public_count=88 AND policies.storage_count=4 AND policies.auth_count=0 AND policies.staged_count=0
 AND guards.legacy_schema AND guards.public_rls AND guards.archive_date_exists AND guards.public_media_bucket AND guards.sensitive_note_rows=0 AND guards.eligible_editors>=1
 AND rpc.access='{"publish_homepage_layout":{"security_definer":false,"anon_execute":false,"authenticated_execute":true},"publish_story_revision":{"security_definer":true,"anon_execute":false,"authenticated_execute":true}}'::jsonb,
 'release_authorized',false,
 'remaining_gates',jsonb_build_array('exact owner identity and authorization','policy recovery reconciliation','production environment isolation and flags','legacy owner acceptance and archive behavior','explicit production cutover approval')
) AS pcr_preflight
FROM counts CROSS JOIN storage_inventory CROSS JOIN policies CROSS JOIN guards CROSS JOIN rpc;
