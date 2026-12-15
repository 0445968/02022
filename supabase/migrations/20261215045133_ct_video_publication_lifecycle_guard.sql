create or replace function newsroom_private.video_public_projection() returns table(video_id uuid,title text,description text,language text,display_position integer,cover_url text,video_path text,en_path text,es_path text,published_at timestamptz)
language sql stable security definer set search_path='' as $$
select p.video_id,p.title,p.description,p.language,p.display_position,c.url,p.video_path,p.en_path,p.es_path,p.published_at
from newsroom_private.editorial_video_publications p join public.media_public_assets c on c.id=p.cover_id join public.media_assets m on m.id=c.id
where (p.rights_expires_at is null or p.rights_expires_at>now()) and p.published_at<=now()
and m.mime_type in ('image/jpeg','image/png','image/webp','image/avif','image/gif')
and coalesce(cardinality(m.restrictions),0)=0 and (coalesce(cardinality(m.allowed_uses),0)=0 or 'website'=any(m.allowed_uses))
$$;
create function newsroom_private.prevent_published_video_archive() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if new.state='archived' and exists(select 1 from newsroom_private.editorial_video_publications p where p.video_id=new.id) then raise exception 'Unpublish before archiving' using errcode='22023';end if;
 return new;
end $$;
revoke all on function newsroom_private.prevent_published_video_archive() from public,anon,authenticated,service_role;
create trigger prevent_published_video_archive before update of state on newsroom_private.editorial_videos for each row execute function newsroom_private.prevent_published_video_archive();
