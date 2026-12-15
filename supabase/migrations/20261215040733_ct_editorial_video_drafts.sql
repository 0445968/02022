-- Editorial drafts reference private originals; no public delivery permission is created.
create table newsroom_private.editorial_videos (
 id uuid primary key default gen_random_uuid(),
 title text not null check(char_length(btrim(title)) between 1 and 180),
 description text not null default '' check(char_length(description)<=8000),
 language text not null check(language in ('en','es')),
 source_id uuid references newsroom_private.multimedia_originals(id) on delete restrict,
 caption_en_id uuid references newsroom_private.multimedia_originals(id) on delete restrict,
 caption_es_id uuid references newsroom_private.multimedia_originals(id) on delete restrict,
 display_position integer check(display_position between 1 and 999),
 state text not null default 'draft' check(state in ('draft','archived')),
 revision integer not null default 0 check(revision>=0),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now()
);
alter table newsroom_private.editorial_videos enable row level security;
revoke all on newsroom_private.editorial_videos from public,anon,authenticated,service_role;
create function newsroom_private.manage_editorial_video(p_action text,p_id uuid,p_revision integer,p_payload jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare v newsroom_private.editorial_videos%rowtype; src uuid; en_id uuid; es_id uuid; pos integer; lng text; ttl text; descr text; st text;
begin
 if not coalesce(newsroom_private.multimedia_access(),false) or not coalesce(newsroom_private.shorts_editor_allowed(),false) then raise exception 'Video access denied' using errcode='42501';end if;
 if p_action='list' then return coalesce((select jsonb_agg(to_jsonb(r) order by r.updated_at desc) from (select * from newsroom_private.editorial_videos order by updated_at desc,id limit 201) r),'[]'::jsonb);end if;
 if p_action not in ('create','save') or p_payload is null or jsonb_typeof(p_payload)<>'object' then raise exception 'Invalid action' using errcode='22023';end if;
 ttl:=btrim(coalesce(p_payload->>'title','')); descr:=coalesce(p_payload->>'description',''); lng:=p_payload->>'language'; st:=p_payload->>'state';
 src:=(p_payload->>'source_id')::uuid; en_id:=(p_payload->>'caption_en_id')::uuid; es_id:=(p_payload->>'caption_es_id')::uuid; pos:=(p_payload->>'display_position')::integer;
 if char_length(ttl) not between 1 and 180 or char_length(descr)>8000 or lng is null or lng not in ('en','es') or st is null or st not in ('draft','archived') or (pos is not null and pos not between 1 and 999) then raise exception 'Invalid video details' using errcode='22023';end if;
 if src is not null and not exists(select 1 from newsroom_private.multimedia_originals m where m.id=src and m.state='stored' and m.mime in ('video/mp4','video/webm')) then raise exception 'Select a stored video' using errcode='22023';end if;
 if exists(select 1 from unnest(array[en_id,es_id]) as a(id) where a.id is not null and not exists(select 1 from newsroom_private.multimedia_originals m where m.id=a.id and m.state='stored' and m.mime='text/vtt')) then raise exception 'Select stored VTT captions' using errcode='22023';end if;
 if en_id is not null and en_id=es_id then raise exception 'Choose separate language tracks' using errcode='22023';end if;
 if p_action='create' then
  perform pg_advisory_xact_lock(202612,1506);
  if (select count(*) from newsroom_private.editorial_videos)>=200 then raise exception 'Draft limit reached' using errcode='P0001';end if;
  insert into newsroom_private.editorial_videos(title,description,language,source_id,caption_en_id,caption_es_id,display_position) values(ttl,descr,lng,src,en_id,es_id,pos) returning * into v;
 else
  update newsroom_private.editorial_videos set title=ttl,description=descr,language=lng,source_id=src,caption_en_id=en_id,caption_es_id=es_id,display_position=pos,state=st,revision=revision+1,updated_at=clock_timestamp() where id=p_id and revision=p_revision returning * into v;
  if not found then raise exception 'Video changed elsewhere' using errcode='40001';end if;
 end if;
 return to_jsonb(v);
end $$;
create function public.staff_manage_editorial_video(p_action text,p_id uuid default null,p_revision integer default null,p_payload jsonb default null) returns jsonb language sql security invoker set search_path=''
return newsroom_private.manage_editorial_video(p_action,p_id,p_revision,p_payload);
revoke all on function newsroom_private.manage_editorial_video(text,uuid,integer,jsonb),public.staff_manage_editorial_video(text,uuid,integer,jsonb) from public,anon,authenticated,service_role;
grant execute on function newsroom_private.manage_editorial_video(text,uuid,integer,jsonb),public.staff_manage_editorial_video(text,uuid,integer,jsonb) to authenticated;
