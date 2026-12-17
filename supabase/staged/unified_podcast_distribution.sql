-- Candidate after unified_story_video_release and ct_podcast_show_distribution_metadata.
-- Website publication is not distribution consent. Approval is release-specific.
begin;
create table newsroom_private.unified_podcast_distribution(
 id bigint generated always as identity primary key,
 release_id uuid not null references newsroom_private.story_video_releases(id) on delete restrict,
 actor uuid not null references auth.users(id),
 approved boolean not null,
 reason text not null check(char_length(btrim(reason)) between 12 and 1000),
 occurred_at timestamptz not null default clock_timestamp()
);
create index unified_podcast_distribution_latest on newsroom_private.unified_podcast_distribution(release_id,id desc);
alter table newsroom_private.unified_podcast_distribution enable row level security;
revoke all on newsroom_private.unified_podcast_distribution from public,anon,authenticated,service_role;
create function newsroom_private.unified_podcast_directory(p_show uuid default null,p_story uuid default null)
returns jsonb language sql stable security definer set search_path='' as $$
select coalesce(jsonb_agg(to_jsonb(q) order by q.published_at desc,q.story_id),'[]'::jsonb) from (
 select s.id story_id,r.id release_id,r.show_id,r.show_title,s.slug,s.headline title,coalesce(s.summary,'') description,
 s.language::text language,s.published_at, f.path recording_path,f.mime,f.bytes,c.path cover_path,
 (r.source_body->'attrs'->'editorialRelationships'->'series'->>'season')::integer season_number,
 (r.source_body->'attrs'->'editorialRelationships'->'series'->>'episode')::integer episode_number,
 coalesce((select a.approved from newsroom_private.unified_podcast_distribution a where a.release_id=r.id order by a.id desc limit 1),false) and f.mime like 'audio/%' as distributed
 from newsroom_private.story_video_releases r join public.stories s on s.id=r.story_id
 join newsroom_private.story_video_release_files f on f.release_id=r.id and f.role='primary'
 join newsroom_private.story_video_release_files c on c.release_id=r.id and c.role='cover'
 where r.state='active' and r.format='audio' and r.show_id is not null
 and s.status='published' and s.access_level::text='public' and s.published_at<=statement_timestamp()
 and s.body->'attrs'->'editorial'->>'treatment'='episode'
 and (p_show is null or r.show_id=p_show) and (p_story is null or s.id=p_story)
 order by s.published_at desc,s.id limit 100
) q
$$;
create function public.read_unified_podcast_directory(p_show uuid default null,p_story uuid default null) returns jsonb language sql stable security invoker set search_path=''
return newsroom_private.unified_podcast_directory(p_show,p_story);
revoke all on function newsroom_private.unified_podcast_directory(uuid,uuid),public.read_unified_podcast_directory(uuid,uuid) from public,anon,authenticated,service_role;
grant execute on function newsroom_private.unified_podcast_directory(uuid,uuid),public.read_unified_podcast_directory(uuid,uuid) to anon,authenticated;
-- Website list only: distribution and exact episode routes keep the original release-specific lookup.
create function newsroom_private.unified_localized_podcast_directory(p_show uuid,p_locale text)
returns jsonb language sql stable security definer set search_path='' as $$
with pairs as materialized (select * from newsroom_private.unified_current_recording_pairs()),
 candidates as (
 select coalesce(p.source_story,s.id) grouping,s.id story_id,r.id release_id,r.show_id,r.show_title,s.slug,s.headline title,coalesce(s.summary,'') description,
 s.language::text language,s.published_at, f.path recording_path,f.mime,f.bytes,c.path cover_path,
 (r.source_body->'attrs'->'editorialRelationships'->'series'->>'season')::integer season_number,
 (r.source_body->'attrs'->'editorialRelationships'->'series'->>'episode')::integer episode_number,
 coalesce((select a.approved from newsroom_private.unified_podcast_distribution a where a.release_id=r.id order by a.id desc limit 1),false) and f.mime like 'audio/%' as distributed
 from newsroom_private.story_video_releases r join public.stories s on s.id=r.story_id
 left join pairs p on s.id in (p.source_story,p.target_story)
 join newsroom_private.story_video_release_files f on f.release_id=r.id and f.role='primary'
 join newsroom_private.story_video_release_files c on c.release_id=r.id and c.role='cover'
 where r.state='active' and r.format='audio' and r.show_id is not null
 and s.status='published' and s.access_level::text='public' and s.published_at<=statement_timestamp()
 and s.body->'attrs'->'editorial'->>'treatment'='episode'
 and (p_show is null or r.show_id=p_show) and p_locale in ('en','es')
 ), ranked as (
 select *,max(published_at) over(partition by grouping) group_date,
 row_number() over(partition by grouping order by (language=p_locale) desc,story_id=grouping desc,story_id) choice from candidates
 ), selected as (select * from ranked where choice=1 order by group_date desc,grouping limit 100)
 select coalesce(jsonb_agg(to_jsonb(q)-'grouping'-'group_date'-'choice' order by q.group_date desc,q.grouping),'[]'::jsonb) from selected q
$$;
create function public.read_unified_localized_podcasts(p_show uuid,p_locale text) returns jsonb language sql stable security invoker set search_path='' return newsroom_private.unified_localized_podcast_directory(p_show,p_locale);
revoke all on function newsroom_private.unified_localized_podcast_directory(uuid,text),public.read_unified_localized_podcasts(uuid,text) from public,anon,authenticated,service_role;
grant execute on function newsroom_private.unified_localized_podcast_directory(uuid,text),public.read_unified_localized_podcasts(uuid,text) to anon,authenticated;
create function newsroom_private.manage_unified_podcast_distribution(p_story uuid,p_release uuid,p_approved boolean,p_reason text) returns jsonb language plpgsql security definer set search_path='' as $$
begin
 perform pg_advisory_xact_lock(202611,2302);
 lock table public.staff_memberships,public.staff_member_roles in share mode;
 if not coalesce(newsroom_private.story_video_owner_scope(p_story),false) then raise exception 'Owner publication permission required' using errcode='42501';end if;
 if p_approved is null or p_reason is null or char_length(btrim(p_reason)) not between 12 and 1000 or p_reason~'[[:cntrl:]]' then raise exception 'Invalid distribution decision' using errcode='22023';end if;
 if not exists(select 1 from newsroom_private.story_video_releases r join public.stories s on s.id=r.story_id join newsroom_private.story_video_release_files f on f.release_id=r.id and f.role='primary'
 where r.id=p_release and r.story_id=p_story and r.state='active' and r.show_id is not null and r.format='audio'
 and s.status='published' and s.access_level::text='public' and s.published_at<=statement_timestamp()
 and s.body->'attrs'->'editorial'->>'treatment'='episode' and f.mime like 'audio/%') then raise exception 'Active public audio release required' using errcode='22023';end if;
 insert into newsroom_private.unified_podcast_distribution(release_id,actor,approved,reason) values(p_release,auth.uid(),p_approved,btrim(p_reason));
 return jsonb_build_object('ok',true);
end $$;
create function public.staff_manage_unified_podcast_distribution(p_story uuid,p_release uuid,p_approved boolean,p_reason text) returns jsonb language sql security invoker set search_path=''
return newsroom_private.manage_unified_podcast_distribution(p_story,p_release,p_approved,p_reason);
revoke all on function newsroom_private.manage_unified_podcast_distribution(uuid,uuid,boolean,text),public.staff_manage_unified_podcast_distribution(uuid,uuid,boolean,text) from public,anon,authenticated,service_role;
grant execute on function newsroom_private.manage_unified_podcast_distribution(uuid,uuid,boolean,text),public.staff_manage_unified_podcast_distribution(uuid,uuid,boolean,text) to authenticated;
-- Reuse the existing explicit show-level distribution metadata; no private notes exposed.
create function public.read_unified_podcast_feed_metadata(p_show uuid) returns jsonb language sql stable security definer set search_path='' as $$
select jsonb_build_object('publisher',m.publisher,'category',m.category,'language',m.language,'explicit',m.explicit)
from newsroom_private.podcast_show_distribution_metadata m where m.show_id=p_show
and exists(select 1 from pg_catalog.jsonb_array_elements(newsroom_private.unified_podcast_directory(p_show,null)) q where q->'distributed'='true'::jsonb)
$$;
revoke all on function public.read_unified_podcast_feed_metadata(uuid) from public,anon,authenticated,service_role;
grant execute on function public.read_unified_podcast_feed_metadata(uuid) to anon,authenticated;
-- Staff-only read of the exact active release. Do not use public directory
-- state for owner authorization or disclose private decision reasons publicly.
create function newsroom_private.read_unified_podcast_distribution(p_story uuid) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare result jsonb;
begin
 if not coalesce(newsroom_private.story_video_owner_scope(p_story),false) then return jsonb_build_object('allowed',false);end if;
 select jsonb_build_object('allowed',true,'available',true,'releaseId',r.id,'approved',coalesce(a.approved,false),'reason',a.reason,'updatedAt',a.occurred_at)
 into result
 from newsroom_private.story_video_releases r join public.stories s on s.id=r.story_id
 join newsroom_private.story_video_release_files f on f.release_id=r.id and f.role='primary'
 left join lateral(select e.approved,e.reason,e.occurred_at from newsroom_private.unified_podcast_distribution e where e.release_id=r.id order by e.id desc limit 1)a on true
 where s.id=p_story and r.state='active' and r.format='audio' and r.show_id is not null
 and s.status='published' and s.access_level::text='public' and s.published_at<=statement_timestamp()
 and s.body->'attrs'->'editorial'->>'treatment'='episode' and f.mime like 'audio/%';
 return coalesce(result,jsonb_build_object('allowed',true,'available',false));
end $$;
create function public.staff_read_unified_podcast_distribution(p_story uuid) returns jsonb language sql stable security invoker set search_path=''
return newsroom_private.read_unified_podcast_distribution(p_story);
revoke all on function newsroom_private.read_unified_podcast_distribution(uuid),public.staff_read_unified_podcast_distribution(uuid) from public,anon,authenticated,service_role;
grant execute on function newsroom_private.read_unified_podcast_distribution(uuid),public.staff_read_unified_podcast_distribution(uuid) to authenticated;
commit;
