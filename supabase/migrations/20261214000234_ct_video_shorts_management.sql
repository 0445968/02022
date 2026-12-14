
-- Shorts have independent editorial state and private storage; no changes to existing stories.
create table public.video_shorts (
 id uuid primary key default gen_random_uuid(),
 title text not null check (char_length(btrim(title)) between 1 and 180),
 caption text not null default '' check (char_length(caption)<=2000),
 language text not null default 'en' check (language in ('en','es')),
 status text not null default 'draft' check (status in ('draft','published','archived')),
 video_path text, cover_path text, cover_time numeric check (cover_time is null or cover_time between 0 and 86400),
 rights_confirmed boolean not null default false,
 revision integer not null default 0 check (revision>=0),
 created_at timestamptz not null default now(), updated_at timestamptz not null default now(), published_at timestamptz,
 check (status<>'published' or (video_path is not null and cover_path is not null and rights_confirmed and published_at is not null))
);
alter table public.video_shorts enable row level security;
revoke all on public.video_shorts from public,anon,authenticated;
grant select on public.video_shorts to anon,authenticated;
grant insert,update on public.video_shorts to authenticated;
create index video_shorts_public_idx on public.video_shorts(language,published_at desc) where status='published';

create function newsroom_private.shorts_editor_allowed() returns boolean
language sql stable security definer set search_path='' as $$
 select coalesce(public.staff_invite_verified_identity((select auth.uid())),false)
 and newsroom_private.has_staff_permission('newsroom.access')
 and newsroom_private.has_staff_permission('story.view_all')
 and newsroom_private.has_staff_permission('story.create')
 and newsroom_private.has_staff_permission('story.edit_all')
 and newsroom_private.has_staff_permission('story.publish')
 and newsroom_private.has_staff_permission('story.archive_delete')
 and newsroom_private.has_staff_permission('media.view_all')
 and newsroom_private.has_staff_permission('media.upload')
 and newsroom_private.has_staff_permission('media.edit_all')
 and newsroom_private.has_staff_permission('media.approve')
$$;
revoke all on function newsroom_private.shorts_editor_allowed() from public,anon,authenticated,service_role;
grant execute on function newsroom_private.shorts_editor_allowed() to authenticated;

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values ('video-shorts','video-shorts',false,52428800,array['video/mp4','video/webm','image/jpeg','image/png','image/webp']);

create function newsroom_private.validate_video_short() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 if tg_op='INSERT' then
  new.status:='draft'; new.revision:=0;new.created_at:=clock_timestamp();new.published_at:=null;
  if new.video_path is not null or new.cover_path is not null then raise exception 'Create the draft before uploading files' using errcode='22023';end if;
 else
  if new.id<>old.id then raise exception 'Immutable short ID' using errcode='22023';end if;
  if old.status<>'draft' and (new.video_path is distinct from old.video_path or new.cover_path is distinct from old.cover_path or new.cover_time is distinct from old.cover_time) then raise exception 'Return the short to draft before replacing assets' using errcode='22023';end if;
  new.created_at:=old.created_at; new.revision:=old.revision+1;
  if new.status='published' and old.status<>'published' then new.published_at:=clock_timestamp();else new.published_at:=old.published_at;end if;
 end if;
 new.updated_at:=clock_timestamp();
 if new.video_path is not null and (new.video_path !~ ('^'||new.id::text||'/video-[0-9a-f-]{36}\.(mp4|webm)$') or not exists(select 1 from storage.objects o where o.bucket_id='video-shorts' and o.name=new.video_path and o.metadata->>'mimetype' in ('video/mp4','video/webm'))) then raise exception 'Invalid or missing video' using errcode='22023';end if;
 if new.cover_path is not null and (new.cover_path !~ ('^'||new.id::text||'/cover-[0-9a-f-]{36}\.(jpg|png|webp)$') or not exists(select 1 from storage.objects o where o.bucket_id='video-shorts' and o.name=new.cover_path and o.metadata->>'mimetype' in ('image/jpeg','image/png','image/webp') and (o.metadata->>'size')::bigint between 1 and 5242880)) then raise exception 'Invalid or missing cover' using errcode='22023';end if;
 if new.cover_time is not null and (new.video_path is null or new.cover_path is null) then raise exception 'Frame cover requires a video and cover' using errcode='22023';end if;
 return new;
end
$$;
revoke all on function newsroom_private.validate_video_short() from public,anon,authenticated,service_role;
create trigger video_shorts_validate before insert or update on public.video_shorts for each row execute function newsroom_private.validate_video_short();
create policy shorts_public_read on public.video_shorts for select to anon,authenticated using(status='published' and published_at<=now());
create policy shorts_staff_read on public.video_shorts for select to authenticated using((select newsroom_private.shorts_editor_allowed()));
create policy shorts_staff_insert on public.video_shorts for insert to authenticated with check((select newsroom_private.shorts_editor_allowed()) and status='draft');
create policy shorts_staff_update on public.video_shorts for update to authenticated using((select newsroom_private.shorts_editor_allowed())) with check((select newsroom_private.shorts_editor_allowed()));
create policy shorts_storage_staff_read on storage.objects for select to authenticated using(bucket_id='video-shorts' and (select newsroom_private.shorts_editor_allowed()));
create policy shorts_storage_published_read on storage.objects for select to anon,authenticated using(bucket_id='video-shorts' and exists(select 1 from public.video_shorts s where s.status='published' and s.published_at<=now() and (s.video_path=objects.name or s.cover_path=objects.name)));
create policy shorts_storage_draft_insert on storage.objects for insert to authenticated with check(bucket_id='video-shorts' and owner_id=(select auth.uid())::text and (select newsroom_private.shorts_editor_allowed()) and name ~ '^[0-9a-f-]{36}/(video-[0-9a-f-]{36}\.(mp4|webm)|cover-[0-9a-f-]{36}\.(jpg|png|webp))$' and exists(select 1 from public.video_shorts s where s.id::text=split_part(objects.name,'/',1) and s.status='draft'));
