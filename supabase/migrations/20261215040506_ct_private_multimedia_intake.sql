-- Private original files, never a publication surface.
create table newsroom_private.multimedia_originals (
 id uuid primary key default gen_random_uuid(),
 owner_id uuid not null references auth.users(id),
 name text not null check(char_length(btrim(name)) between 1 and 255),
 mime text not null check(mime in ('video/mp4','video/webm','audio/mpeg','audio/wav','audio/x-wav','audio/mp4','application/pdf','text/vtt')),
 bytes bigint not null check(bytes between 1 and 52428800),
 path text not null unique,
 state text not null default 'reserved' check(state in ('reserved','stored')),
 created_at timestamptz not null default now(),
 stored_at timestamptz
);
alter table newsroom_private.multimedia_originals enable row level security;
revoke all on newsroom_private.multimedia_originals from public,anon,authenticated,service_role;
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types) values ('multimedia-originals','multimedia-originals',false,52428800,array['video/mp4','video/webm','audio/mpeg','audio/wav','audio/x-wav','audio/mp4','application/pdf','text/vtt']);
create function newsroom_private.multimedia_access() returns boolean language sql stable security definer set search_path='' as $$
select auth.uid() is not null and coalesce(public.staff_invite_verified_identity((select auth.uid())),false)
 and newsroom_private.has_staff_permission('newsroom.access') and newsroom_private.has_staff_permission('media.view_all')
 and newsroom_private.has_staff_permission('media.upload') and newsroom_private.has_staff_permission('media.edit_all')
$$;
create function newsroom_private.multimedia_path_allowed(p_path text,p_insert boolean) returns boolean language sql stable security definer set search_path='' as $$
select coalesce(newsroom_private.multimedia_access(),false) and exists(select 1 from newsroom_private.multimedia_originals m where m.path=p_path and (not p_insert or (m.owner_id=auth.uid() and m.state='reserved')))
$$;
revoke all on function newsroom_private.multimedia_access(),newsroom_private.multimedia_path_allowed(text,boolean) from public,anon,authenticated,service_role;
grant execute on function newsroom_private.multimedia_path_allowed(text,boolean) to authenticated;
create policy multimedia_original_read on storage.objects for select to authenticated using(bucket_id='multimedia-originals' and newsroom_private.multimedia_path_allowed(name,false));
create policy multimedia_original_insert on storage.objects for insert to authenticated with check(bucket_id='multimedia-originals' and owner_id=auth.uid()::text and newsroom_private.multimedia_path_allowed(name,true));
create policy multimedia_original_immutable_update on storage.objects as restrictive for update to authenticated using(bucket_id<>'multimedia-originals') with check(bucket_id<>'multimedia-originals');
create policy multimedia_original_immutable_delete on storage.objects as restrictive for delete to authenticated using(bucket_id<>'multimedia-originals');
create policy multimedia_original_anon_deny on storage.objects as restrictive for select to anon using(bucket_id<>'multimedia-originals');

create function newsroom_private.multimedia_intake(p_action text,p_id uuid,p_name text,p_mime text,p_bytes bigint) returns jsonb language plpgsql security definer set search_path='' as $$
declare r newsroom_private.multimedia_originals%rowtype; new_id uuid; ext text;
begin
 if not coalesce(newsroom_private.multimedia_access(),false) then raise exception 'Multimedia access denied' using errcode='42501';end if;
 if p_action='list' then return coalesce((select jsonb_agg(to_jsonb(m) order by m.created_at desc) from newsroom_private.multimedia_originals m),'[]'::jsonb);end if;
 if p_action='reserve' then
  perform pg_advisory_xact_lock(202612,1505);
  ext:=case p_mime when 'video/mp4' then 'mp4' when 'video/webm' then 'webm' when 'audio/mpeg' then 'mp3' when 'audio/wav' then 'wav' when 'audio/x-wav' then 'wav' when 'audio/mp4' then 'm4a' when 'application/pdf' then 'pdf' when 'text/vtt' then 'vtt' end;
  if ext is null or p_name is null or char_length(btrim(p_name)) not between 1 and 255 or p_bytes is null or p_bytes not between 1 and (case when p_mime='text/vtt' then 1048576 when p_mime='application/pdf' then 10485760 else 52428800 end) then raise exception 'Invalid file' using errcode='22023';end if;
  if (select count(*) from newsroom_private.multimedia_originals)>=10 then raise exception 'Initial intake limit reached' using errcode='P0001';end if;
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
create function public.staff_multimedia_intake(p_action text,p_id uuid default null,p_name text default null,p_mime text default null,p_bytes bigint default null) returns jsonb language sql security invoker set search_path=''
return newsroom_private.multimedia_intake(p_action,p_id,p_name,p_mime,p_bytes);
revoke all on function newsroom_private.multimedia_intake(text,uuid,text,text,bigint),public.staff_multimedia_intake(text,uuid,text,text,bigint) from public,anon,authenticated,service_role;
grant execute on function newsroom_private.multimedia_intake(text,uuid,text,text,bigint),public.staff_multimedia_intake(text,uuid,text,text,bigint) to authenticated;
