-- Install after unified_public_video_directory and existing homepage arrangement migrations.
-- Keep the versioned arrangement transaction; extend its shape without rewriting existing snapshots.
begin;
create or replace function newsroom_private.valid_homepage_arrangement(p jsonb) returns boolean language sql immutable set search_path='' as $$
select case when jsonb_typeof(p)='object' and jsonb_typeof(p->'order')='array' and jsonb_typeof(p->'mostRead')='boolean' then
 case when p?'videos' then
 (select count(*)=case when p?'videoPlaylist' then 4 else 3 end from jsonb_object_keys(p)) and jsonb_typeof(p->'videos')='boolean'
 and (select count(*)=13 and count(distinct value)=13 and bool_and(jsonb_typeof(value)='string' and value <@ ((newsroom_private.homepage_default_arrangement()->'order')||'["videos"]'::jsonb)) from jsonb_array_elements(p->'order'))
 and case when not(p?'videoPlaylist') then true when jsonb_typeof(p->'videoPlaylist')='array' then
 (select count(*)<=6 and count(*)=count(distinct value) and coalesce(bool_and(jsonb_typeof(value)='string' and (value#>>'{}')~'^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'),true) from jsonb_array_elements(p->'videoPlaylist')) else false end
 else (select count(*)=2 from jsonb_object_keys(p)) and (select count(*)=12 and count(distinct value)=12 and bool_and(jsonb_typeof(value)='string' and value <@ (newsroom_private.homepage_default_arrangement()->'order')) from jsonb_array_elements(p->'order')) end
 else false end $$;
-- Public layout must never return a private or withdrawn pin identifier. Keep stale
-- pins in staff draft/history for recovery; the public playlist falls back to latest.
create or replace function newsroom_private.read_public_homepage_arrangement() returns jsonb language sql stable security definer set search_path='' as $$
select case when a.published?'videoPlaylist' then jsonb_set(a.published,'{videoPlaylist}',coalesce((
 select jsonb_agg(p.value order by p.ord) from jsonb_array_elements(a.published->'videoPlaylist') with ordinality p(value,ord)
 join public.stories s on s.id=(p.value#>>'{}')::uuid
 join newsroom_private.story_video_releases r on r.story_id=s.id and r.state='active' and r.format='video'
 where s.status='published' and s.access_level::text='public' and s.published_at<=statement_timestamp()
 and s.body->'attrs'->'editorial'->>'format'='video'
 ),'[]'::jsonb)) else a.published end from newsroom_private.homepage_arrangement a where singleton
$$;
commit;
