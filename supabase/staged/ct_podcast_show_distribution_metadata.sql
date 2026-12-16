-- Staged after ct_podcast_distribution_controls.sql.
begin;
create table newsroom_private.podcast_show_distribution_metadata(
 show_id uuid primary key references newsroom_private.podcast_shows(id) on delete restrict,
 publisher text not null check(char_length(btrim(publisher)) between 1 and 120),
 category text not null check(category in ('News','Society & Culture','History','Education','Arts','Business','Science','Sports','Technology','Health & Fitness','Comedy','Music','Government')),
 language text not null check(language in ('en','es')),
 explicit boolean not null,
 revision integer not null default 0 check(revision>=0),
 updated_by uuid not null references auth.users(id),
 updated_at timestamptz not null default clock_timestamp()
);
alter table newsroom_private.podcast_show_distribution_metadata enable row level security;
revoke all on newsroom_private.podcast_show_distribution_metadata from public,anon,authenticated,service_role;
create function newsroom_private.manage_podcast_show_distribution(p_action text,p_show uuid,p_revision integer,p_payload jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare m newsroom_private.podcast_show_distribution_metadata%rowtype;
begin
 if p_action='read' and not coalesce(newsroom_private.podcast_distribution_owner(),false) then return jsonb_build_object('allowed',false);end if;
 perform pg_advisory_xact_lock(202611,2302);
 lock table public.staff_memberships,public.staff_member_roles in share mode;
 if not coalesce(newsroom_private.podcast_distribution_owner(),false) then raise exception 'Owner access required' using errcode='42501';end if;
 if not exists(select 1 from newsroom_private.podcast_shows where id=p_show and state='draft') then raise exception 'Show unavailable' using errcode='22023';end if;
 select * into m from newsroom_private.podcast_show_distribution_metadata where show_id=p_show for update;
 if p_action='read' then return jsonb_build_object('allowed',true,'metadata',case when m.show_id is null then null else jsonb_build_object('publisher',m.publisher,'category',m.category,'language',m.language,'explicit',m.explicit,'revision',m.revision) end);end if;
 if p_action is distinct from 'save' or jsonb_typeof(p_payload) is distinct from 'object'
 or jsonb_typeof(p_payload->'publisher') is distinct from 'string' or jsonb_typeof(p_payload->'category') is distinct from 'string'
 or jsonb_typeof(p_payload->'language') is distinct from 'string' or jsonb_typeof(p_payload->'explicit') is distinct from 'boolean'
 or (p_payload->>'publisher')~'[[:cntrl:]]' or p_revision is distinct from coalesce(m.revision,-1) then raise exception 'Invalid metadata or show changed elsewhere' using errcode='40001';end if;
 insert into newsroom_private.podcast_show_distribution_metadata(show_id,publisher,category,language,explicit,updated_by)
 values(p_show,btrim(p_payload->>'publisher'),p_payload->>'category',p_payload->>'language',(p_payload->>'explicit')::boolean,auth.uid())
 on conflict(show_id) do update set publisher=excluded.publisher,category=excluded.category,language=excluded.language,explicit=excluded.explicit,revision=newsroom_private.podcast_show_distribution_metadata.revision+1,updated_by=auth.uid(),updated_at=clock_timestamp()
 returning * into m;
 return jsonb_build_object('allowed',true,'metadata',jsonb_build_object('publisher',m.publisher,'category',m.category,'language',m.language,'explicit',m.explicit,'revision',m.revision));
end $$;
create function public.staff_manage_podcast_show_distribution(p_action text,p_show uuid,p_revision integer default null,p_payload jsonb default null) returns jsonb language sql security invoker set search_path=''
return newsroom_private.manage_podcast_show_distribution(p_action,p_show,p_revision,p_payload);
create function newsroom_private.read_podcast_show_distribution(p_show uuid) returns jsonb language sql stable security definer set search_path='' as $$
select jsonb_build_object('publisher',m.publisher,'category',m.category,'language',m.language,'explicit',m.explicit)
from newsroom_private.podcast_show_distribution_metadata m where m.show_id=p_show
and exists(select 1 from newsroom_private.podcast_public_projection() p where p.show_id=m.show_id and newsroom_private.podcast_distribution_paths() ? p.recording_path)
$$;
create function public.read_podcast_show_distribution(p_show uuid) returns jsonb language sql stable security invoker set search_path=''
return newsroom_private.read_podcast_show_distribution(p_show);
revoke all on function newsroom_private.manage_podcast_show_distribution(text,uuid,integer,jsonb),public.staff_manage_podcast_show_distribution(text,uuid,integer,jsonb),newsroom_private.read_podcast_show_distribution(uuid),public.read_podcast_show_distribution(uuid) from public,anon,authenticated,service_role;
grant execute on function newsroom_private.manage_podcast_show_distribution(text,uuid,integer,jsonb),public.staff_manage_podcast_show_distribution(text,uuid,integer,jsonb) to authenticated;
grant execute on function newsroom_private.read_podcast_show_distribution(uuid),public.read_podcast_show_distribution(uuid) to anon,authenticated;
commit;
