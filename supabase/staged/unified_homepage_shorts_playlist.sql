-- Additive candidate after the ten pinned unified files. No row rewrites.
begin;
create function newsroom_private.unified_curated_shorts(p_limit integer,p_pins uuid[],p_locale text default null) returns jsonb language plpgsql stable security definer set search_path='' as $fn$
begin
 if p_limit is null or p_limit not between 1 and 24 or p_pins is null or cardinality(p_pins)>12 or array_position(p_pins,null) is not null or (select count(distinct v) from unnest(p_pins) v)<>cardinality(p_pins) or (p_locale is not null and p_locale not in ('en','es')) then raise exception 'Invalid playlist' using errcode='22023';end if;
 return (with pairs as materialized (
 select * from newsroom_private.unified_current_recording_pairs() where p_locale is not null
 ), candidates as (
 select s.id "storyId",r.id "releaseId",s.slug,s.headline title,coalesce(s.summary,'') description,s.language::text language,s.published_at "publishedAt",
 coalesce(p.source_story,s.id) grouping, array_position(p_pins,s.id) pin,
 (select jsonb_agg(jsonb_build_object('role',f.role,'path',f.path,'mime',f.mime) order by f.role) from newsroom_private.story_video_release_files f where f.release_id=r.id) files
 from newsroom_private.story_video_releases r join public.stories s on s.id=r.story_id
 left join pairs p on s.id in (p.source_story,p.target_story)
 where r.state='active' and r.format='short' and s.status='published' and s.access_level::text='public'
 and s.published_at<=statement_timestamp() and s.body->'attrs'->'editorial'->>'format'='short'
 and exists(select 1 from newsroom_private.story_video_release_files f where f.release_id=r.id and f.role='primary' and f.mime in ('video/mp4','video/webm'))
 and exists(select 1 from newsroom_private.story_video_release_files f where f.release_id=r.id and f.role='cover')
 ), ranked as (
 select *, min(pin) over(partition by grouping) priority, max("publishedAt") over(partition by grouping) group_date,
 row_number() over(partition by grouping order by (language=p_locale) desc nulls last, "storyId"=grouping desc, "storyId") choice
 from candidates
 ), selected as (
 select * from ranked where choice=1 order by priority nulls last,group_date desc,grouping limit p_limit
 )
 select coalesce(jsonb_agg(to_jsonb(q)-'grouping'-'pin'-'priority'-'group_date'-'choice' order by q.priority nulls last,q.group_date desc,q.grouping),'[]'::jsonb) from selected q);
end $fn$;
create function public.read_unified_curated_shorts(p_limit integer,p_pins uuid[],p_locale text default null) returns jsonb language sql stable security invoker set search_path='' return newsroom_private.unified_curated_shorts(p_limit,p_pins,p_locale);
revoke all on function newsroom_private.unified_curated_shorts(integer,uuid[],text),public.read_unified_curated_shorts(integer,uuid[],text) from public,anon,authenticated,service_role;
grant execute on function newsroom_private.unified_curated_shorts(integer,uuid[],text),public.read_unified_curated_shorts(integer,uuid[],text) to anon,authenticated;

-- Extend the existing versioned layout shape without changing old snapshots.
create or replace function newsroom_private.valid_homepage_arrangement(p jsonb)
returns boolean language sql immutable set search_path='' as $fn$
select case when jsonb_typeof(p)='object' and jsonb_typeof(p->'order')='array' and jsonb_typeof(p->'mostRead')='boolean' then
 case when p?'videos' then
 (select count(*)=3+(p?'videoPlaylist')::int+(p?'shortsPlaylist')::int from jsonb_object_keys(p)) and jsonb_typeof(p->'videos')='boolean'
 and (select count(*)=13 and count(distinct value)=13 and bool_and(jsonb_typeof(value)='string' and value <@ ((newsroom_private.homepage_default_arrangement()->'order')||'["videos"]'::jsonb)) from jsonb_array_elements(p->'order'))
 and case when not(p?'videoPlaylist') then true when jsonb_typeof(p->'videoPlaylist')='array' then
 (select count(*)<=6 and count(*)=count(distinct value) and coalesce(bool_and(jsonb_typeof(value)='string' and (value#>>'{}')~'^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'),true) from jsonb_array_elements(p->'videoPlaylist')) else false end
 and case when not(p?'shortsPlaylist') then true when jsonb_typeof(p->'shortsPlaylist')='array' then
 (select count(*)<=12 and count(*)=count(distinct value) and coalesce(bool_and(jsonb_typeof(value)='string' and (value#>>'{}')~'^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'),true) from jsonb_array_elements(p->'shortsPlaylist')) else false end
 else (select count(*)=2 from jsonb_object_keys(p)) and (select count(*)=12 and count(distinct value)=12 and bool_and(jsonb_typeof(value)='string' and value <@ (newsroom_private.homepage_default_arrangement()->'order')) from jsonb_array_elements(p->'order')) end
 else false end
$fn$;
-- Never expose stale/unpublished pin IDs. A visible locale-specific linked
-- counterpart is chosen only at the curated RPC, not in stored history.
create or replace function newsroom_private.read_public_homepage_arrangement() returns jsonb language sql stable security definer set search_path='' as $fn$
with video_filtered as (
 select case when a.published?'videoPlaylist' then jsonb_set(a.published,'{videoPlaylist}',coalesce((
 select jsonb_agg(p.value order by p.ord) from jsonb_array_elements(a.published->'videoPlaylist') with ordinality p(value,ord)
 join public.stories s on s.id=(p.value#>>'{}')::uuid
 join newsroom_private.story_video_releases r on r.story_id=s.id and r.state='active' and r.format='video'
 where s.status='published' and s.access_level::text='public' and s.published_at<=statement_timestamp()
 and s.body->'attrs'->'editorial'->>'format'='video'
 ),'[]'::jsonb)) else a.published end value from newsroom_private.homepage_arrangement a where singleton
)
select case when v.value?'shortsPlaylist' then jsonb_set(v.value,'{shortsPlaylist}',coalesce((
 select jsonb_agg(p.value order by p.ord) from jsonb_array_elements(v.value->'shortsPlaylist') with ordinality p(value,ord)
 join public.stories s on s.id=(p.value#>>'{}')::uuid
 join newsroom_private.story_video_releases r on r.story_id=s.id and r.state='active' and r.format='short'
 where s.status='published' and s.access_level::text='public' and s.published_at<=statement_timestamp()
 and s.body->'attrs'->'editorial'->>'format'='short'
 and exists(select 1 from newsroom_private.story_video_release_files f where f.release_id=r.id and f.role='primary' and f.mime in ('video/mp4','video/webm'))
 and exists(select 1 from newsroom_private.story_video_release_files f where f.release_id=r.id and f.role='cover')
 ),'[]'::jsonb)) else v.value end from video_filtered v
$fn$;
commit;
