-- DESTRUCTIVE RELEASE TOOL. NEVER APPLY WITHOUT EXTERNAL BACKUP RECEIPT,
-- CONTENT-ONLY RESET APPROVAL, PUBLIC-BUCKET RESTRICTION AND STORAGE API PURGE.
-- This deliberately uses FK-ordered DELETE, NEVER TRUNCATE ... CASCADE.
-- Drafts, author display links, owner accounts, editorial profiles, RLS,
-- categories, website settings, homepage_layout_drafts remain untouched.
BEGIN;
SET LOCAL lock_timeout='5s';
SET LOCAL statement_timeout='120s';
SET LOCAL search_path='';
-- Verify reset authority and exact live trigger state BEFORE DDL. The narrowly
-- scoped trigger exemptions below are transactional and roll back on failure.
DO $preflight$
BEGIN
 IF current_user<>'postgres' OR current_database()<>'postgres'
    OR current_setting('ct.clean_slate_reset_authorized',true) IS DISTINCT FROM 'yes'
    OR current_setting('ct.clean_slate_backup_sha256',true) !~ '^[0-9a-f]{64}DECLARE pending regclass[] := ARRAY[
  'public.bookmarks'::regclass,
  'public.breaking_news'::regclass,
  'public.comment_reports'::regclass,
  'public.comments'::regclass,
  'public.homepage_slots'::regclass,
  'public.media_asset_tags'::regclass,
  'public.media_audit_log'::regclass,
  'public.media_collection_items'::regclass,
  'public.media_collections'::regclass,
  'public.media_favorites'::regclass,
  'public.media_private_drafts'::regclass,
  'public.media_usage'::regclass,
  'public.media_versions'::regclass,
  'public.staff_story_assignments'::regclass,
  'public.stories'::regclass,
  'public.story_categories'::regclass,
  'public.story_revisions'::regclass,
  'public.story_tags'::regclass,
  'public.story_versions'::regclass,
  'public.media_assets'::regclass,
  'newsroom_private.editorial_video_publications'::regclass,
  'newsroom_private.newsletter_deliveries'::regclass,
  'newsroom_private.podcast_distribution_events'::regclass,
  'newsroom_private.podcast_episodes'::regclass,
  'newsroom_private.podcast_playback_receipts'::regclass,
  'newsroom_private.podcast_publications'::regclass,
  'newsroom_private.podcast_show_distribution_metadata'::regclass,
  'newsroom_private.podcast_shows'::regclass,
  'newsroom_private.publication_events'::regclass,
  'newsroom_private.reader_notice_events'::regclass,
  'newsroom_private.reader_notice_reads'::regclass,
  'newsroom_private.review_feedback_receipts'::regclass,
  'newsroom_private.reviewed_publication_schedules'::regclass,
  'newsroom_private.short_media_sources'::regclass,
  'newsroom_private.story_review_decisions'::regclass,
  'newsroom_private.story_review_epochs'::regclass,
  'newsroom_private.story_review_requests'::regclass,
  'newsroom_private.story_translation_events'::regclass,
  'newsroom_private.story_translation_links'::regclass,
  'newsroom_private.translation_memory_alignments'::regclass,
  'newsroom_private.translation_memory_baselines'::regclass,
  'newsroom_private.translation_revision_job_bindings'::regclass,
  'newsroom_private.translation_revision_proposal_applications'::regclass,
  'newsroom_private.translation_revision_proposals'::regclass,
  'newsroom_private.translation_story_job_bindings'::regclass,
  'newsroom_private.translation_story_proposal_applications'::regclass,
  'newsroom_private.translation_story_proposals'::regclass,
  'newsroom_private.work_assignment_events'::regclass,
  'newsroom_private.work_assignment_members'::regclass,
  'newsroom_private.work_assignments'::regclass,
  'newsroom_private.writer_draft_requests'::regclass
];
 v regclass; n integer;
BEGIN
 IF current_user<>'postgres' OR current_database()<>'postgres'
    OR current_setting('ct.clean_slate_reset_authorized',true) IS DISTINCT FROM 'yes'
    OR current_setting('ct.clean_slate_backup_sha256',true) !~ '^[0-9a-f]{64}$'
    OR (SELECT count(*) FROM public.stories)<>24
    OR (SELECT count(*) FROM public.media_assets)<>25
    OR (SELECT count(*) FROM auth.users)<>4
    OR NOT EXISTS(SELECT 1 FROM storage.buckets WHERE id='media' AND public=false)
    OR EXISTS (SELECT 1 FROM storage.objects
               WHERE bucket_id IN ('media','media-drafts','media-origin',
                 'video-shorts','multimedia-originals','editorial-video-delivery',
                 'podcast-delivery','short-caption-delivery'))
 THEN RAISE EXCEPTION 'Reset blocked: backup, authorization, inventory or private Storage purge missing';END IF;
 IF NOT EXISTS(SELECT 1 FROM information_schema.tables WHERE table_schema='public' AND table_name='homepage_layout_drafts')
 THEN RAISE EXCEPTION 'Homepage layout preservation cannot be verified';END IF;
 -- Abort if schema growth introduced dependent relations that are not
 -- explicitly included; SET NULL is permitted for preserved editorial profiles.
 IF EXISTS(
   SELECT 1 FROM pg_constraint fk
   WHERE fk.contype='f' AND fk.confrelid=ANY(pending)
     AND NOT fk.conrelid=ANY(pending)
     AND fk.confdeltype<>'n'
 ) THEN RAISE EXCEPTION 'Unknown FK dependency: revise approved deletion allowlist'; END IF;
 n:=coalesce(array_length(pending,1),0);
 FOR i IN 1..n LOOP
   SELECT p INTO v FROM unnest(pending) p
    WHERE NOT EXISTS(SELECT 1 FROM pg_constraint fk
                     WHERE fk.contype='f' AND fk.confrelid=p
                       AND fk.conrelid<>p AND fk.conrelid=ANY(pending))
    ORDER BY p::text LIMIT 1;
   IF v IS NULL THEN RAISE EXCEPTION 'Deletion dependency cycle'; END IF;
   EXECUTE format('DELETE FROM %s',v);
   pending:=array_remove(pending,v);
 END LOOP;
 IF (SELECT count(*) FROM public.stories)<>0
    OR (SELECT count(*) FROM public.media_assets)<>0
    OR (SELECT count(*) FROM auth.users)<>4
 THEN RAISE EXCEPTION 'Reset postconditions failed';END IF;
END $gate$;
ALTER TABLE public.story_categories ENABLE TRIGGER ct06c_guard_live_category;
ALTER TABLE public.story_tags ENABLE TRIGGER ct06c_guard_live_tag;
COMMIT;

    OR (SELECT count(*) FROM public.stories)<>24
    OR (SELECT count(*) FROM public.media_assets)<>25
    OR (SELECT count(*) FROM auth.users)<>4
    OR NOT EXISTS(SELECT 1 FROM storage.buckets WHERE id='media' AND public=false)
    OR EXISTS(SELECT 1 FROM storage.objects WHERE bucket_id IN(
        'media','media-drafts','media-origin','video-shorts','multimedia-originals',
        'editorial-video-delivery','podcast-delivery','short-caption-delivery'))
    OR (SELECT count(*) FROM pg_trigger t WHERE (t.tgrelid='public.story_categories'::regclass
                 AND t.tgname='ct06c_guard_live_category' AND t.tgenabled='O')
                 OR (t.tgrelid='public.story_tags'::regclass
                 AND t.tgname='ct06c_guard_live_tag' AND t.tgenabled='O'))<>2
 THEN RAISE EXCEPTION 'Reset preflight denied: backup, inventory, storage or live trigger state'; END IF;
END $preflight$;
-- These two guards reject taxonomy deletion for published stories. Freeze all
-- writes during cutover. Only these exact guards are exempted, in this one
-- transaction; all FK constraints and other editorial triggers remain active.
ALTER TABLE public.story_categories DISABLE TRIGGER ct06c_guard_live_category;
ALTER TABLE public.story_tags DISABLE TRIGGER ct06c_guard_live_tag;
DO $gate$
DECLARE pending regclass[] := ARRAY[
  'public.bookmarks'::regclass,
  'public.breaking_news'::regclass,
  'public.comment_reports'::regclass,
  'public.comments'::regclass,
  'public.homepage_slots'::regclass,
  'public.media_asset_tags'::regclass,
  'public.media_audit_log'::regclass,
  'public.media_collection_items'::regclass,
  'public.media_collections'::regclass,
  'public.media_favorites'::regclass,
  'public.media_private_drafts'::regclass,
  'public.media_usage'::regclass,
  'public.media_versions'::regclass,
  'public.staff_story_assignments'::regclass,
  'public.stories'::regclass,
  'public.story_categories'::regclass,
  'public.story_revisions'::regclass,
  'public.story_tags'::regclass,
  'public.story_versions'::regclass,
  'public.media_assets'::regclass,
  'newsroom_private.editorial_video_publications'::regclass,
  'newsroom_private.newsletter_deliveries'::regclass,
  'newsroom_private.podcast_distribution_events'::regclass,
  'newsroom_private.podcast_episodes'::regclass,
  'newsroom_private.podcast_playback_receipts'::regclass,
  'newsroom_private.podcast_publications'::regclass,
  'newsroom_private.podcast_show_distribution_metadata'::regclass,
  'newsroom_private.podcast_shows'::regclass,
  'newsroom_private.publication_events'::regclass,
  'newsroom_private.reader_notice_events'::regclass,
  'newsroom_private.reader_notice_reads'::regclass,
  'newsroom_private.review_feedback_receipts'::regclass,
  'newsroom_private.reviewed_publication_schedules'::regclass,
  'newsroom_private.short_media_sources'::regclass,
  'newsroom_private.story_review_decisions'::regclass,
  'newsroom_private.story_review_epochs'::regclass,
  'newsroom_private.story_review_requests'::regclass,
  'newsroom_private.story_translation_events'::regclass,
  'newsroom_private.story_translation_links'::regclass,
  'newsroom_private.translation_memory_alignments'::regclass,
  'newsroom_private.translation_memory_baselines'::regclass,
  'newsroom_private.translation_revision_job_bindings'::regclass,
  'newsroom_private.translation_revision_proposal_applications'::regclass,
  'newsroom_private.translation_revision_proposals'::regclass,
  'newsroom_private.translation_story_job_bindings'::regclass,
  'newsroom_private.translation_story_proposal_applications'::regclass,
  'newsroom_private.translation_story_proposals'::regclass,
  'newsroom_private.work_assignment_events'::regclass,
  'newsroom_private.work_assignment_members'::regclass,
  'newsroom_private.work_assignments'::regclass,
  'newsroom_private.writer_draft_requests'::regclass
];
 v regclass; n integer; boundary integer;
BEGIN
 IF current_user<>'postgres' OR current_database()<>'postgres'
    OR current_setting('ct.clean_slate_reset_authorized',true) IS DISTINCT FROM 'yes'
    OR current_setting('ct.clean_slate_backup_sha256',true) !~ '^[0-9a-f]{64}$'
    OR (SELECT count(*) FROM public.stories)<>24
    OR (SELECT count(*) FROM public.media_assets)<>25
    OR (SELECT count(*) FROM auth.users)<>4
    OR NOT EXISTS(SELECT 1 FROM storage.buckets WHERE id='media' AND public=false)
    OR EXISTS (SELECT 1 FROM storage.objects
               WHERE bucket_id IN ('media','media-drafts','media-origin',
                 'video-shorts','multimedia-originals','editorial-video-delivery',
                 'podcast-delivery','short-caption-delivery'))
 THEN RAISE EXCEPTION 'Reset blocked: backup, authorization, inventory or private Storage purge missing';END IF;
 IF NOT EXISTS(SELECT 1 FROM information_schema.tables WHERE table_schema='public' AND table_name='homepage_layout_drafts')
 THEN RAISE EXCEPTION 'Homepage layout preservation cannot be verified';END IF;
 -- Abort if schema growth introduced dependent relations that are not
 -- explicitly included; SET NULL is permitted for preserved editorial profiles.
 IF EXISTS(
   SELECT 1 FROM pg_constraint fk
   WHERE fk.contype='f' AND fk.confrelid=ANY(pending)
     AND NOT fk.conrelid=ANY(pending)
     AND fk.confdeltype<>'n'
 ) THEN RAISE EXCEPTION 'Unknown FK dependency: revise approved deletion allowlist'; END IF;
 n:=coalesce(array_length(pending,1),0);
 FOR i IN 1..n LOOP
   SELECT p INTO v FROM unnest(pending) p
    WHERE NOT EXISTS(SELECT 1 FROM pg_constraint fk
                     WHERE fk.contype='f' AND fk.confrelid=p
                       AND fk.conrelid<>p AND fk.conrelid=ANY(pending))
    ORDER BY p::text LIMIT 1;
   IF v IS NULL THEN RAISE EXCEPTION 'Deletion dependency cycle'; END IF;
   EXECUTE format('DELETE FROM %s',v);
   pending:=array_remove(pending,v);
 END LOOP;
 IF (SELECT count(*) FROM public.stories)<>0
    OR (SELECT count(*) FROM public.media_assets)<>0
    OR (SELECT count(*) FROM auth.users)<>4
 THEN RAISE EXCEPTION 'Reset postconditions failed';END IF;
END $gate$;
COMMIT;
