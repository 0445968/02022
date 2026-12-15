-- Preserve source provenance without exposing source asset IDs in the public shorts table.
create table newsroom_private.short_media_sources (
 short_id uuid primary key references public.video_shorts(id) on delete cascade,
 media_asset_id uuid not null references public.media_assets(id) on delete restrict,
 video_path text not null,
 linked_at timestamptz not null default now()
);
alter table newsroom_private.short_media_sources enable row level security;
revoke all on newsroom_private.short_media_sources from public,anon,authenticated,service_role;
create index short_media_sources_asset_idx on newsroom_private.short_media_sources(media_asset_id);
create function newsroom_private.clear_short_media_source() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if new.video_path is distinct from old.video_path then
  delete from newsroom_private.short_media_sources where short_id=new.id;
 end if;
 return new;
end $$;
revoke all on function newsroom_private.clear_short_media_source() from public,anon,authenticated,service_role;
create trigger clear_short_media_source after update of video_path on public.video_shorts for each row execute function newsroom_private.clear_short_media_source();

create function newsroom_private.attach_short_library_copy(p_short uuid,p_revision integer,p_source uuid,p_path text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare m public.media_assets%rowtype; s public.video_shorts%rowtype;
begin
 if not coalesce(newsroom_private.shorts_editor_allowed(),false) then raise exception 'Shorts access denied' using errcode='42501'; end if;
 select * into m from public.media_assets where id=p_source for share;
 if not found or m.status<>'approved' or m.asset_type<>'video' or m.rights_status in ('unknown','restricted') or coalesce(cardinality(m.restrictions),0)>0 or (m.embargo_until is not null and m.embargo_until>now()) or (m.license_expires_at is not null and m.license_expires_at<=now()) or m.mime_type not in ('video/mp4','video/webm') or m.file_size is null or m.file_size not between 1 and 52428800 then
  raise exception 'Source video is not eligible for publication' using errcode='22023';
 end if;
 if coalesce(cardinality(m.allowed_uses),0)>0 and not ('website'=any(m.allowed_uses)) then raise exception 'Source video is not licensed for website use' using errcode='22023';end if;
 if not exists(select 1 from storage.objects o where o.bucket_id='media' and o.name=m.storage_path and o.metadata->>'mimetype'=m.mime_type and o.metadata->>'size'=m.file_size::text)
 or not exists(select 1 from storage.objects o where o.bucket_id='video-shorts' and o.name=p_path and o.owner_id=(select auth.uid())::text and o.metadata->>'mimetype'=m.mime_type and o.metadata->>'size'=m.file_size::text) then raise exception 'Source or destination file could not be verified' using errcode='22023';end if;
 update public.video_shorts set video_path=p_path,cover_path=null,cover_time=null,rights_confirmed=false where id=p_short and revision=p_revision and status='draft' returning * into s;
 if not found then raise exception 'Short changed elsewhere or is not a draft' using errcode='40001';end if;
 insert into newsroom_private.short_media_sources(short_id,media_asset_id,video_path) values(s.id,m.id,s.video_path)
 on conflict(short_id) do update set media_asset_id=excluded.media_asset_id,video_path=excluded.video_path,linked_at=now();
 return to_jsonb(s);
end $$;
create function public.staff_attach_short_library_copy(p_short uuid,p_revision integer,p_source uuid,p_path text) returns jsonb language sql security invoker set search_path=''
return newsroom_private.attach_short_library_copy(p_short,p_revision,p_source,p_path);
revoke all on function newsroom_private.attach_short_library_copy(uuid,integer,uuid,text),public.staff_attach_short_library_copy(uuid,integer,uuid,text) from public,anon,authenticated,service_role;
grant execute on function newsroom_private.attach_short_library_copy(uuid,integer,uuid,text),public.staff_attach_short_library_copy(uuid,integer,uuid,text) to authenticated;

create function newsroom_private.media_usage_summary(p_id uuid) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare m public.media_assets%rowtype; story_count bigint; revision_count bigint; version_count bigint; author_count bigint; registered_count bigint; short_count bigint;
begin
 if not coalesce(public.staff_invite_verified_identity((select auth.uid())),false) or not newsroom_private.has_staff_permission('newsroom.access') or not newsroom_private.has_staff_permission('media.view_all') or not newsroom_private.has_staff_permission('story.view_all') then raise exception 'Usage review unavailable' using errcode='42501';end if;
 select * into m from public.media_assets where id=p_id;
 if not found then raise exception 'Asset unavailable' using errcode='22023';end if;
 select count(*) into story_count from public.stories s where s.featured_image_id=p_id or strpos(s.body::text,p_id::text)>0 or (coalesce(m.url,'')<>'' and strpos(s.body::text,m.url)>0);
 select count(*) into revision_count from public.story_revisions s where s.featured_image_id=p_id or strpos(s.body::text,p_id::text)>0 or (coalesce(m.url,'')<>'' and strpos(s.body::text,m.url)>0);
 select count(*) into version_count from public.story_versions s where strpos(to_jsonb(s)::text,p_id::text)>0 or (coalesce(m.url,'')<>'' and strpos(s.body::text,m.url)>0);
 select count(*) into author_count from public.editorial_profiles e where e.headshot_media_id=p_id;
 select count(*) into registered_count from public.media_usage u where u.media_asset_id=p_id;
 select count(*) into short_count from newsroom_private.short_media_sources u join public.video_shorts s on s.id=u.short_id and s.video_path=u.video_path where u.media_asset_id=p_id;
 return jsonb_build_object('id',p_id,'stories',story_count,'revisions',revision_count,'versions',version_count,'bylines',author_count,'registered',registered_count,'shorts',short_count,'deletionAllowed',false);
end $$;
create function public.staff_media_usage_summary(p_id uuid) returns jsonb language sql stable security invoker set search_path=''
return newsroom_private.media_usage_summary(p_id);
revoke all on function newsroom_private.media_usage_summary(uuid),public.staff_media_usage_summary(uuid) from public,anon,authenticated,service_role;
grant execute on function newsroom_private.media_usage_summary(uuid),public.staff_media_usage_summary(uuid) to authenticated;
