-- Batch 03 candidate, after private multimedia intake and unified_editorial_spec.
-- Never make the originals bucket public. Existing files and paths remain intact.
begin;
create function newsroom_private.multimedia_owner() returns boolean language sql stable security invoker set search_path='' as $$
select coalesce(newsroom_private.multimedia_access(),false)
 and exists(select 1 from public.staff_memberships m join public.staff_member_roles r on r.membership_id=m.id join public.staff_role_presets p on p.id=r.role_preset_id
 where m.auth_user_id=auth.uid() and m.status='active' and m.member_type='employee' and m.expires_at is null and r.expires_at is null and p.role_key='owner')
$$;
revoke all on function newsroom_private.multimedia_owner() from public,anon,authenticated,service_role;
alter table newsroom_private.multimedia_originals drop constraint multimedia_originals_mime_check;
alter table newsroom_private.multimedia_originals add constraint multimedia_originals_mime_check check(mime in ('video/mp4','video/webm','audio/mpeg','audio/wav','audio/x-wav','audio/mp4','application/pdf','text/vtt','image/jpeg','image/png','image/webp'));
update storage.buckets set allowed_mime_types=array['video/mp4','video/webm','audio/mpeg','audio/wav','audio/x-wav','audio/mp4','application/pdf','text/vtt','image/jpeg','image/png','image/webp'] where id='multimedia-originals' and not public;
create index multimedia_originals_recent_idx on newsroom_private.multimedia_originals(created_at desc,id desc);
create index multimedia_originals_owner_idx on newsroom_private.multimedia_originals(owner_id);
create or replace function newsroom_private.multimedia_intake(p_action text,p_id uuid,p_name text,p_mime text,p_bytes bigint) returns jsonb language plpgsql security definer set search_path='' as $$
declare r newsroom_private.multimedia_originals%rowtype; new_id uuid; ext text;
begin
 if not coalesce(newsroom_private.multimedia_access(),false) then raise exception 'Multimedia access denied' using errcode='42501';end if;
 if p_action='list' then return coalesce((select jsonb_agg(to_jsonb(m) order by m.created_at desc) from newsroom_private.multimedia_originals m),'[]'::jsonb);end if;
 if p_action='reserve' then
  perform pg_advisory_xact_lock(202612,1505);
  ext:=case p_mime when 'video/mp4' then 'mp4' when 'video/webm' then 'webm' when 'audio/mpeg' then 'mp3' when 'audio/wav' then 'wav' when 'audio/x-wav' then 'wav' when 'audio/mp4' then 'm4a' when 'application/pdf' then 'pdf' when 'text/vtt' then 'vtt' when 'image/jpeg' then 'jpg' when 'image/png' then 'png' when 'image/webp' then 'webp' end;
  if ext is null or p_name is null or char_length(btrim(p_name)) not between 1 and 255 or p_bytes is null or p_bytes not between 1 and (case when p_mime='text/vtt' then 1048576 when p_mime='application/pdf' or p_mime like 'image/%' then 10485760 else 52428800 end) then raise exception 'Invalid file' using errcode='22023';end if;
  if not newsroom_private.multimedia_owner() and (select count(*) from newsroom_private.multimedia_originals where owner_id=auth.uid())>=10 then raise exception 'Private media account limit reached' using errcode='P0001';end if;
  new_id:=gen_random_uuid();
  insert into newsroom_private.multimedia_originals(id,owner_id,name,mime,bytes,path) values(new_id,auth.uid(),btrim(p_name),p_mime,p_bytes,'originals/'||auth.uid()::text||'/'||new_id::text||'.'||ext) returning * into r;
  return to_jsonb(r);
 end if;
 select * into r from newsroom_private.multimedia_originals where id=p_id and owner_id=auth.uid() for update;
 if not found then raise exception 'Upload unavailable' using errcode='42501';end if;
 if p_action='finish' then
  if not exists(select 1 from storage.objects o where o.bucket_id='multimedia-originals' and o.name=r.path and o.owner_id=r.owner_id::text and o.metadata->>'mimetype'=r.mime and o.metadata->>'size'=r.bytes::text) then raise exception 'File missing or metadata mismatch' using errcode='22023';end if;
  update newsroom_private.multimedia_originals set state='stored',stored_at=coalesce(stored_at,now()) where id=r.id returning * into r;
  return to_jsonb(r);
 end if;
 raise exception 'Invalid action' using errcode='22023';
end $$;

-- Paginated listing and exact ID resolution; no arbitrary inventory ceiling.
create function newsroom_private.multimedia_page(p_group text,p_query text,p_offset integer,p_id uuid) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare result jsonb; slots bigint; owner_flag boolean;
begin
 if not coalesce(newsroom_private.multimedia_access(),false) then raise exception 'Multimedia access denied' using errcode='42501'; end if;
 if p_group is null or p_group not in ('all','images','videos','audio','files','captions') or p_query is null or char_length(p_query)>120 or p_offset is null or p_offset<0 then raise exception 'Invalid inventory query' using errcode='22023';end if;
 owner_flag:=newsroom_private.multimedia_owner();
 select count(*) into slots from newsroom_private.multimedia_originals where owner_id=auth.uid();
 select coalesce(jsonb_agg(to_jsonb(q) order by q.created_at desc,q.id desc),'[]'::jsonb) into result from (
 select m.* from newsroom_private.multimedia_originals m
 where (p_id is null or m.id=p_id)
 and (p_group='all' or (p_group='images' and m.mime like 'image/%') or (p_group='videos' and m.mime like 'video/%') or (p_group='audio' and m.mime like 'audio/%') or (p_group='files' and m.mime in ('application/pdf','text/vtt')) or (p_group='captions' and m.mime='text/vtt'))
 and (p_query='' or strpos(lower(m.name),lower(p_query))>0)
 order by m.created_at desc,m.id desc limit 31 offset p_offset
 ) q;
 return jsonb_build_object('items',result,'usedSlots',slots,'maxSlots',case when owner_flag then null else 10 end);
end $$;
create function public.staff_multimedia_page(p_group text default 'all',p_query text default '',p_offset integer default 0,p_id uuid default null) returns jsonb language sql stable security invoker set search_path=''
return newsroom_private.multimedia_page(p_group,p_query,p_offset,p_id);
revoke all on function newsroom_private.multimedia_page(text,text,integer,uuid),public.staff_multimedia_page(text,text,integer,uuid) from public,anon,authenticated,service_role;
grant execute on function newsroom_private.multimedia_page(text,text,integer,uuid),public.staff_multimedia_page(text,text,integer,uuid) to authenticated;
-- Draft-only typed media references. Never publish source registry IDs to readers.
create function newsroom_private.valid_editorial_media(p_body jsonb) returns boolean language sql immutable security invoker set search_path='' as $$
select case when not coalesce((p_body->'attrs')?'editorialMedia',false) then true
 when jsonb_typeof(p_body->'attrs'->'editorialMedia') is distinct from 'object' then false
 else coalesce(p_body->>'type'='doc' and p_body->'attrs'->'editorial'->>'format' in ('video','short','audio')
 and (select count(*) between 2 and 5 from pg_catalog.jsonb_object_keys(p_body->'attrs'->'editorialMedia'))
 and p_body->'attrs'->'editorialMedia'->'version'='1'::jsonb
 and not exists(select 1 from pg_catalog.jsonb_each(p_body->'attrs'->'editorialMedia') j where j.key<>'version' and (j.key not in ('primary','cover','captionEn','captionEs') or jsonb_typeof(j.value)<>'string' or (j.value#>>'{}')!~'^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'))
 and (select count(*)=count(distinct j.value) from pg_catalog.jsonb_each(p_body->'attrs'->'editorialMedia') j where j.key<>'version'),false)
end $$;
revoke all on function newsroom_private.valid_editorial_media(jsonb) from public,anon,authenticated,service_role;
grant execute on function newsroom_private.valid_editorial_media(jsonb) to authenticated,service_role;
alter table public.stories add constraint unified_editorial_media_check check(newsroom_private.valid_editorial_media(body)) not valid;
alter table public.story_revisions add constraint unified_editorial_media_check check(newsroom_private.valid_editorial_media(body)) not valid;
alter table public.story_versions add constraint unified_editorial_media_check check(newsroom_private.valid_editorial_media(body)) not valid;
alter table public.stories add constraint unified_private_media_draft_only check(status::text not in ('published','scheduled') or not coalesce((body->'attrs')?'editorialMedia',false)) not valid;
create function newsroom_private.guard_editorial_media_refs() returns trigger language plpgsql security definer set search_path='' as $$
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
   ((entry.key='primary' and (m.mime like 'video/%' or (fmt='audio' and m.mime like 'audio/%'))) or (entry.key='cover' and m.mime like 'image/%') or (entry.key in ('captionEn','captionEs') and m.mime='text/vtt'))) then raise exception 'Media is not stored or compatible' using errcode='22023';end if;
 end loop;
 return new;
end $$;
revoke all on function newsroom_private.guard_editorial_media_refs() from public,anon,authenticated,service_role;
create trigger unified_story_media_refs before insert or update of body on public.stories for each row execute function newsroom_private.guard_editorial_media_refs();
create trigger unified_revision_media_refs before insert or update of body on public.story_revisions for each row execute function newsroom_private.guard_editorial_media_refs();
commit;
