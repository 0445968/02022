-- Candidate after unified_story_video_release. No draft metadata in output.
begin;
create function newsroom_private.unified_public_video_directory(p_limit integer)
returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
 if p_limit is null or p_limit not between 1 and 24 then raise exception 'Invalid limit' using errcode='22023'; end if;
 return coalesce((select jsonb_agg(to_jsonb(q) order by q."publishedAt" desc,q."storyId") from (
 select s.id "storyId",r.id "releaseId",s.slug,s.headline title,coalesce(s.summary,'') description,s.language::text language,s.published_at "publishedAt",
 (select jsonb_agg(jsonb_build_object('role',f.role,'path',f.path,'mime',f.mime) order by f.role) from newsroom_private.story_video_release_files f where f.release_id=r.id) files
 from newsroom_private.story_video_releases r join public.stories s on s.id=r.story_id
 where r.state='active' and r.format='video' and s.status='published' and s.access_level::text='public'
 and s.published_at<=statement_timestamp() and s.body->'attrs'->'editorial'->>'format'='video'
 and exists(select 1 from newsroom_private.story_video_release_files f where f.release_id=r.id and f.role='primary' and f.mime in ('video/mp4','video/webm'))
 and exists(select 1 from newsroom_private.story_video_release_files f where f.release_id=r.id and f.role='cover')
 order by s.published_at desc,s.id limit p_limit
 ) q),'[]'::jsonb);
end $$;
create function public.read_unified_public_videos(p_limit integer default 6) returns jsonb language sql stable security invoker set search_path=''
return newsroom_private.unified_public_video_directory(p_limit);
revoke all on function newsroom_private.unified_public_video_directory(integer),public.read_unified_public_videos(integer) from public,anon,authenticated,service_role;
grant execute on function newsroom_private.unified_public_video_directory(integer),public.read_unified_public_videos(integer) to anon,authenticated;
-- Prioritize exact pinned public videos even if older than the most recent 24.
create function newsroom_private.unified_curated_videos(p_limit integer,p_pins uuid[],p_locale text default null) returns jsonb language plpgsql stable security definer set search_path='' as $fn$
begin
 if p_limit is null or p_limit not between 1 and 24 or p_pins is null or cardinality(p_pins)>6 or array_position(p_pins,null) is not null or (select count(distinct v) from unnest(p_pins) v)<>cardinality(p_pins) or (p_locale is not null and p_locale not in ('en','es')) then raise exception 'Invalid playlist' using errcode='22023';end if;
 return (with pairs as materialized (
 select * from newsroom_private.unified_current_recording_pairs() where p_locale is not null
 ), candidates as (
 select s.id "storyId",r.id "releaseId",s.slug,s.headline title,coalesce(s.summary,'') description,s.language::text language,s.published_at "publishedAt",
 coalesce(p.source_story,s.id) grouping, array_position(p_pins,s.id) pin,
 (select jsonb_agg(jsonb_build_object('role',f.role,'path',f.path,'mime',f.mime) order by f.role) from newsroom_private.story_video_release_files f where f.release_id=r.id) files
 from newsroom_private.story_video_releases r join public.stories s on s.id=r.story_id
 left join pairs p on s.id in (p.source_story,p.target_story)
 where r.state='active' and r.format='video' and s.status='published' and s.access_level::text='public'
 and s.published_at<=statement_timestamp() and s.body->'attrs'->'editorial'->>'format'='video'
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
create function public.read_unified_curated_videos(p_limit integer,p_pins uuid[],p_locale text default null) returns jsonb language sql stable security invoker set search_path='' return newsroom_private.unified_curated_videos(p_limit,p_pins,p_locale);
revoke all on function newsroom_private.unified_curated_videos(integer,uuid[],text),public.read_unified_curated_videos(integer,uuid[],text) from public,anon,authenticated,service_role;
grant execute on function newsroom_private.unified_curated_videos(integer,uuid[],text),public.read_unified_curated_videos(integer,uuid[],text) to anon,authenticated;
-- Shorts are a separate presentation of the same active story release.
create function newsroom_private.unified_public_shorts(p_limit integer,p_locale text default null) returns jsonb language plpgsql stable security definer set search_path='' as $fn$
begin
 if p_limit is null or p_limit not between 1 and 24 or (p_locale is not null and p_locale not in ('en','es')) then raise exception 'Invalid limit or language' using errcode='22023';end if;
 return (with pairs as materialized (
 select * from newsroom_private.unified_current_recording_pairs() where p_locale is not null
 ), candidates as (
 select s.id "storyId",r.id "releaseId",s.slug,s.headline title,coalesce(s.summary,'') description,s.language::text language,s.published_at "publishedAt",
 coalesce(p.source_story,s.id) grouping,
 (select jsonb_agg(jsonb_build_object('role',f.role,'path',f.path,'mime',f.mime) order by f.role) from newsroom_private.story_video_release_files f where f.release_id=r.id) files
 from newsroom_private.story_video_releases r join public.stories s on s.id=r.story_id
 left join pairs p on s.id in (p.source_story,p.target_story)
 where r.state='active' and r.format='short' and s.status='published' and s.access_level::text='public' and s.published_at<=statement_timestamp()
 and s.body->'attrs'->'editorial'->>'format'='short'
 and exists(select 1 from newsroom_private.story_video_release_files f where f.release_id=r.id and f.role='primary' and f.mime in ('video/mp4','video/webm'))
 and exists(select 1 from newsroom_private.story_video_release_files f where f.release_id=r.id and f.role='cover')
 ), ranked as (
 select *,max("publishedAt") over(partition by grouping) group_date,
 row_number() over(partition by grouping order by (language=p_locale) desc nulls last,"storyId"=grouping desc,"storyId") choice from candidates
 ), selected as (
 select * from ranked where choice=1 order by group_date desc,grouping limit p_limit
 )
 select coalesce(jsonb_agg(to_jsonb(q)-'grouping'-'group_date'-'choice' order by q.group_date desc,q.grouping),'[]'::jsonb) from selected q);
end $fn$;
create function public.read_unified_public_shorts(p_limit integer default 12,p_locale text default null) returns jsonb language sql stable security invoker set search_path='' return newsroom_private.unified_public_shorts(p_limit,p_locale);
revoke all on function newsroom_private.unified_public_shorts(integer,text),public.read_unified_public_shorts(integer,text) from public,anon,authenticated,service_role;
grant execute on function newsroom_private.unified_public_shorts(integer,text),public.read_unified_public_shorts(integer,text) to anon,authenticated;
commit;
