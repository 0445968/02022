-- Episode snapshots are separate from private drafts and originals.
create table newsroom_private.podcast_publications (
 episode_id uuid primary key references newsroom_private.podcast_episodes(id) on delete restrict,
 show_id uuid not null references newsroom_private.podcast_shows(id) on delete restrict,
 show_title text not null, show_description text not null, hosts text not null,
 title text not null, description text not null, guests text not null, transcript text not null,
 language text not null check(language in ('en','es')), season_number integer, episode_number integer, display_position integer,
 artwork_id uuid not null references public.media_assets(id) on delete restrict,
 recording_path text not null, mime text not null, en_path text, es_path text,
 rights_note text not null check(char_length(btrim(rights_note)) between 10 and 2000),
 rights_expires_at timestamptz, published_at timestamptz not null default now(),
 published_by uuid not null references auth.users(id), draft_revision integer not null
);
alter table newsroom_private.podcast_publications enable row level security;
revoke all on newsroom_private.podcast_publications from public,anon,authenticated,service_role;
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types) values('podcast-delivery','podcast-delivery',false,52428800,array['video/mp4','video/webm','audio/mpeg','audio/wav','audio/x-wav','audio/mp4','text/vtt']);
create function newsroom_private.podcast_delivery_insert_allowed(p_path text) returns boolean language sql stable security definer set search_path='' as $$
select coalesce(newsroom_private.shorts_editor_allowed(),false) and coalesce(newsroom_private.multimedia_access(),false)
and p_path ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}/(recording[.](mp4|webm|mp3|wav|m4a)|en[.]vtt|es[.]vtt)$'
and exists(select 1 from newsroom_private.podcast_episodes v where v.id::text=split_part(p_path,'/',1) and v.state='draft')
and (select count(*) from storage.objects o where o.bucket_id='podcast-delivery' and split_part(o.name,'/',1)=split_part(p_path,'/',1))<15
$$;
revoke all on function newsroom_private.podcast_delivery_insert_allowed(text) from public,anon,authenticated,service_role;
grant execute on function newsroom_private.podcast_delivery_insert_allowed(text) to authenticated;
create policy podcast_delivery_insert on storage.objects for insert to authenticated with check(bucket_id='podcast-delivery' and owner_id=auth.uid()::text and newsroom_private.podcast_delivery_insert_allowed(name));
create policy podcast_delivery_no_update on storage.objects as restrictive for update to authenticated using(bucket_id<>'podcast-delivery') with check(bucket_id<>'podcast-delivery');
create policy podcast_delivery_no_delete on storage.objects as restrictive for delete to authenticated using(bucket_id<>'podcast-delivery');

create function newsroom_private.podcast_public_projection() returns table(episode_id uuid,show_id uuid,show_title text,show_description text,hosts text,title text,description text,guests text,transcript text,language text,season_number integer,episode_number integer,display_position integer,artwork_url text,recording_path text,mime text,en_path text,es_path text,published_at timestamptz)
language sql stable security definer set search_path='' as $$
select p.episode_id,p.show_id,p.show_title,p.show_description,p.hosts,p.title,p.description,p.guests,p.transcript,p.language,p.season_number,p.episode_number,p.display_position,a.url,p.recording_path,p.mime,p.en_path,p.es_path,p.published_at
from newsroom_private.podcast_publications p join public.media_public_assets a on a.id=p.artwork_id join public.media_assets m on m.id=a.id
where (p.rights_expires_at is null or p.rights_expires_at>now()) and p.published_at<=now()
and m.mime_type in ('image/jpeg','image/png','image/webp','image/avif','image/gif')
and coalesce(cardinality(m.restrictions),0)=0 and (coalesce(cardinality(m.allowed_uses),0)=0 or 'website'=any(m.allowed_uses))
$$;
create function newsroom_private.podcast_delivery_public(p_path text) returns boolean language sql stable security definer set search_path=''
return exists(select 1 from newsroom_private.podcast_public_projection() p where p_path in(p.recording_path,p.en_path,p.es_path));
create function public.read_public_podcasts() returns jsonb language sql stable security invoker set search_path=''
return (select coalesce(jsonb_agg(to_jsonb(p) order by p.display_position asc nulls last,p.published_at desc,p.episode_id),'[]'::jsonb) from newsroom_private.podcast_public_projection() p);
revoke all on function newsroom_private.podcast_public_projection(),newsroom_private.podcast_delivery_public(text),public.read_public_podcasts() from public,anon,authenticated,service_role;
grant execute on function newsroom_private.podcast_public_projection(),newsroom_private.podcast_delivery_public(text),public.read_public_podcasts() to anon,authenticated;
create policy podcast_delivery_public_read on storage.objects for select to anon,authenticated using(bucket_id='podcast-delivery' and newsroom_private.podcast_delivery_public(name));
create policy podcast_delivery_staff_read on storage.objects for select to authenticated using(bucket_id='podcast-delivery' and newsroom_private.shorts_editor_allowed() and newsroom_private.multimedia_access());
create function newsroom_private.manage_podcast_publication(p_action text,p_id uuid,p_revision integer,p_payload jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare e newsroom_private.podcast_episodes%rowtype; s newsroom_private.podcast_shows%rowtype; m newsroom_private.multimedia_originals%rowtype; part record; artwork uuid; base text; rp text; ep text; sp text; recording_mime text; note text; expires timestamptz; destination text;
begin
 if not coalesce(newsroom_private.shorts_editor_allowed(),false) or not coalesce(newsroom_private.multimedia_access(),false) then raise exception 'Podcast access denied' using errcode='42501';end if;
 if p_action='list' then return coalesce((select jsonb_agg(jsonb_build_object('episode_id',p.episode_id,'draft_revision',p.draft_revision,'rights_note',p.rights_note,'rights_expires_at',p.rights_expires_at,'published_at',p.published_at)) from newsroom_private.podcast_publications p),'[]'::jsonb);end if;
 perform pg_advisory_xact_lock(202612,1507);
 select * into e from newsroom_private.podcast_episodes where id=p_id for update;
 if not found or e.revision is distinct from p_revision then raise exception 'Episode changed elsewhere' using errcode='40001';end if;
 if p_action='unpublish' then delete from newsroom_private.podcast_publications where episode_id=e.id;return jsonb_build_object('ok',true);end if;
 if p_action is distinct from 'publish' or e.state<>'draft' or e.source_id is null or jsonb_typeof(p_payload) is distinct from 'object' then raise exception 'Complete a saved draft first' using errcode='22023';end if;
 select * into s from newsroom_private.podcast_shows where id=e.show_id and state='draft';
 if not found or s.revision is distinct from (p_payload->>'show_revision')::integer then raise exception 'Show changed elsewhere' using errcode='40001';end if;
 artwork:=coalesce(e.artwork_id,s.artwork_id);note:=btrim(coalesce(p_payload->>'rights_note',''));expires:=(p_payload->>'rights_expires_at')::timestamptz;
 if char_length(note) not between 10 and 2000 or (expires is not null and expires<=now()) then raise exception 'Rights decision required' using errcode='22023';end if;
 if not exists(select 1 from public.media_public_assets a join public.media_assets c on c.id=a.id where a.id=artwork and c.mime_type in ('image/jpeg','image/png','image/webp','image/avif','image/gif') and coalesce(cardinality(c.restrictions),0)=0 and (coalesce(cardinality(c.allowed_uses),0)=0 or 'website'=any(c.allowed_uses))) then raise exception 'Approved artwork required' using errcode='22023';end if;
 base:=e.id::text||'/'||(p_payload->>'nonce')::uuid::text||'/';
 if base is null then raise exception 'Invalid delivery path' using errcode='22023';end if;
 for part in select * from (values(e.source_id,'recording'),(e.caption_en_id,'en'),(e.caption_es_id,'es')) as x(source_id,kind) loop
  if part.source_id is null then continue;end if;
  select * into m from newsroom_private.multimedia_originals where id=part.source_id and state='stored';
  if not found or (part.kind='recording' and m.mime not in ('video/mp4','video/webm','audio/mpeg','audio/wav','audio/x-wav','audio/mp4')) or (part.kind<>'recording' and m.mime<>'text/vtt') then raise exception 'Invalid original' using errcode='22023';end if;
  if part.kind='recording' then
   rp:=base||'recording.'||case m.mime when 'video/mp4' then 'mp4' when 'video/webm' then 'webm' when 'audio/mpeg' then 'mp3' when 'audio/mp4' then 'm4a' else 'wav' end; recording_mime:=m.mime;destination:=rp;
  elsif part.kind='en' then ep:=base||'en.vtt';destination:=ep;else sp:=base||'es.vtt';destination:=sp;end if;
  if not exists(select 1 from storage.objects o where o.bucket_id='podcast-delivery' and o.name=destination and o.owner_id=auth.uid()::text and o.metadata->>'mimetype'=m.mime and o.metadata->>'size'=m.bytes::text) then raise exception 'Delivery copy missing or mismatched' using errcode='22023';end if;
 end loop;
 insert into newsroom_private.podcast_publications(episode_id,show_id,show_title,show_description,hosts,title,description,guests,transcript,language,season_number,episode_number,display_position,artwork_id,recording_path,mime,en_path,es_path,rights_note,rights_expires_at,published_by,draft_revision)
 values(e.id,s.id,s.title,s.description,s.hosts,e.title,e.description,e.guests,e.transcript,e.language,e.season_number,e.episode_number,e.display_position,artwork,rp,recording_mime,ep,sp,note,expires,auth.uid(),e.revision)
 on conflict(episode_id) do update set show_id=excluded.show_id,show_title=excluded.show_title,show_description=excluded.show_description,hosts=excluded.hosts,title=excluded.title,description=excluded.description,guests=excluded.guests,transcript=excluded.transcript,language=excluded.language,season_number=excluded.season_number,episode_number=excluded.episode_number,display_position=excluded.display_position,artwork_id=excluded.artwork_id,recording_path=excluded.recording_path,mime=excluded.mime,en_path=excluded.en_path,es_path=excluded.es_path,rights_note=excluded.rights_note,rights_expires_at=excluded.rights_expires_at,published_by=excluded.published_by,draft_revision=excluded.draft_revision,published_at=now();
 return jsonb_build_object('ok',true);
end $$;
create function public.staff_manage_podcast_publication(p_action text,p_id uuid default null,p_revision integer default null,p_payload jsonb default null) returns jsonb language sql security invoker set search_path=''
return newsroom_private.manage_podcast_publication(p_action,p_id,p_revision,p_payload);
revoke all on function newsroom_private.manage_podcast_publication(text,uuid,integer,jsonb),public.staff_manage_podcast_publication(text,uuid,integer,jsonb) from public,anon,authenticated,service_role;
grant execute on function newsroom_private.manage_podcast_publication(text,uuid,integer,jsonb),public.staff_manage_podcast_publication(text,uuid,integer,jsonb) to authenticated;
create function newsroom_private.prevent_published_podcast_archive() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if new.state='archived' then
  if TG_TABLE_NAME='podcast_episodes' and exists(select 1 from newsroom_private.podcast_publications p where p.episode_id=new.id) then raise exception 'Unpublish before archiving' using errcode='22023';end if;
  if TG_TABLE_NAME='podcast_shows' and exists(select 1 from newsroom_private.podcast_publications p where p.show_id=new.id) then raise exception 'Unpublish episodes before archiving show' using errcode='22023';end if;
 end if;return new;
end $$;
revoke all on function newsroom_private.prevent_published_podcast_archive() from public,anon,authenticated,service_role;
create trigger prevent_published_episode_archive before update of state on newsroom_private.podcast_episodes for each row execute function newsroom_private.prevent_published_podcast_archive();
create trigger prevent_published_show_archive before update of state on newsroom_private.podcast_shows for each row execute function newsroom_private.prevent_published_podcast_archive();
