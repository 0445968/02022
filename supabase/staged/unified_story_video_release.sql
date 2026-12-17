-- Candidate: install after unified_editorial_spec and unified_multimedia_library.
-- Initial video/Short/audio publication only. Install after unified_editorial_relationships. Existing reviewed/owner publication
-- authorization remains mandatory; do not activate until integrated tests pass.
begin;
create table newsroom_private.story_video_releases(
 id uuid primary key default gen_random_uuid(),
 story_id uuid not null references public.stories(id) on delete restrict,
 actor uuid not null references auth.users(id),
 source_body jsonb not null,
 source_updated_at timestamptz not null,
 source_revision_id uuid,
 base_release_id uuid references newsroom_private.story_video_releases(id) on delete restrict,
 base_live_updated_at timestamptz,
 check((source_revision_id is null and base_release_id is null and base_live_updated_at is null) or (source_revision_id is not null and base_release_id is not null and base_live_updated_at is not null)),
 format text not null check(format in ('video','short','audio')),
 recording_language text not null check(recording_language in ('en','es')),
 show_id uuid references newsroom_private.podcast_shows(id) on delete restrict,
 show_title text,
 state text not null default 'prepared' check(state in ('prepared','active','retired')),
 rights_declared_at timestamptz not null default clock_timestamp(),
 prepared_at timestamptz not null default clock_timestamp(),
 activated_at timestamptz
);
-- Explicit review-only enablement after isolated acceptance. No client writes.
create table newsroom_private.unified_recording_publication_settings(
 singleton boolean primary key default true check(singleton),
 enabled boolean not null default false,
 revisions_enabled boolean not null default false
);
insert into newsroom_private.unified_recording_publication_settings(singleton) values(true);
alter table newsroom_private.unified_recording_publication_settings enable row level security;
revoke all on newsroom_private.unified_recording_publication_settings from public,anon,authenticated,service_role;
create unique index story_video_one_active on newsroom_private.story_video_releases(story_id) where state='active';
create index story_video_preparation on newsroom_private.story_video_releases(story_id,prepared_at desc) where state='prepared';
create table newsroom_private.story_video_release_files(
 release_id uuid not null references newsroom_private.story_video_releases(id) on delete restrict,
 role text not null check(role in ('primary','cover','captionEn','captionEs')),
 source_id uuid not null references newsroom_private.multimedia_originals(id) on delete restrict,
 path text not null unique,
 mime text not null,
 bytes bigint not null check(bytes between 1 and 52428800),
 primary key(release_id,role)
);
alter table newsroom_private.story_video_releases enable row level security;
alter table newsroom_private.story_video_release_files enable row level security;
revoke all on newsroom_private.story_video_releases,newsroom_private.story_video_release_files from public,anon,authenticated,service_role;
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('story-video-delivery','story-video-delivery',false,52428800,array['video/mp4','video/webm','audio/mpeg','audio/wav','audio/x-wav','audio/mp4','image/jpeg','image/png','image/webp','text/vtt']);

create function newsroom_private.story_video_owner_scope(p_story uuid) returns boolean language sql stable security invoker set search_path='' as $$
select coalesce(newsroom_private.multimedia_owner(),false)
 and newsroom_private.publication_actor_permission(auth.uid(),'story.publish',p_story)
 and newsroom_private.publication_actor_permission(auth.uid(),'story.edit_all',p_story)
 and newsroom_private.publication_actor_permission(auth.uid(),'story.view_all',p_story)
$$;
revoke all on function newsroom_private.story_video_owner_scope(uuid) from public,anon,authenticated,service_role;

create function newsroom_private.prepare_story_video(p_story uuid,p_rights boolean) returns jsonb language plpgsql security definer set search_path='' as $$
declare s public.stories%rowtype; rid uuid; entry record; m newsroom_private.multimedia_originals%rowtype; fmt text; refs jsonb; file_name text; series jsonb; sid uuid; stitle text; recording_lang text; rev public.story_revisions%rowtype; base_id uuid; live_updated timestamptz;
begin
 perform pg_advisory_xact_lock(202611,2302);
 lock table public.staff_memberships,public.staff_member_roles in share mode;
 if p_rights is distinct from true or not coalesce(newsroom_private.story_video_owner_scope(p_story),false) then raise exception 'Publication preparation denied' using errcode='42501';end if;
 select * into s from public.stories where id=p_story for update;
 if not found or s.access_level::text<>'public' then raise exception 'Public story required' using errcode='22023';end if;
 if s.status='published' then
  if not coalesce(newsroom_private.pcr_owner_publish_scope(auth.uid(),p_story,'revision'),false) or not exists(select 1 from newsroom_private.unified_recording_publication_settings where singleton and enabled and revisions_enabled) then raise exception 'Recording revision preparation disabled' using errcode='42501';end if;
  select id into base_id from newsroom_private.story_video_releases where story_id=s.id and state='active' and format=s.body->'attrs'->'editorial'->>'format' for update;
  live_updated:=s.updated_at;
  select * into rev from public.story_revisions where story_id=s.id for update;
  if not found or base_id is null or rev.status<>'draft' or rev.access_level::text<>'public' or rev.body->'attrs'->'editorial'->>'format' is distinct from s.body->'attrs'->'editorial'->>'format' then raise exception 'Saved same-format public recording revision required' using errcode='22023';end if;
  s.body:=rev.body; s.updated_at:=rev.updated_at; s.language:=rev.language;
 elsif s.status<>'draft' or s.published_at is not null then raise exception 'Initial public draft required' using errcode='22023';end if;
 fmt:=s.body->'attrs'->'editorial'->>'format';refs:=s.body->'attrs'->'editorialMedia';
 if fmt is null or fmt not in ('video','short','audio') or not newsroom_private.valid_editorial_spec(s.body) or not newsroom_private.valid_editorial_media(s.body)
 or refs is null or not (refs?'primary' and refs?'cover') then raise exception 'Recording and cover required' using errcode='22023';end if;
 if not newsroom_private.valid_editorial_relationships(s.body) then raise exception 'Invalid relationships' using errcode='22023'; end if;
 if s.body->'attrs'->'editorial'->>'treatment'='episode' then
  series:=s.body->'attrs'->'editorialRelationships'->'series';
  if series is null then raise exception 'Podcast show required' using errcode='22023'; end if;
  sid:=(series->>'showId')::uuid;
  select title into stitle from newsroom_private.podcast_shows where id=sid and state='draft' for share;
  if not found then raise exception 'Active podcast show required' using errcode='22023'; end if;
 end if;
 if (refs?'captionEn' or refs?'captionEs') and not exists(select 1 from newsroom_private.multimedia_originals where id=(refs->>'primary')::uuid and mime in ('video/mp4','video/webm') and state='stored') then raise exception 'Captions require video' using errcode='22023'; end if;
 -- Inherit recording language only from the current linked source with
 -- the exact same immutable primary original. Article language may differ.
 select r.recording_language into recording_lang
 from newsroom_private.story_translation_links l
 join public.stories src on src.id=l.source_id
 join newsroom_private.story_video_releases r on r.story_id=src.id and r.state='active'
 join newsroom_private.story_video_release_files f on f.release_id=r.id and f.role='primary'
 where l.target_id=p_story and l.draft_fingerprint=newsroom_private.translation_source_fingerprint(src.id)
 and src.status='published' and src.access_level::text='public' and src.published_at<=statement_timestamp()
 and src.language=l.source_language and s.language=l.target_language
 and r.format=fmt and f.source_id=(refs->>'primary')::uuid
 and newsroom_private.story_video_owner_scope(src.id)
 for share of src,r,f;
 if base_id is not null then
  if (select count(distinct r.recording_language) from newsroom_private.story_video_releases r
      join newsroom_private.story_video_release_files f on f.release_id=r.id and f.role='primary'
      where r.story_id=p_story and r.state in ('active','retired') and f.source_id=(refs->>'primary')::uuid)>1
  then raise exception 'Ambiguous historical recording language' using errcode='22023';end if;
  select coalesce(min(r.recording_language),recording_lang) into recording_lang from newsroom_private.story_video_releases r
   join newsroom_private.story_video_release_files f on f.release_id=r.id and f.role='primary'
   where r.story_id=p_story and r.state in ('active','retired') and f.source_id=(refs->>'primary')::uuid;
 end if;
 recording_lang:=coalesce(recording_lang,s.language::text);
 if recording_lang not in ('en','es') then raise exception 'Unsupported recording language' using errcode='22023';end if;
 -- Reuse exact, unfinished preparation on retry; never overwrite stored bytes.
 select id into rid from newsroom_private.story_video_releases where story_id=p_story and actor=auth.uid()
 and state='prepared' and source_body=s.body and source_updated_at=s.updated_at and source_revision_id is not distinct from rev.id and base_release_id is not distinct from base_id and base_live_updated_at is not distinct from live_updated and recording_language=recording_lang and show_id is not distinct from sid and show_title is not distinct from stitle and prepared_at>clock_timestamp()-interval '1 day' order by prepared_at desc limit 1;
 if rid is null then
  if (select count(*) from newsroom_private.story_video_releases where story_id=p_story and state='prepared' and prepared_at>clock_timestamp()-interval '1 day')>=5 then raise exception 'Too many pending preparations' using errcode='22023';end if;
  insert into newsroom_private.story_video_releases(story_id,actor,source_body,source_updated_at,source_revision_id,base_release_id,base_live_updated_at,format,recording_language,show_id,show_title) values(p_story,auth.uid(),s.body,s.updated_at,rev.id,base_id,live_updated,fmt,recording_lang,sid,stitle) returning id into rid;
  for entry in select key,value from pg_catalog.jsonb_each_text(refs) where key<>'version' loop
   select * into m from newsroom_private.multimedia_originals where id=entry.value::uuid and state='stored' for share;
   if not found or not ((entry.key='primary' and (m.mime in ('video/mp4','video/webm') or (fmt='audio' and m.mime in ('audio/mpeg','audio/wav','audio/x-wav','audio/mp4')))) or (entry.key='cover' and m.mime in ('image/jpeg','image/png','image/webp')) or (entry.key in ('captionEn','captionEs') and m.mime='text/vtt')) then raise exception 'Invalid media source' using errcode='22023';end if;
   file_name:=case m.mime when 'video/mp4' then 'video.mp4' when 'video/webm' then 'video.webm' when 'audio/mpeg' then 'audio.mp3' when 'audio/wav' then 'audio.wav' when 'audio/x-wav' then 'audio.wav' when 'audio/mp4' then 'audio.m4a' when 'image/jpeg' then 'cover.jpg' when 'image/png' then 'cover.png' when 'image/webp' then 'cover.webp' else case entry.key when 'captionEn' then 'en.vtt' else 'es.vtt' end end;
   insert into newsroom_private.story_video_release_files values(rid,entry.key,m.id,p_story::text||'/'||rid::text||'/'||file_name,m.mime,m.bytes);
  end loop;
 end if;
 return jsonb_build_object('releaseId',rid,'storyId',p_story,'files',(select jsonb_agg(jsonb_build_object('role',f.role,'sourcePath',m.path,'path',f.path,'mime',f.mime,'bytes',f.bytes,'copied',exists(select 1 from storage.objects o where o.bucket_id='story-video-delivery' and o.name=f.path and o.owner_id=auth.uid()::text and o.metadata->>'size'=f.bytes::text and o.metadata->>'mimetype'=f.mime)) order by f.role) from newsroom_private.story_video_release_files f join newsroom_private.multimedia_originals m on m.id=f.source_id where f.release_id=rid));
end $$;
create function public.staff_prepare_story_video(p_story uuid,p_rights boolean) returns jsonb language sql security invoker set search_path='' as $$
select newsroom_private.prepare_story_video(p_story,p_rights) $$;
revoke all on function newsroom_private.prepare_story_video(uuid,boolean),public.staff_prepare_story_video(uuid,boolean) from public,anon,authenticated,service_role;
grant execute on function newsroom_private.prepare_story_video(uuid,boolean),public.staff_prepare_story_video(uuid,boolean) to authenticated;

create function newsroom_private.story_video_live(p_path text) returns boolean language sql stable security definer set search_path='' as $$
select exists(select 1 from newsroom_private.story_video_release_files f join newsroom_private.story_video_releases r on r.id=f.release_id join public.stories s on s.id=r.story_id
 where f.path=p_path and r.state='active' and s.status='published' and s.access_level::text='public' and s.published_at<=statement_timestamp()
 and s.body->'attrs'->'editorial'->>'format'=r.format)
$$;
create function newsroom_private.story_video_copy_allowed(p_path text) returns boolean language sql stable security definer set search_path='' as $$
select exists(select 1 from newsroom_private.story_video_release_files f join newsroom_private.story_video_releases r on r.id=f.release_id join public.stories s on s.id=r.story_id
 where f.path=p_path and r.state='prepared' and r.actor=auth.uid() and r.prepared_at>statement_timestamp()-interval '1 day'
 and newsroom_private.story_video_owner_scope(s.id)
 and ((r.source_revision_id is null and s.status='draft' and s.body=r.source_body and s.updated_at=r.source_updated_at)
 or (r.source_revision_id is not null and s.status='published' and s.access_level::text='public' and s.updated_at=r.base_live_updated_at
 and exists(select 1 from newsroom_private.story_video_releases b where b.id=r.base_release_id and b.story_id=s.id and b.state='active')
 and exists(select 1 from public.story_revisions v where v.id=r.source_revision_id and v.story_id=s.id and v.status='draft' and v.access_level::text='public' and v.body=r.source_body and v.updated_at=r.source_updated_at)
 and exists(select 1 from newsroom_private.unified_recording_publication_settings where singleton and enabled and revisions_enabled)
 and newsroom_private.pcr_owner_publish_scope(auth.uid(),s.id,'revision'))))
$$;
revoke all on function newsroom_private.story_video_live(text),newsroom_private.story_video_copy_allowed(text) from public,anon,authenticated,service_role;
grant execute on function newsroom_private.story_video_live(text) to anon,authenticated;
grant execute on function newsroom_private.story_video_copy_allowed(text) to authenticated;
create policy story_video_read on storage.objects for select to anon,authenticated using(bucket_id='story-video-delivery' and newsroom_private.story_video_live(name));
create policy story_video_read_anon_guard on storage.objects as restrictive for select to anon using(bucket_id<>'story-video-delivery' or newsroom_private.story_video_live(name));
create policy story_video_read_staff_guard on storage.objects as restrictive for select to authenticated using(bucket_id<>'story-video-delivery' or newsroom_private.story_video_live(name) or newsroom_private.story_video_copy_allowed(name));
create policy story_video_copy on storage.objects for insert to authenticated with check(bucket_id='story-video-delivery' and owner_id=auth.uid()::text and newsroom_private.story_video_copy_allowed(name));
create policy story_video_copy_guard on storage.objects as restrictive for insert to authenticated with check(bucket_id<>'story-video-delivery' or (owner_id=auth.uid()::text and newsroom_private.story_video_copy_allowed(name)));
create policy story_video_no_anon_insert on storage.objects as restrictive for insert to anon with check(bucket_id<>'story-video-delivery');
create policy story_video_no_update on storage.objects as restrictive for update to anon,authenticated using(bucket_id<>'story-video-delivery') with check(bucket_id<>'story-video-delivery');
create policy story_video_no_delete on storage.objects as restrictive for delete to anon,authenticated using(bucket_id<>'story-video-delivery');

-- Snapshot readiness is advisory for the review UI; the activation trigger
-- independently checks and locks the exact prepared release and delivery rows.
create function newsroom_private.unified_recording_publish_ready(p_story uuid) returns boolean
language sql stable security invoker set search_path='' as $fn$
select coalesce(newsroom_private.story_video_owner_scope(p_story),false)
 and exists(select 1 from newsroom_private.unified_recording_publication_settings where singleton and enabled)
 and exists(
 select 1 from public.stories s
 join lateral (
  select r.* from newsroom_private.story_video_releases r
  where r.story_id=s.id and r.actor=auth.uid() and r.state='prepared'
  and r.source_revision_id is null and r.source_body=s.body and r.source_updated_at=s.updated_at
  and r.prepared_at>statement_timestamp()-interval '1 day'
  order by r.prepared_at desc,r.id desc limit 1
 ) r on true
 where s.id=p_story and s.status='draft' and s.published_at is null and s.access_level::text='public'
 and s.body->'attrs'->'editorial'->>'format'=r.format
 and not coalesce((s.body->'attrs')?'editorialBlocks',false)
 and exists(select 1 from newsroom_private.story_video_release_files f where f.release_id=r.id and f.role='primary')
 and exists(select 1 from newsroom_private.story_video_release_files f where f.release_id=r.id and f.role='cover')
 and (r.show_id is null or exists(select 1 from newsroom_private.podcast_shows p where p.id=r.show_id and p.state='draft' and p.title=r.show_title))
 and not exists(select 1 from newsroom_private.story_video_release_files f where f.release_id=r.id and not exists(
  select 1 from storage.objects o where o.bucket_id='story-video-delivery' and o.name=f.path
  and o.owner_id=auth.uid()::text and o.metadata->>'size'=f.bytes::text and o.metadata->>'mimetype'=f.mime))
 )
$fn$;
revoke all on function newsroom_private.unified_recording_publish_ready(uuid) from public,anon,authenticated,service_role;

-- Independent current revision readiness; the base release and live timestamp
-- are part of the preparation identity and must remain unchanged.
create function newsroom_private.unified_recording_revision_ready(p_story uuid) returns boolean
language sql stable security invoker set search_path='' as $fn$
select coalesce(newsroom_private.story_video_owner_scope(p_story),false)
 and coalesce(newsroom_private.pcr_owner_publish_scope(auth.uid(),p_story,'revision'),false)
 and exists(select 1 from newsroom_private.unified_recording_publication_settings where singleton and enabled and revisions_enabled)
 and exists(
 select 1 from public.stories s join public.story_revisions v on v.story_id=s.id
 join newsroom_private.story_video_releases b on b.story_id=s.id and b.state='active'
 join lateral (select r.* from newsroom_private.story_video_releases r
 where r.story_id=s.id and r.actor=auth.uid() and r.state='prepared'
 and r.source_revision_id=v.id and r.source_body=v.body and r.source_updated_at=v.updated_at
 and r.base_release_id=b.id and r.base_live_updated_at=s.updated_at
 and r.prepared_at>statement_timestamp()-interval '1 day' order by r.prepared_at desc,r.id desc limit 1) r on true
 where s.id=p_story and s.status='published' and s.access_level::text='public'
 and v.status='draft' and v.access_level::text='public' and v.language in ('en','es')
 and b.format=s.body->'attrs'->'editorial'->>'format' and r.format=b.format and r.format=v.body->'attrs'->'editorial'->>'format'
 and not coalesce((v.body->'attrs')?'editorialBlocks',false)
 and exists(select 1 from newsroom_private.story_video_release_files f where f.release_id=r.id and f.role='primary')
 and exists(select 1 from newsroom_private.story_video_release_files f where f.release_id=r.id and f.role='cover')
 and (r.show_id is null or exists(select 1 from newsroom_private.podcast_shows p where p.id=r.show_id and p.state='draft' and p.title=r.show_title))
 and not exists(select 1 from newsroom_private.story_video_release_files f where f.release_id=r.id and not exists(
  select 1 from storage.objects o where o.bucket_id='story-video-delivery' and o.name=f.path
  and o.owner_id=auth.uid()::text and o.metadata->>'size'=f.bytes::text and o.metadata->>'mimetype'=f.mime))
 )
$fn$;
revoke all on function newsroom_private.unified_recording_revision_ready(uuid) from public,anon,authenticated,service_role;

-- Last BEFORE trigger: existing publication checks run first, then a verified
-- preparation is activated in the same transaction. Strip private source IDs
-- from publicly readable body. Revisions/republication deliberately blocked
-- until the corresponding private reference restoration path is integrated.
create function newsroom_private.activate_story_video() returns trigger language plpgsql security definer set search_path='' as $$
declare fmt text:=new.body->'attrs'->'editorial'->>'format'; rid uuid; prior_id uuid; rev public.story_revisions%rowtype;
begin
 if tg_op='UPDATE' and old.status='published' and old.body->'attrs'->'editorial'->>'format' in ('video','short','audio') then
  if new.status<>'published' or new.access_level::text<>'public' then
   if new.body is distinct from old.body then raise exception 'Archive must not change recording body' using errcode='22023';end if;
   update newsroom_private.story_video_releases set state='retired' where story_id=new.id and state='active';
   return new;
  end if;
  if not coalesce(newsroom_private.publication_permitted(new.id),false) then
   if new.body is distinct from old.body then raise exception 'Verified recording revision required' using errcode='42501';end if;
   return new;
  end if;
  lock table newsroom_private.unified_recording_publication_settings in share mode;
  select * into rev from public.story_revisions where story_id=new.id for update;
  if not found or new.body is distinct from rev.body or new.language is distinct from rev.language
   or fmt is distinct from old.body->'attrs'->'editorial'->>'format'
   or not coalesce(newsroom_private.unified_recording_revision_ready(new.id),false)
   then raise exception 'Verified recording revision required' using errcode='22023';end if;
  select id into prior_id from newsroom_private.story_video_releases where story_id=new.id and state='active' for update;
  select id into rid from newsroom_private.story_video_releases where story_id=new.id and actor=auth.uid() and state='prepared' and source_revision_id=rev.id
   and source_body=rev.body and source_updated_at=rev.updated_at and base_release_id=prior_id and base_live_updated_at=old.updated_at
   and prepared_at>statement_timestamp()-interval '1 day' order by prepared_at desc,id desc limit 1 for update;
 elsif new.status='published' and fmt in ('video','short','audio') then
  if tg_op<>'UPDATE' then raise exception 'Saved draft required' using errcode='22023';end if;
  lock table newsroom_private.unified_recording_publication_settings in share mode;
  if not coalesce(newsroom_private.unified_recording_publish_ready(new.id),false) then raise exception 'Recording preparation is incomplete or publication disabled' using errcode='22023';end if;
  if not coalesce(newsroom_private.pcr_owner_publish_scope(auth.uid(),new.id,'draft'),false) then raise exception 'Owner publication required' using errcode='42501';end if;
  if old.status<>'draft' or old.published_at is not null or new.access_level::text<>'public'
    or not coalesce(newsroom_private.publication_permitted(new.id),false) or not coalesce(newsroom_private.story_video_owner_scope(new.id),false)
    or new.body is distinct from old.body then raise exception 'Verified video publication required' using errcode='42501';end if;
  select id into rid from newsroom_private.story_video_releases where story_id=new.id and actor=auth.uid() and state='prepared' and source_revision_id is null and source_body=old.body and source_updated_at=old.updated_at and prepared_at>statement_timestamp()-interval '1 day' order by prepared_at desc,id desc limit 1 for update;
 end if;
 if new.status='published' and fmt in ('video','short','audio') then
  if rid is null or not exists(select 1 from newsroom_private.story_video_release_files where release_id=rid and role='primary') or not exists(select 1 from newsroom_private.story_video_release_files where release_id=rid and role='cover') then raise exception 'Prepare video and cover first' using errcode='22023';end if;
  perform 1 from newsroom_private.podcast_shows p join newsroom_private.story_video_releases r on r.show_id=p.id where r.id=rid for share of p;
  if exists(select 1 from newsroom_private.story_video_releases r where r.id=rid and r.show_id is not null and not exists(select 1 from newsroom_private.podcast_shows p where p.id=r.show_id and p.state='draft' and p.title=r.show_title)) then raise exception 'Podcast show changed; prepare again' using errcode='22023'; end if;
  perform 1 from storage.objects o join newsroom_private.story_video_release_files f on f.path=o.name where f.release_id=rid and o.bucket_id='story-video-delivery' order by o.name for share of o;
  if exists(select 1 from newsroom_private.story_video_release_files f where f.release_id=rid and not exists(select 1 from storage.objects o where o.bucket_id='story-video-delivery' and o.name=f.path and o.owner_id=auth.uid()::text and o.metadata->>'size'=f.bytes::text and o.metadata->>'mimetype'=f.mime)) then raise exception 'Delivery copy incomplete' using errcode='22023';end if;
  if prior_id is not null then update newsroom_private.story_video_releases set state='retired' where id=prior_id and state='active';end if;
  update newsroom_private.story_video_releases set state='active',activated_at=clock_timestamp() where id=rid;
  new.body:=new.body#-'{attrs,editorialMedia}'#-'{attrs,editorialRelationships}';
 end if;
 return new;
end $$;
revoke all on function newsroom_private.activate_story_video() from public,anon,authenticated,service_role;
create trigger zz_unified_story_video_activation before insert or update on public.stories for each row execute function newsroom_private.activate_story_video();
alter table public.stories drop constraint unified_editorial_draft_only_check;
alter table public.stories add constraint unified_editorial_draft_only_check check(status::text not in ('published','scheduled') or not coalesce((body->'attrs')?'editorial',false) or (body->'attrs'->'editorial'->>'format'='written' and body->'attrs'->'editorial'->>'treatment'='article') or (status::text='published' and body->'attrs'->'editorial'->>'format' in ('video','short','audio'))) not valid;
-- Keep unified_private_media_draft_only in force: trigger must strip refs.
create function newsroom_private.read_story_video(p_story uuid) returns jsonb language sql stable security definer set search_path='' as $$
select jsonb_build_object('storyId',s.id,'releaseId',r.id,'format',r.format,'language',s.language,'recordingLanguage',r.recording_language,'files',(
 select jsonb_agg(jsonb_build_object('role',f.role,'path',f.path,'mime',f.mime) order by f.role) from newsroom_private.story_video_release_files f where f.release_id=r.id))
from public.stories s join newsroom_private.story_video_releases r on r.story_id=s.id and r.state='active'
where s.id=p_story and s.status='published' and s.access_level::text='public' and s.published_at<=statement_timestamp() and s.body->'attrs'->'editorial'->>'format'=r.format
$$;
create function public.read_public_story_video(p_story uuid) returns jsonb language sql stable security invoker set search_path='' as $$ select newsroom_private.read_story_video(p_story) $$;
revoke all on function newsroom_private.read_story_video(uuid),public.read_public_story_video(uuid) from public,anon,authenticated,service_role;
grant execute on function newsroom_private.read_story_video(uuid),public.read_public_story_video(uuid) to anon,authenticated;
-- Safe, release-bound context: no show IDs, unpublished target IDs or source metadata.
create function newsroom_private.read_story_recording_context(p_story uuid) returns jsonb language sql stable security definer set search_path='' as $$
select jsonb_build_object('series',case when r.show_id is null then null else jsonb_build_object('title',r.show_title,'season',r.source_body->'attrs'->'editorialRelationships'->'series'->'season','episode',r.source_body->'attrs'->'editorialRelationships'->'series'->'episode') end,
 'related',coalesce((select jsonb_agg(jsonb_build_object('slug',t.slug,'title',t.headline,'language',t.language,'kind',a.ref->>'kind') order by a.ord)
 from pg_catalog.jsonb_array_elements(coalesce(r.source_body->'attrs'->'editorialRelationships'->'related','[]'::jsonb)) with ordinality a(ref,ord)
 join public.stories t on t.id=(a.ref->>'storyId')::uuid
 where t.status='published' and t.access_level::text='public' and t.published_at<=statement_timestamp()),'[]'::jsonb))
from newsroom_private.story_video_releases r join public.stories s on s.id=r.story_id
where s.id=p_story and r.state='active' and s.status='published' and s.access_level::text='public' and s.published_at<=statement_timestamp() and s.body->'attrs'->'editorial'->>'format'=r.format
$$;
create function public.read_public_story_recording_context(p_story uuid) returns jsonb language sql stable security invoker set search_path='' as $$ select newsroom_private.read_story_recording_context(p_story) $$;
revoke all on function newsroom_private.read_story_recording_context(uuid),public.read_public_story_recording_context(uuid) from public,anon,authenticated,service_role;
grant execute on function newsroom_private.read_story_recording_context(uuid),public.read_public_story_recording_context(uuid) to anon,authenticated;
-- Bind snapshots of the exact public body to the live release only while an
-- existing publication permit is held. History never exposes private IDs.
create table newsroom_private.recording_version_releases(
 version_id uuid primary key references public.story_versions(id) on delete restrict,
 release_id uuid not null references newsroom_private.story_video_releases(id) on delete restrict
);
alter table newsroom_private.recording_version_releases enable row level security;
revoke all on newsroom_private.recording_version_releases from public,anon,authenticated,service_role;
create function newsroom_private.capture_recording_version_release() returns trigger
language plpgsql security definer set search_path='' as $fn$
begin
 if coalesce(newsroom_private.publication_permitted(new.story_id),false) then
  insert into newsroom_private.recording_version_releases(version_id,release_id)
  select new.id,r.id from newsroom_private.story_video_releases r join public.stories s on s.id=r.story_id
  where s.id=new.story_id and s.status='published' and r.state='active' and s.body=new.body and s.language=new.language
  and s.body->'attrs'->'editorial'->>'format'=r.format;
 end if;
 return new;
end $fn$;
revoke all on function newsroom_private.capture_recording_version_release() from public,anon,authenticated,service_role;
create trigger unified_recording_version_release after insert on public.story_versions for each row execute function newsroom_private.capture_recording_version_release();

-- Owner-only recovery of the exact immutable release document. Historical
-- lookup requires the explicit version mapping; no title/date guesses.
-- The function is read-only; restoration is saved as a normal private revision.
create function newsroom_private.read_recording_restore_body(p_story uuid,p_version uuid default null)
returns jsonb language plpgsql stable security definer set search_path='' as $fn$
declare s public.stories%rowtype; v public.story_versions%rowtype;
 r newsroom_private.story_video_releases%rowtype; expected jsonb; refs jsonb;
begin
 if not coalesce(newsroom_private.story_video_owner_scope(p_story),false)
 or not coalesce(newsroom_private.pcr_owner_publish_scope(auth.uid(),p_story,'revision'),false)
 or not exists(select 1 from newsroom_private.unified_recording_publication_settings where singleton and enabled and revisions_enabled)
 then raise exception 'Recording restoration unavailable' using errcode='42501';end if;
 select * into s from public.stories where id=p_story and status='published' and access_level::text='public';
 if not found then raise exception 'Published public story required' using errcode='22023';end if;
 if p_version is null then
  select * into r from newsroom_private.story_video_releases where story_id=p_story and state='active';
  expected:=s.body;
 else
  select * into v from public.story_versions where id=p_version and story_id=p_story;
  if not found then raise exception 'Version not found for story' using errcode='22023';end if;
  select x.* into r from newsroom_private.recording_version_releases m
  join newsroom_private.story_video_releases x on x.id=m.release_id
  where m.version_id=v.id and x.story_id=p_story and x.state in ('active','retired');
  expected:=v.body;
 end if;
 if r.id is null or r.format is distinct from s.body->'attrs'->'editorial'->>'format'
 or r.format is distinct from expected->'attrs'->'editorial'->>'format'
 or (r.source_body#-'{attrs,editorialMedia}'#-'{attrs,editorialRelationships}') is distinct from expected
 or not newsroom_private.valid_editorial_media(r.source_body)
 or not newsroom_private.valid_editorial_relationships(r.source_body)
 then raise exception 'Exact recording history unavailable' using errcode='22023';end if;
 refs:=r.source_body->'attrs'->'editorialMedia';
 if refs is null or not (refs?'primary' and refs?'cover')
 or (select count(*) from newsroom_private.story_video_release_files f where f.release_id=r.id) <>
    (select count(*) from pg_catalog.jsonb_object_keys(refs) k where k<>'version')
 or exists(select 1 from pg_catalog.jsonb_each_text(refs) e where e.key<>'version' and not exists(
  select 1 from newsroom_private.story_video_release_files f
  join newsroom_private.multimedia_originals o on o.id=f.source_id and o.state='stored'
  where f.release_id=r.id and f.role=e.key and f.source_id=e.value::uuid and o.mime=f.mime and o.bytes=f.bytes))
 then raise exception 'Recording originals unavailable' using errcode='22023';end if;
 return r.source_body;
end $fn$;
create function public.staff_read_recording_restore_body(p_story uuid,p_version uuid default null)
returns jsonb language sql stable security invoker set search_path=''
return newsroom_private.read_recording_restore_body(p_story,p_version);
revoke all on function newsroom_private.read_recording_restore_body(uuid,uuid),public.staff_read_recording_restore_body(uuid,uuid) from public,anon,authenticated,service_role;
grant execute on function newsroom_private.read_recording_restore_body(uuid,uuid),public.staff_read_recording_restore_body(uuid,uuid) to authenticated;

-- Internal grouping only: never expose original IDs or translation fingerprints.
-- A stale, withdrawn, separately recorded or differently formatted story is
-- not collapsed. Podcast series must match for an audio pair.
create function newsroom_private.unified_current_recording_pairs()
returns table(source_story uuid,target_story uuid)
language sql stable security invoker set search_path='' set timezone='UTC' as $fn$
 select s.id,t.id
 from newsroom_private.story_translation_links l
 join public.stories s on s.id=l.source_id
 join public.stories t on t.id=l.target_id
 join newsroom_private.story_video_releases sr on sr.story_id=s.id and sr.state='active'
 join newsroom_private.story_video_releases tr on tr.story_id=t.id and tr.state='active'
 join newsroom_private.story_video_release_files sf on sf.release_id=sr.id and sf.role='primary'
 join newsroom_private.story_video_release_files tf on tf.release_id=tr.id and tf.role='primary'
 where s.status='published' and t.status='published'
 and s.access_level::text='public' and t.access_level::text='public'
 and s.published_at<=statement_timestamp() and t.published_at<=statement_timestamp()
 and s.language=l.source_language and t.language=l.target_language
 and l.published_fingerprint is not null and l.published_fingerprint=newsroom_private.translation_source_fingerprint(s.id)
 and (exists(select 1 from newsroom_private.publication_events e where e.story_id=t.id and e.kind='draft')
      or exists(select 1 from newsroom_private.pcr_owner_publication_events e where e.story_id=t.id and e.kind='draft'))
 and sr.format=tr.format and sf.source_id=tf.source_id and sf.mime=tf.mime
 and sr.recording_language=tr.recording_language
 and s.body->'attrs'->'editorial'->>'format'=sr.format
 and t.body->'attrs'->'editorial'->>'format'=tr.format
 and s.body->'attrs'->'editorial'->>'treatment'=t.body->'attrs'->'editorial'->>'treatment'
 and sr.show_id is not distinct from tr.show_id
 and sr.source_body->'attrs'->'editorialRelationships'->'series' is not distinct from tr.source_body->'attrs'->'editorialRelationships'->'series'
 and exists(select 1 from newsroom_private.story_video_release_files f where f.release_id=sr.id and f.role='cover')
 and exists(select 1 from newsroom_private.story_video_release_files f where f.release_id=tr.id and f.role='cover')
$fn$;
revoke all on function newsroom_private.unified_current_recording_pairs() from public,anon,authenticated,service_role;
commit;
