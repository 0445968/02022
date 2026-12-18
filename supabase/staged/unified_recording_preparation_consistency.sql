-- Separate staged correction following unified_recording_rpc_boundaries.sql.
-- Keep the rehearsed source immutable. Qualify the exact release projection
-- rather than disable PL/pgSQL variable-conflict detection (42702).
-- Enforce the selected format's actual MIME at draft intake and preparation.
begin;
create or replace function newsroom_private.guard_editorial_media_refs() returns trigger language plpgsql security definer set search_path='' as $$
declare refs jsonb:=new.body->'attrs'->'editorialMedia'; fmt text:=new.body->'attrs'->'editorial'->>'format'; entry record;
begin
 if tg_op='UPDATE' then
  if refs is not distinct from old.body->'attrs'->'editorialMedia' and fmt is not distinct from old.body->'attrs'->'editorial'->>'format' then return new;end if;
 end if;
 if refs is null then return new;end if;
 if not newsroom_private.valid_editorial_media(new.body) then raise exception 'Invalid editorial media references' using errcode='22023';end if;
 if not coalesce(newsroom_private.multimedia_access(),false) then raise exception 'Multimedia permission required' using errcode='42501';end if;
 for entry in select key,value from pg_catalog.jsonb_each_text(refs) where key<>'version' loop
  if not exists(select 1 from newsroom_private.multimedia_originals m where m.id=entry.value::uuid and m.state='stored' and
   ((entry.key='primary' and ((fmt in ('video','short') and m.mime in ('video/mp4','video/webm')) or (fmt='audio' and m.mime in ('audio/mpeg','audio/wav','audio/x-wav','audio/mp4')))) or (entry.key='cover' and m.mime like 'image/%') or (entry.key in ('captionEn','captionEs') and fmt in ('video','short') and m.mime='text/vtt'))) then raise exception 'Media is not stored or compatible' using errcode='22023';end if;
 end loop;
 return new;
end $$;
revoke all on function newsroom_private.guard_editorial_media_refs() from public,anon,authenticated,service_role;

create or replace function newsroom_private.prepare_story_video(p_story uuid,p_rights boolean) returns jsonb language plpgsql security definer set search_path='' as $$
declare s public.stories%rowtype; rid uuid; entry record; source_original newsroom_private.multimedia_originals%rowtype; fmt text; refs jsonb; file_name text; series jsonb; sid uuid; stitle text; recording_lang text; rev public.story_revisions%rowtype; base_id uuid; live_updated timestamptz;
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
 -- Validate primary against the selected format even when an exact older
 -- preparation could otherwise be reused.
 if not exists(select 1 from newsroom_private.multimedia_originals o where o.id=(refs->>'primary')::uuid and o.state='stored'
 and ((fmt in ('video','short') and o.mime in ('video/mp4','video/webm')) or (fmt='audio' and o.mime in ('audio/mpeg','audio/wav','audio/x-wav','audio/mp4'))))
 then raise exception 'Invalid recording format' using errcode='22023';end if;
 if (refs?'captionEn' or refs?'captionEs') and (fmt='audio' or not exists(select 1 from newsroom_private.multimedia_originals where id=(refs->>'primary')::uuid and mime in ('video/mp4','video/webm') and state='stored')) then raise exception 'Captions require video' using errcode='22023'; end if;
 -- Inherit recording language only from the current linked source with
 -- the exact same immutable primary original. Article language may differ.
 select r.recording_language into recording_lang
 from newsroom_private.story_translation_links l
 join public.stories src on src.id=l.source_id
 join newsroom_private.story_video_releases r on r.story_id=src.id and r.state='active'
 join newsroom_private.story_video_release_files f on f.release_id=r.id and f.role='primary'
 where l.target_id=p_story and l.retired_at is null and l.draft_fingerprint=newsroom_private.translation_source_fingerprint(src.id)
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
 and state='prepared' and source_body=s.body and source_updated_at=s.updated_at and source_revision_id is not distinct from rev.id and base_release_id is not distinct from base_id and base_live_updated_at is not distinct from live_updated and recording_language=recording_lang and show_id is not distinct from sid and show_title is not distinct from stitle and prepared_at>clock_timestamp()-interval '1 day' order by prepared_at desc,id desc limit 1;
 if rid is null then
  if (select count(*) from newsroom_private.story_video_releases where story_id=p_story and state='prepared' and prepared_at>clock_timestamp()-interval '1 day')>=5 then raise exception 'Too many pending preparations' using errcode='22023';end if;
  insert into newsroom_private.story_video_releases(story_id,actor,source_body,source_updated_at,source_revision_id,base_release_id,base_live_updated_at,format,recording_language,show_id,show_title) values(p_story,auth.uid(),s.body,s.updated_at,rev.id,base_id,live_updated,fmt,recording_lang,sid,stitle) returning id into rid;
  for entry in select key,value from pg_catalog.jsonb_each_text(refs) where key<>'version' loop
   select * into source_original from newsroom_private.multimedia_originals where id=entry.value::uuid and state='stored' for share;
   if not found or not ((entry.key='primary' and ((fmt in ('video','short') and source_original.mime in ('video/mp4','video/webm')) or (fmt='audio' and source_original.mime in ('audio/mpeg','audio/wav','audio/x-wav','audio/mp4')))) or (entry.key='cover' and source_original.mime in ('image/jpeg','image/png','image/webp')) or (entry.key in ('captionEn','captionEs') and source_original.mime='text/vtt')) then raise exception 'Invalid media source' using errcode='22023';end if;
   file_name:=case source_original.mime when 'video/mp4' then 'video.mp4' when 'video/webm' then 'video.webm' when 'audio/mpeg' then 'audio.mp3' when 'audio/wav' then 'audio.wav' when 'audio/x-wav' then 'audio.wav' when 'audio/mp4' then 'audio.m4a' when 'image/jpeg' then 'cover.jpg' when 'image/png' then 'cover.png' when 'image/webp' then 'cover.webp' else case entry.key when 'captionEn' then 'en.vtt' else 'es.vtt' end end;
   insert into newsroom_private.story_video_release_files values(rid,entry.key,source_original.id,p_story::text||'/'||rid::text||'/'||file_name,source_original.mime,source_original.bytes);
  end loop;
 end if;
 return jsonb_build_object('releaseId',rid,'storyId',p_story,'files',(select jsonb_agg(jsonb_build_object('role',f.role,'sourcePath',src_media.path,'path',f.path,'mime',f.mime,'bytes',f.bytes,'copied',exists(select 1 from storage.objects o where o.bucket_id='story-video-delivery' and o.name=f.path and o.owner_id=auth.uid()::text and o.metadata->>'size'=f.bytes::text and o.metadata->>'mimetype'=f.mime)) order by f.role) from newsroom_private.story_video_release_files f join newsroom_private.multimedia_originals src_media on src_media.id=f.source_id where f.release_id=rid));
end $$;
revoke all on function newsroom_private.prepare_story_video(uuid,boolean) from public,anon,authenticated,service_role;
grant execute on function newsroom_private.prepare_story_video(uuid,boolean) to authenticated;
commit;
