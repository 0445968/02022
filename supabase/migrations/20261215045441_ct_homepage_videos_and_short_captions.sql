-- Extend the arrangement contract without rewriting existing orders or history.
create or replace function newsroom_private.valid_homepage_arrangement(p jsonb) returns boolean language sql immutable set search_path='' as $$
select case when jsonb_typeof(p)='object' and jsonb_typeof(p->'order')='array' and jsonb_typeof(p->'mostRead')='boolean' then
 case when p ? 'videos' then
 (select count(*)=3 from jsonb_object_keys(p)) and jsonb_typeof(p->'videos')='boolean' and
 (select count(*)=13 and count(distinct value)=13 and bool_and(jsonb_typeof(value)='string' and value <@ ((newsroom_private.homepage_default_arrangement()->'order')||'["videos"]'::jsonb)) from jsonb_array_elements(p->'order'))
 else (select count(*)=2 from jsonb_object_keys(p)) and
 (select count(*)=12 and count(distinct value)=12 and bool_and(jsonb_typeof(value)='string' and value <@ (newsroom_private.homepage_default_arrangement()->'order')) from jsonb_array_elements(p->'order')) end
 else false end $$;

-- Caption copies are separate from the private original and tied to the current video.
create table newsroom_private.short_caption_tracks (
 short_id uuid not null references public.video_shorts(id) on delete cascade,
 language text not null check(language in ('en','es')),
 video_path text not null, path text not null unique,
 primary key(short_id,language)
);
alter table newsroom_private.short_caption_tracks enable row level security;
revoke all on newsroom_private.short_caption_tracks from public,anon,authenticated,service_role;
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types) values('short-caption-delivery','short-caption-delivery',false,1048576,array['text/vtt']);
create function newsroom_private.short_caption_public(p_path text) returns boolean language sql stable security definer set search_path='' as $$
select exists(select 1 from newsroom_private.short_caption_tracks t join public.video_shorts s on s.id=t.short_id and s.video_path=t.video_path where t.path=p_path and s.status='published' and s.published_at<=now())
$$;
create function public.short_caption_public(p_path text) returns boolean language sql stable security invoker set search_path=''
return newsroom_private.short_caption_public(p_path);
create function newsroom_private.short_caption_insert_allowed(p_path text) returns boolean language sql stable security definer set search_path='' as $$
select coalesce(newsroom_private.shorts_editor_allowed(),false) and p_path ~ '^[0-9a-f-]{36}/(en|es)-[0-9a-f-]{36}[.]vtt$' and exists(select 1 from public.video_shorts s where s.id::text=split_part(p_path,'/',1) and s.status='draft' and s.video_path is not null) and (select count(*) from storage.objects o where o.bucket_id='short-caption-delivery' and split_part(o.name,'/',1)=split_part(p_path,'/',1))<20
$$;
revoke all on function newsroom_private.short_caption_public(text),public.short_caption_public(text),newsroom_private.short_caption_insert_allowed(text) from public,anon,authenticated,service_role;
grant execute on function newsroom_private.short_caption_public(text),public.short_caption_public(text) to anon,authenticated;
grant execute on function newsroom_private.short_caption_insert_allowed(text) to authenticated;
create policy short_caption_insert on storage.objects for insert to authenticated with check(bucket_id='short-caption-delivery' and owner_id=auth.uid()::text and newsroom_private.short_caption_insert_allowed(name));
create policy short_caption_read on storage.objects for select to anon,authenticated using(bucket_id='short-caption-delivery' and public.short_caption_public(name));
create policy short_caption_staff_read on storage.objects for select to authenticated using(bucket_id='short-caption-delivery' and newsroom_private.shorts_editor_allowed());
create policy short_caption_no_update on storage.objects as restrictive for update to authenticated using(bucket_id<>'short-caption-delivery') with check(bucket_id<>'short-caption-delivery');
create policy short_caption_no_delete on storage.objects as restrictive for delete to authenticated using(bucket_id<>'short-caption-delivery');
create function newsroom_private.clear_short_captions() returns trigger language plpgsql security definer set search_path='' as $$
begin if new.video_path is distinct from old.video_path then delete from newsroom_private.short_caption_tracks where short_id=new.id;end if;return new;end $$;
revoke all on function newsroom_private.clear_short_captions() from public,anon,authenticated,service_role;
create trigger clear_short_captions after update of video_path on public.video_shorts for each row execute function newsroom_private.clear_short_captions();
create function newsroom_private.manage_short_caption(p_action text,p_short uuid,p_revision integer,p_language text,p_path text) returns jsonb language plpgsql security definer set search_path='' as $$
declare s public.video_shorts%rowtype;
begin
 if not coalesce(newsroom_private.shorts_editor_allowed(),false) then raise exception 'Shorts access denied' using errcode='42501';end if;
 if p_action='list' then return coalesce((select jsonb_object_agg(t.language,t.path) from newsroom_private.short_caption_tracks t where t.short_id=p_short),'{}'::jsonb);end if;
 select * into s from public.video_shorts where id=p_short for update;
 if not found or s.status<>'draft' or s.revision is distinct from p_revision or s.video_path is null or p_language is null or p_language not in ('en','es') then raise exception 'Return to draft and select current video' using errcode='22023';end if;
 if p_action='remove' then delete from newsroom_private.short_caption_tracks where short_id=p_short and language=p_language;
 elsif p_action='attach' then
 if p_path is null or p_path !~ ('^'||p_short::text||'/'||p_language||'-[0-9a-f-]{36}[.]vtt$') or not exists(select 1 from storage.objects o where o.bucket_id='short-caption-delivery' and o.name=p_path and o.owner_id=auth.uid()::text and o.metadata->>'mimetype'='text/vtt' and (o.metadata->>'size')::bigint between 1 and 1048576) then raise exception 'Invalid caption upload' using errcode='22023';end if;
 insert into newsroom_private.short_caption_tracks(short_id,language,video_path,path) values(p_short,p_language,s.video_path,p_path) on conflict(short_id,language) do update set video_path=excluded.video_path,path=excluded.path;
 else raise exception 'Invalid caption action' using errcode='22023';end if;
 return coalesce((select jsonb_object_agg(t.language,t.path) from newsroom_private.short_caption_tracks t where t.short_id=p_short),'{}'::jsonb);
end $$;
create function public.staff_manage_short_caption(p_action text,p_short uuid,p_revision integer default null,p_language text default null,p_path text default null) returns jsonb language sql security invoker set search_path=''
return newsroom_private.manage_short_caption(p_action,p_short,p_revision,p_language,p_path);
create function newsroom_private.read_short_captions(p_ids uuid[]) returns jsonb language sql stable security definer set search_path='' as $$
select coalesce(jsonb_agg(jsonb_build_object('short_id',t.short_id,'language',t.language,'path',t.path)),'[]'::jsonb) from newsroom_private.short_caption_tracks t join public.video_shorts s on s.id=t.short_id and s.video_path=t.video_path where cardinality(p_ids)<=24 and t.short_id=any(p_ids) and s.status='published' and s.published_at<=now()
$$;
create function public.read_public_short_captions(p_ids uuid[]) returns jsonb language sql stable security invoker set search_path=''
return newsroom_private.read_short_captions(p_ids);
revoke all on function newsroom_private.manage_short_caption(text,uuid,integer,text,text),public.staff_manage_short_caption(text,uuid,integer,text,text),newsroom_private.read_short_captions(uuid[]),public.read_public_short_captions(uuid[]) from public,anon,authenticated,service_role;
grant execute on function newsroom_private.manage_short_caption(text,uuid,integer,text,text),public.staff_manage_short_caption(text,uuid,integer,text,text) to authenticated;
grant execute on function newsroom_private.read_short_captions(uuid[]),public.read_public_short_captions(uuid[]) to anon,authenticated;
