-- Private podcast editorial records; publication will use a separate snapshot.
create table newsroom_private.podcast_shows (
 id uuid primary key default gen_random_uuid(),
 title text not null check(char_length(btrim(title)) between 1 and 180),
 description text not null default '' check(char_length(description)<=8000),
 hosts text not null default '' check(char_length(hosts)<=500),
 language text not null check(language in ('en','es')),
 artwork_id uuid references public.media_assets(id) on delete restrict,
 state text not null default 'draft' check(state in ('draft','archived')),
 revision integer not null default 0 check(revision>=0),
 created_at timestamptz not null default now(),updated_at timestamptz not null default now()
);
create table newsroom_private.podcast_episodes (
 id uuid primary key default gen_random_uuid(),
 show_id uuid not null references newsroom_private.podcast_shows(id) on delete restrict,
 title text not null check(char_length(btrim(title)) between 1 and 180),
 description text not null default '' check(char_length(description)<=8000),
 guests text not null default '' check(char_length(guests)<=500),
 language text not null check(language in ('en','es')),
 artwork_id uuid references public.media_assets(id) on delete restrict,
 source_id uuid references newsroom_private.multimedia_originals(id) on delete restrict,
 caption_en_id uuid references newsroom_private.multimedia_originals(id) on delete restrict,
 caption_es_id uuid references newsroom_private.multimedia_originals(id) on delete restrict,
 transcript text not null default '' check(char_length(transcript)<=40000),
 season_number integer check(season_number between 1 and 999),
 episode_number integer check(episode_number between 1 and 9999),
 planned_at timestamptz,
 display_position integer check(display_position between 1 and 999),
 state text not null default 'draft' check(state in ('draft','archived')),
 revision integer not null default 0 check(revision>=0),
 created_at timestamptz not null default now(),updated_at timestamptz not null default now(),
 check(caption_en_id is null or caption_es_id is null or caption_en_id<>caption_es_id)
);
create index podcast_episode_show_idx on newsroom_private.podcast_episodes(show_id);
alter table newsroom_private.podcast_shows enable row level security;
alter table newsroom_private.podcast_episodes enable row level security;
revoke all on newsroom_private.podcast_shows,newsroom_private.podcast_episodes from public,anon,authenticated,service_role;
create function newsroom_private.manage_podcast_draft(p_action text,p_kind text,p_id uuid,p_revision integer,p_payload jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare s newsroom_private.podcast_shows%rowtype; e newsroom_private.podcast_episodes%rowtype;
 ttl text; descr text; lng text; st text; people text; artwork uuid; parent uuid; src uuid; en_id uuid; es_id uuid; tr text; sn integer; ep integer; pos integer; planned timestamptz;
begin
 if not coalesce(newsroom_private.multimedia_access(),false) or not coalesce(newsroom_private.shorts_editor_allowed(),false) then raise exception 'Podcast access denied' using errcode='42501';end if;
 if p_action='list' then return jsonb_build_object('shows',coalesce((select jsonb_agg(to_jsonb(r) order by r.updated_at desc) from newsroom_private.podcast_shows r),'[]'::jsonb),'episodes',coalesce((select jsonb_agg(to_jsonb(r) order by r.updated_at desc) from newsroom_private.podcast_episodes r),'[]'::jsonb));end if;
 if p_action is null or p_action not in ('create','save') or p_kind is null or p_kind not in ('show','episode') or p_payload is null or jsonb_typeof(p_payload)<>'object' then raise exception 'Invalid command' using errcode='22023';end if;
 perform pg_advisory_xact_lock(202612,1507);
 ttl:=btrim(coalesce(p_payload->>'title',''));descr:=coalesce(p_payload->>'description','');lng:=p_payload->>'language';st:=p_payload->>'state';artwork:=(p_payload->>'artwork_id')::uuid;
 people:=coalesce(p_payload->>(case when p_kind='show' then 'hosts' else 'guests' end),'');
 if char_length(ttl) not between 1 and 180 or char_length(descr)>8000 or char_length(people)>500 or lng is null or lng not in ('en','es') or st is null or st not in ('draft','archived') or (p_action='create' and st<>'draft') then raise exception 'Invalid podcast details' using errcode='22023';end if;
 if artwork is not null and not exists(select 1 from public.media_public_assets a join public.media_assets m on m.id=a.id where a.id=artwork and m.mime_type in ('image/jpeg','image/png','image/webp','image/avif','image/gif') and coalesce(cardinality(m.restrictions),0)=0 and (coalesce(cardinality(m.allowed_uses),0)=0 or 'website'=any(m.allowed_uses))) then raise exception 'Choose eligible Library artwork' using errcode='22023';end if;
 if p_kind='show' then
  if p_action='create' then
   if (select count(*) from newsroom_private.podcast_shows)>=50 then raise exception 'Show limit reached' using errcode='P0001';end if;
   insert into newsroom_private.podcast_shows(title,description,hosts,language,artwork_id) values(ttl,descr,people,lng,artwork) returning * into s;
  else
   if st='archived' and exists(select 1 from newsroom_private.podcast_episodes x where x.show_id=p_id and x.state='draft') then raise exception 'Archive active episodes first' using errcode='22023';end if;
   update newsroom_private.podcast_shows set title=ttl,description=descr,hosts=people,language=lng,artwork_id=artwork,state=st,revision=revision+1,updated_at=clock_timestamp() where id=p_id and revision=p_revision returning * into s;
   if not found then raise exception 'Show changed elsewhere' using errcode='40001';end if;
  end if;
  return to_jsonb(s);
 end if;
 parent:=(p_payload->>'show_id')::uuid;src:=(p_payload->>'source_id')::uuid;en_id:=(p_payload->>'caption_en_id')::uuid;es_id:=(p_payload->>'caption_es_id')::uuid;
 tr:=coalesce(p_payload->>'transcript','');sn:=(p_payload->>'season_number')::integer;ep:=(p_payload->>'episode_number')::integer;pos:=(p_payload->>'display_position')::integer;planned:=(p_payload->>'planned_at')::timestamptz;
 if parent is null or not exists(select 1 from newsroom_private.podcast_shows x where x.id=parent and (x.state='draft' or st='archived')) then raise exception 'Select an active show' using errcode='22023';end if;
 if char_length(tr)>40000 or (sn is not null and sn not between 1 and 999) or (ep is not null and ep not between 1 and 9999) or (pos is not null and pos not between 1 and 999) then raise exception 'Invalid episode details' using errcode='22023';end if;
 if src is not null and not exists(select 1 from newsroom_private.multimedia_originals m where m.id=src and m.state='stored' and m.mime in ('video/mp4','video/webm','audio/mpeg','audio/wav','audio/x-wav','audio/mp4')) then raise exception 'Select a stored audio or video' using errcode='22023';end if;
 if (en_id is not null and en_id=es_id) or exists(select 1 from unnest(array[en_id,es_id]) as a(id) where a.id is not null and not exists(select 1 from newsroom_private.multimedia_originals m where m.id=a.id and m.state='stored' and m.mime='text/vtt')) then raise exception 'Choose distinct stored caption files' using errcode='22023';end if;
 if (en_id is not null or es_id is not null) and not exists(select 1 from newsroom_private.multimedia_originals m where m.id=src and m.mime in ('video/mp4','video/webm')) then raise exception 'Captions require a video source' using errcode='22023';end if;
 if p_action='create' then
  if (select count(*) from newsroom_private.podcast_episodes)>=200 then raise exception 'Episode limit reached' using errcode='P0001';end if;
  insert into newsroom_private.podcast_episodes(show_id,title,description,guests,language,artwork_id,source_id,caption_en_id,caption_es_id,transcript,season_number,episode_number,planned_at,display_position) values(parent,ttl,descr,people,lng,artwork,src,en_id,es_id,tr,sn,ep,planned,pos) returning * into e;
 else
  update newsroom_private.podcast_episodes set show_id=parent,title=ttl,description=descr,guests=people,language=lng,artwork_id=artwork,source_id=src,caption_en_id=en_id,caption_es_id=es_id,transcript=tr,season_number=sn,episode_number=ep,planned_at=planned,display_position=pos,state=st,revision=revision+1,updated_at=clock_timestamp() where id=p_id and revision=p_revision returning * into e;
  if not found then raise exception 'Episode changed elsewhere' using errcode='40001';end if;
 end if;
 return to_jsonb(e);
end $$;
create function public.staff_manage_podcast_draft(p_action text,p_kind text default null,p_id uuid default null,p_revision integer default null,p_payload jsonb default null) returns jsonb language sql security invoker set search_path=''
return newsroom_private.manage_podcast_draft(p_action,p_kind,p_id,p_revision,p_payload);
revoke all on function newsroom_private.manage_podcast_draft(text,text,uuid,integer,jsonb),public.staff_manage_podcast_draft(text,text,uuid,integer,jsonb) from public,anon,authenticated,service_role;
grant execute on function newsroom_private.manage_podcast_draft(text,text,uuid,integer,jsonb),public.staff_manage_podcast_draft(text,text,uuid,integer,jsonb) to authenticated;
