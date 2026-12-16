-- Release candidate only. Apply after podcast publication migration in isolated rehearsal.
begin;
create table newsroom_private.podcast_distribution_events(
 id bigint generated always as identity primary key,
 episode_id uuid not null references newsroom_private.podcast_episodes(id) on delete restrict,
 recording_path text not null,
 approved boolean not null,
 actor uuid not null references auth.users(id) on delete restrict,
 reason text not null check(char_length(btrim(reason)) between 12 and 1000),
 occurred_at timestamptz not null default clock_timestamp()
);
create index podcast_distribution_latest on newsroom_private.podcast_distribution_events(episode_id,recording_path,id desc);
alter table newsroom_private.podcast_distribution_events enable row level security;
revoke all on newsroom_private.podcast_distribution_events from public,anon,authenticated,service_role;
create function newsroom_private.podcast_distribution_owner() returns boolean language sql stable security invoker set search_path='' as $$
 select auth.uid() is not null and coalesce(public.staff_invite_verified_identity(auth.uid()),false)
 and exists(select 1 from public.staff_memberships m join public.staff_member_roles r on r.membership_id=m.id join public.staff_role_presets p on p.id=r.role_preset_id
 where m.auth_user_id=auth.uid() and m.status='active' and m.member_type='employee' and m.expires_at is null and r.expires_at is null and p.role_key='owner')
 and coalesce(newsroom_private.multimedia_access(),false) and coalesce(newsroom_private.shorts_editor_allowed(),false)
$$;
create function newsroom_private.podcast_distribution_paths() returns jsonb language sql stable security definer set search_path='' as $$
 select coalesce(jsonb_agg(p.recording_path),'[]'::jsonb)
 from newsroom_private.podcast_public_projection() p
 join lateral (select e.approved from newsroom_private.podcast_distribution_events e where e.episode_id=p.episode_id and e.recording_path=p.recording_path order by e.id desc limit 1) a on a.approved
 where p.mime like 'audio/%'
$$;
create function public.read_podcast_distribution_paths() returns jsonb language sql stable security invoker set search_path=''
return newsroom_private.podcast_distribution_paths();
create function newsroom_private.manage_podcast_distribution(p_action text,p_episode uuid,p_path text,p_reason text) returns jsonb language plpgsql security definer set search_path='' as $$
declare p newsroom_private.podcast_publications%rowtype; a boolean; last_event newsroom_private.podcast_distribution_events%rowtype;
begin
 if p_action='read' and not coalesce(newsroom_private.podcast_distribution_owner(),false) then return jsonb_build_object('allowed',false);end if;
 perform pg_advisory_xact_lock(202611,2302);
 lock table public.staff_memberships,public.staff_member_roles in share mode;
 if not coalesce(newsroom_private.podcast_distribution_owner(),false) then raise exception 'Owner access required' using errcode='42501';end if;
 perform pg_advisory_xact_lock(202612,1507);
 select * into p from newsroom_private.podcast_publications where episode_id=p_episode;
 if not found then return jsonb_build_object('allowed',true,'available',false,'approved',false);end if;
 select * into last_event from newsroom_private.podcast_distribution_events e where e.episode_id=p_episode and e.recording_path=p.recording_path order by e.id desc limit 1;
 a:=coalesce(last_event.approved,false);
 if p_action='read' then return jsonb_build_object('allowed',true,'available',p.mime like 'audio/%','approved',a,'path',p.recording_path,'reason',last_event.reason,'updated_at',last_event.occurred_at);end if;
 if p_action is null or p_action not in ('approve','revoke') or p_path is distinct from p.recording_path or p_reason is null or char_length(btrim(p_reason)) not between 12 and 1000 or p_reason~'[[:cntrl:]]' then raise exception 'Snapshot changed or invalid decision' using errcode='22023';end if;
 if p_action='approve' and (p.mime not like 'audio/%' or not exists(select 1 from newsroom_private.podcast_public_projection() q where q.episode_id=p_episode and q.recording_path=p_path)) then raise exception 'Only currently public audio can be distributed' using errcode='22023';end if;
 insert into newsroom_private.podcast_distribution_events(episode_id,recording_path,approved,actor,reason) values(p_episode,p_path,p_action='approve',auth.uid(),btrim(p_reason));
 return jsonb_build_object('ok',true);
end $$;
create function public.staff_manage_podcast_distribution(p_action text,p_episode uuid,p_path text default null,p_reason text default null) returns jsonb language sql security invoker set search_path=''
return newsroom_private.manage_podcast_distribution(p_action,p_episode,p_path,p_reason);
revoke all on function newsroom_private.podcast_distribution_owner(),newsroom_private.podcast_distribution_paths(),public.read_podcast_distribution_paths(),newsroom_private.manage_podcast_distribution(text,uuid,text,text),public.staff_manage_podcast_distribution(text,uuid,text,text) from public,anon,authenticated,service_role;
grant execute on function newsroom_private.podcast_distribution_paths(),public.read_podcast_distribution_paths() to anon,authenticated;
grant execute on function newsroom_private.manage_podcast_distribution(text,uuid,text,text),public.staff_manage_podcast_distribution(text,uuid,text,text) to authenticated;
commit;
