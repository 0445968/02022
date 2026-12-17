-- Review candidate: install after pcr06_owner_editorial_publication, unified_story_video_release and unified_editorial_blocks.
-- Existing written owner workflow retained. No automatic activation.
begin;
create or replace function newsroom_private.pcr_owner_publish_eligible(p_story uuid,p_kind text)
returns boolean language sql stable security invoker set search_path='' as $fn$
 select newsroom_private.pcr_owner_publish_scope(auth.uid(),p_story,p_kind)
 and exists(select 1 from public.stories s where s.id=p_story and s.access_level::text='public'
  and ((p_kind='draft' and s.status='draft' and s.published_at is null and (s.originally_published_at is null or
    (exists(select 1 from newsroom_private.pcr_owner_release_settings where singleton and archive_enabled)
     and isfinite(s.originally_published_at::timestamptz) and s.originally_published_at::timestamptz<=statement_timestamp())))
   or (p_kind='revision' and s.status='published' and exists(
    select 1 from public.story_revisions r where r.story_id=s.id and r.status='draft'
    and r.access_level::text='public' and r.originally_published_at is not distinct from s.originally_published_at))))
 -- Preserve the original owner checks. Recording publication is limited to an
 -- exact initial draft or same-format prepared revision. Restoration stays separate.
 and exists(select 1 from public.stories s where s.id=p_story and
  (case when s.body->'attrs'->'editorial'->>'format' in ('video','short','audio')
    then (p_kind='draft' and newsroom_private.unified_recording_publish_ready(p_story))
      or (p_kind='revision' and newsroom_private.unified_recording_revision_ready(p_story))
    when p_kind='revision' and exists(select 1 from public.story_revisions r where r.story_id=s.id
     and r.body->'attrs'->'editorial'->>'format' in ('video','short','audio')) then false
    else true end))
 -- Keep final CT16 source/target integrity and scheduling isolation.
 and newsroom_private.pcr_linked_translation_ready(p_story)
 and not exists(select 1 from newsroom_private.story_translation_events a where a.source_id=p_story and a.action='access'
  and not exists(select 1 from newsroom_private.publication_events e where e.story_id=p_story and e.published_at>=a.created_at))
 and not exists(select 1 from newsroom_private.reviewed_publication_schedules q where q.story_id=p_story and q.state in ('pending','blocked'))
$fn$;
revoke all on function newsroom_private.pcr_owner_publish_eligible(uuid,text) from public,anon,authenticated,service_role;

commit;
