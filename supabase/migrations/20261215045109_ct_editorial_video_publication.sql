-- Published snapshots and immutable delivery copies, separate from private originals.
create table newsroom_private.editorial_video_publications (
 video_id uuid primary key references newsroom_private.editorial_videos(id) on delete restrict,
 title text not null, description text not null, language text not null check(language in ('en','es')),
 display_position integer, cover_id uuid not null references public.media_assets(id) on delete restrict,
 video_path text not null, en_path text, es_path text,
 rights_note text not null check(char_length(btrim(rights_note)) between 10 and 2000),
 rights_expires_at timestamptz, published_at timestamptz not null default now(),
 published_by uuid not null references auth.users(id), draft_revision integer not null
);
alter table newsroom_private.editorial_video_publications enable row level security;
revoke all on newsroom_private.editorial_video_publications from public,anon,authenticated,service_role;
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types) values('editorial-video-delivery','editorial-video-delivery',false,52428800,array['video/mp4','video/webm','text/vtt']);
create function newsroom_private.video_delivery_insert_allowed(p_path text) returns boolean language sql stable security definer set search_path='' as $$
select coalesce(newsroom_private.shorts_editor_allowed(),false) and coalesce(newsroom_private.multimedia_access(),false)
and p_path ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}/(video[.](mp4|webm)|en[.]vtt|es[.]vtt)$'
and exists(select 1 from newsroom_private.editorial_videos v where v.id::text=split_part(p_path,'/',1) and v.state='draft')
and (select count(*) from storage.objects o where o.bucket_id='editorial-video-delivery' and split_part(o.name,'/',1)=split_part(p_path,'/',1))<15
$$;
revoke all on function newsroom_private.video_delivery_insert_allowed(text) from public,anon,authenticated,service_role;
grant execute on function newsroom_private.video_delivery_insert_allowed(text) to authenticated;
create policy editorial_video_delivery_insert on storage.objects for insert to authenticated with check(bucket_id='editorial-video-delivery' and owner_id=auth.uid()::text and newsroom_private.video_delivery_insert_allowed(name));
create policy editorial_video_delivery_no_update on storage.objects as restrictive for update to authenticated using(bucket_id<>'editorial-video-delivery') with check(bucket_id<>'editorial-video-delivery');
create policy editorial_video_delivery_no_delete on storage.objects as restrictive for delete to authenticated using(bucket_id<>'editorial-video-delivery');
create function newsroom_private.video_public_projection() returns table(video_id uuid,title text,description text,language text,display_position integer,cover_url text,video_path text,en_path text,es_path text,published_at timestamptz)
language sql stable security definer set search_path='' as $$
select p.video_id,p.title,p.description,p.language,p.display_position,c.url,p.video_path,p.en_path,p.es_path,p.published_at
from newsroom_private.editorial_video_publications p join public.media_public_assets c on c.id=p.cover_id
where (p.rights_expires_at is null or p.rights_expires_at>now()) and p.published_at<=now()
$$;
create function newsroom_private.video_delivery_public(p_path text) returns boolean language sql stable security definer set search_path='' as $$
select exists(select 1 from newsroom_private.video_public_projection() p where p_path in(p.video_path,p.en_path,p.es_path))
$$;
create function public.editorial_video_delivery_allowed(p_path text) returns boolean language sql stable security invoker set search_path=''
return newsroom_private.video_delivery_public(p_path);
create function public.read_public_editorial_videos() returns jsonb language sql stable security invoker set search_path=''
return (select coalesce(jsonb_agg(to_jsonb(v) order by v.display_position asc nulls last,v.published_at desc,v.video_id),'[]'::jsonb) from (select * from newsroom_private.video_public_projection() order by display_position asc nulls last,published_at desc,video_id limit 24) v);
revoke all on function newsroom_private.video_public_projection(),newsroom_private.video_delivery_public(text),public.editorial_video_delivery_allowed(text),public.read_public_editorial_videos() from public,anon,authenticated,service_role;
grant execute on function newsroom_private.video_public_projection(),newsroom_private.video_delivery_public(text),public.editorial_video_delivery_allowed(text),public.read_public_editorial_videos() to anon,authenticated;
create policy editorial_video_delivery_public_read on storage.objects for select to anon,authenticated using(bucket_id='editorial-video-delivery' and public.editorial_video_delivery_allowed(name));
create policy editorial_video_delivery_staff_read on storage.objects for select to authenticated using(bucket_id='editorial-video-delivery' and newsroom_private.shorts_editor_allowed());
create function newsroom_private.manage_video_publication(p_action text,p_id uuid,p_revision integer,p_payload jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare v newsroom_private.editorial_videos%rowtype; c public.media_assets%rowtype; m newsroom_private.multimedia_originals%rowtype; part record; cover uuid; base text; vp text; ep text; sp text; note text; expires timestamptz; result newsroom_private.editorial_video_publications%rowtype;
begin
 if not coalesce(newsroom_private.shorts_editor_allowed(),false) or not coalesce(newsroom_private.multimedia_access(),false) then raise exception 'Video access denied' using errcode='42501';end if;
 if p_action='list' then return coalesce((select jsonb_agg(jsonb_build_object('video_id',p.video_id,'draft_revision',p.draft_revision,'cover_id',p.cover_id,'rights_note',p.rights_note,'rights_expires_at',p.rights_expires_at,'published_at',p.published_at)) from newsroom_private.editorial_video_publications p),'[]'::jsonb);end if;
 select * into v from newsroom_private.editorial_videos where id=p_id for update;
 if not found or v.revision is distinct from p_revision then raise exception 'Video changed elsewhere' using errcode='40001';end if;
 if p_action='unpublish' then delete from newsroom_private.editorial_video_publications where video_id=v.id;return jsonb_build_object('ok',true);end if;
 if p_action<>'publish' or v.state<>'draft' or v.source_id is null or jsonb_typeof(p_payload)<>'object' then raise exception 'Complete a saved draft first' using errcode='22023';end if;
 cover:=(p_payload->>'cover_id')::uuid;note:=btrim(coalesce(p_payload->>'rights_note',''));expires:=(p_payload->>'rights_expires_at')::timestamptz;
 if char_length(note) not between 10 and 2000 or (expires is not null and expires<=now()) then raise exception 'Rights decision required' using errcode='22023';end if;
 select * into c from public.media_assets where id=cover;
 if not found or not exists(select 1 from public.media_public_assets a where a.id=cover) or c.mime_type not in ('image/jpeg','image/png','image/webp','image/avif','image/gif') or coalesce(cardinality(c.restrictions),0)>0 or (coalesce(cardinality(c.allowed_uses),0)>0 and not ('website'=any(c.allowed_uses))) then raise exception 'Approved cover required' using errcode='22023';end if;
 base:=v.id::text||'/'||(p_payload->>'nonce')::uuid::text||'/';
 if base is null then raise exception 'Invalid delivery path' using errcode='22023';end if;
 for part in select * from (values(v.source_id,'video'),(v.caption_en_id,'en'),(v.caption_es_id,'es')) as x(source_id,kind) loop
  if part.source_id is null then continue;end if;
  select * into m from newsroom_private.multimedia_originals where id=part.source_id and state='stored';
  if not found or (part.kind='video' and m.mime not in ('video/mp4','video/webm')) or (part.kind<>'video' and m.mime<>'text/vtt') then raise exception 'Invalid original' using errcode='22023';end if;
  if part.kind='video' then vp:=base||'video.'||case when m.mime='video/mp4' then 'mp4' else 'webm' end;elsif part.kind='en' then ep:=base||'en.vtt';else sp:=base||'es.vtt';end if;
  if not exists(select 1 from storage.objects o where o.bucket_id='editorial-video-delivery' and o.name=case part.kind when 'video' then vp when 'en' then ep else sp end and o.owner_id=auth.uid()::text and o.metadata->>'mimetype'=m.mime and o.metadata->>'size'=m.bytes::text) then raise exception 'Delivery copy missing or mismatched' using errcode='22023';end if;
 end loop;
 insert into newsroom_private.editorial_video_publications(video_id,title,description,language,display_position,cover_id,video_path,en_path,es_path,rights_note,rights_expires_at,published_by,draft_revision)
 values(v.id,v.title,v.description,v.language,v.display_position,cover,vp,ep,sp,note,expires,auth.uid(),v.revision)
 on conflict(video_id) do update set title=excluded.title,description=excluded.description,language=excluded.language,display_position=excluded.display_position,cover_id=excluded.cover_id,video_path=excluded.video_path,en_path=excluded.en_path,es_path=excluded.es_path,rights_note=excluded.rights_note,rights_expires_at=excluded.rights_expires_at,published_by=excluded.published_by,draft_revision=excluded.draft_revision,published_at=now() returning * into result;
 return jsonb_build_object('ok',true,'video_id',result.video_id);
end $$;
create function public.staff_manage_video_publication(p_action text,p_id uuid default null,p_revision integer default null,p_payload jsonb default null) returns jsonb language sql security invoker set search_path=''
return newsroom_private.manage_video_publication(p_action,p_id,p_revision,p_payload);
revoke all on function newsroom_private.manage_video_publication(text,uuid,integer,jsonb),public.staff_manage_video_publication(text,uuid,integer,jsonb) from public,anon,authenticated,service_role;
grant execute on function newsroom_private.manage_video_publication(text,uuid,integer,jsonb),public.staff_manage_video_publication(text,uuid,integer,jsonb) to authenticated;
