-- Release candidate, after ct_podcast_distribution_controls.sql.
-- Explicit DBA activation only after consent and retention review. Default OFF.
begin;
create table newsroom_private.podcast_analytics_settings(
 singleton boolean primary key default true check(singleton),
 enabled boolean not null default false
);
insert into newsroom_private.podcast_analytics_settings(singleton,enabled) values(true,false);
alter table newsroom_private.podcast_analytics_settings enable row level security;
revoke all on newsroom_private.podcast_analytics_settings from public,anon,authenticated,service_role;
-- Random, per-player receipt only; no account, device, IP or cookie identifier.
create table newsroom_private.podcast_playback_receipts(
 receipt uuid primary key,
 episode_id uuid not null references newsroom_private.podcast_episodes(id) on delete cascade,
 seconds integer not null check(seconds between 5 and 21600),
 completed boolean not null default false,
 started_at timestamptz not null default clock_timestamp(),
 updated_at timestamptz not null default clock_timestamp()
);
create index podcast_playback_started_idx on newsroom_private.podcast_playback_receipts(started_at);
create index podcast_playback_episode_idx on newsroom_private.podcast_playback_receipts(episode_id,started_at);
alter table newsroom_private.podcast_playback_receipts enable row level security;
revoke all on newsroom_private.podcast_playback_receipts from public,anon,authenticated,service_role;

create function newsroom_private.record_podcast_playback(p_episode uuid,p_path text,p_receipt uuid,p_seconds integer,p_completed boolean) returns boolean language plpgsql security definer set search_path='' as $$
declare r newsroom_private.podcast_playback_receipts%rowtype; t timestamptz:=clock_timestamp();
begin
 if not exists(select 1 from newsroom_private.podcast_analytics_settings where singleton and enabled)
 or p_episode is null or p_receipt is null or p_seconds is null or p_seconds not between 5 and 21600 or p_completed is null
 or p_path is null or char_length(p_path)>150
 or not exists(select 1 from newsroom_private.podcast_public_projection() p where p.episode_id=p_episode and p.recording_path=p_path)
 then return false;end if;
 select * into r from newsroom_private.podcast_playback_receipts where receipt=p_receipt for update;
 if found then
  if r.episode_id<>p_episode or t-r.started_at>interval '6 hours' or p_seconds<r.seconds
  or p_seconds-r.seconds>extract(epoch from t-r.updated_at)*4+5 then return false;end if;
  if t-r.updated_at<interval '3 seconds' and not (p_completed and not r.completed) then return false;end if;
  update newsroom_private.podcast_playback_receipts set seconds=p_seconds,completed=r.completed or p_completed,updated_at=t where receipt=p_receipt;
  return true;
 end if;
 if p_seconds>30 then return false;end if;
 -- Serialize only new receipt admission; nonblocking on contention.
 if not pg_try_advisory_xact_lock(202612,1510) then return false;end if;
 -- Recheck after admission lock. No duplicate inserts or unbounded storage.
 if exists(select 1 from newsroom_private.podcast_playback_receipts where receipt=p_receipt) then return false;end if;
 delete from newsroom_private.podcast_playback_receipts where started_at<t-interval '30 days';
 if (select count(*) from newsroom_private.podcast_playback_receipts where started_at>=t-interval '1 day')>=3000
 or (select count(*) from newsroom_private.podcast_playback_receipts where episode_id=p_episode and started_at>=t-interval '1 day')>=500 then return false;end if;
 insert into newsroom_private.podcast_playback_receipts(receipt,episode_id,seconds,completed,started_at,updated_at) values(p_receipt,p_episode,p_seconds,p_completed,t,t);
 return true;
end $$;
create function public.record_podcast_playback(p_episode uuid,p_path text,p_receipt uuid,p_seconds integer,p_completed boolean) returns boolean language sql security invoker set search_path=''
return newsroom_private.record_podcast_playback(p_episode,p_path,p_receipt,p_seconds,p_completed);

create function newsroom_private.podcast_playback_report() returns jsonb language plpgsql security definer set search_path='' as $$
begin
 if not coalesce(newsroom_private.podcast_distribution_owner(),false) then return jsonb_build_object('allowed',false);end if;
 return jsonb_build_object('allowed',true,'enabled',exists(select 1 from newsroom_private.podcast_analytics_settings where singleton and enabled),'days',30,'episodes',coalesce((
 select jsonb_agg(to_jsonb(q) order by q.plays desc,q.episode_id)
 from (select e.id as episode_id,e.title,count(*) as plays,sum(r.seconds) as seconds,count(*) filter(where r.completed) as completed
 from newsroom_private.podcast_playback_receipts r join newsroom_private.podcast_episodes e on e.id=r.episode_id
 where r.started_at>=clock_timestamp()-interval '30 days' group by e.id,e.title order by count(*) desc,e.id limit 200) q
 ),'[]'::jsonb));
end $$;
create function public.staff_podcast_playback_report() returns jsonb language sql security invoker set search_path=''
return newsroom_private.podcast_playback_report();
revoke all on function newsroom_private.record_podcast_playback(uuid,text,uuid,integer,boolean),public.record_podcast_playback(uuid,text,uuid,integer,boolean),newsroom_private.podcast_playback_report(),public.staff_podcast_playback_report() from public,anon,authenticated,service_role;
grant execute on function newsroom_private.record_podcast_playback(uuid,text,uuid,integer,boolean),public.record_podcast_playback(uuid,text,uuid,integer,boolean) to anon,authenticated;
grant execute on function newsroom_private.podcast_playback_report(),public.staff_podcast_playback_report() to authenticated;
commit;
