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
 -- Structured public content must be complete and explicitly enabled.
 and exists(select 1 from public.stories s where s.id=p_story and
  case when p_kind='draft' then newsroom_private.structured_publication_ready(s.body)
   when p_kind='revision' then exists(select 1 from public.story_revisions v where v.story_id=s.id
     and newsroom_private.structured_publication_ready(v.body))
   else false end)
 -- Keep final CT16 source/target integrity and scheduling isolation.
 and newsroom_private.pcr_linked_translation_ready(p_story)
 and not exists(select 1 from newsroom_private.story_translation_events a where a.source_id=p_story and a.action='access'
  and not exists(select 1 from newsroom_private.publication_events e where e.story_id=p_story and e.published_at>=a.created_at))
 and not exists(select 1 from newsroom_private.reviewed_publication_schedules q where q.story_id=p_story and q.state in ('pending','blocked'))
$fn$;
revoke all on function newsroom_private.pcr_owner_publish_eligible(uuid,text) from public,anon,authenticated,service_role;

-- Install this last, after both draft constraints and the recording activation
-- trigger. Only the existing owner publication permit may introduce structured
-- content into a live story. Scheduling remains blocked.
create function newsroom_private.guard_structured_publication() returns trigger
language plpgsql security definer set search_path='' as $fn$
declare structured boolean; kind text;
begin
 structured:=coalesce((new.body->'attrs')?'editorialBlocks',false)
   or (coalesce(new.body->'attrs'->'editorial'->>'format','written')='written'
       and coalesce(new.body->'attrs'->'editorial'->>'treatment','article')<>'article');
 if not structured or new.status<>'published' then return new;end if;
 if tg_op='INSERT' then raise exception 'Saved structured draft required' using errcode='42501';end if;
 if old.status='published' and new.body is not distinct from old.body and new.access_level is not distinct from old.access_level then return new;end if;
 kind:=case when old.status='published' then 'revision' else 'draft' end;
 lock table newsroom_private.unified_structured_publication_settings in share mode;
 if not coalesce(newsroom_private.publication_permitted(new.id),false)
 or not coalesce(newsroom_private.pcr_owner_publish_scope(auth.uid(),new.id,kind),false)
 or new.access_level::text<>'public'
 or not coalesce(newsroom_private.structured_publication_ready(new.body),false)
 then raise exception 'Structured publication unavailable or incomplete' using errcode='42501';end if;
 return new;
end $fn$;
revoke all on function newsroom_private.guard_structured_publication() from public,anon,authenticated,service_role;
create trigger zzz_unified_structured_publication before insert or update on public.stories for each row execute function newsroom_private.guard_structured_publication();
alter table public.stories drop constraint unified_editorial_blocks_draft_only;
alter table public.stories add constraint unified_editorial_blocks_draft_only check(status::text<>'scheduled' or not coalesce((body->'attrs')?'editorialBlocks',false)) not valid;
alter table public.stories drop constraint unified_editorial_draft_only_check;
alter table public.stories add constraint unified_editorial_draft_only_check check(
 status::text not in ('published','scheduled') or not coalesce((body->'attrs')?'editorial',false)
 or (body->'attrs'->'editorial'->>'format'='written' and body->'attrs'->'editorial'->>'treatment'='article')
 or (status::text='published' and body->'attrs'->'editorial'->>'format' in ('written','video','short','audio'))
) not valid;
commit;
