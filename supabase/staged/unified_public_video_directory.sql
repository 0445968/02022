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
create function newsroom_private.unified_curated_videos(p_limit integer,p_pins uuid[]) returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
 if p_limit is null or p_limit not between 1 and 24 or p_pins is null or cardinality(p_pins)>6 or array_position(p_pins,null) is not null or (select count(distinct v) from unnest(p_pins) v)<>cardinality(p_pins) then raise exception 'Invalid playlist' using errcode='22023';end if;
 return coalesce((select jsonb_agg(to_jsonb(q)-'priority' order by q.priority nulls last,q."publishedAt" desc,q."storyId") from (
 select s.id "storyId",r.id "releaseId",s.slug,s.headline title,coalesce(s.summary,'') description,s.language::text language,s.published_at "publishedAt",array_position(p_pins,s.id) priority,
 (select jsonb_agg(jsonb_build_object('role',f.role,'path',f.path,'mime',f.mime) order by f.role) from newsroom_private.story_video_release_files f where f.release_id=r.id) files
 from newsroom_private.story_video_releases r join public.stories s on s.id=r.story_id
 where r.state='active' and r.format='video' and s.status='published' and s.access_level::text='public'
 and s.published_at<=statement_timestamp() and s.body->'attrs'->'editorial'->>'format'='video'
 and exists(select 1 from newsroom_private.story_video_release_files f where f.release_id=r.id and f.role='primary' and f.mime in ('video/mp4','video/webm'))
 and exists(select 1 from newsroom_private.story_video_release_files f where f.release_id=r.id and f.role='cover')
 order by array_position(p_pins,s.id) nulls last,s.published_at desc,s.id limit p_limit
 ) q),'[]'::jsonb);
end $$;
create function public.read_unified_curated_videos(p_limit integer,p_pins uuid[]) returns jsonb language sql stable security invoker set search_path='' return newsroom_private.unified_curated_videos(p_limit,p_pins);
revoke all on function newsroom_private.unified_curated_videos(integer,uuid[]),public.read_unified_curated_videos(integer,uuid[]) from public,anon,authenticated,service_role;
grant execute on function newsroom_private.unified_curated_videos(integer,uuid[]),public.read_unified_curated_videos(integer,uuid[]) to anon,authenticated;
-- Shorts are a separate presentation of the same active story release.
create function newsroom_private.unified_public_shorts(p_limit integer) returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
 if p_limit is null or p_limit not between 1 and 24 then raise exception 'Invalid limit' using errcode='22023';end if;
 return coalesce((select jsonb_agg(to_jsonb(q) order by q."publishedAt" desc,q."storyId") from (
 select s.id "storyId",r.id "releaseId",s.slug,s.headline title,coalesce(s.summary,'') description,s.language::text language,s.published_at "publishedAt",
 (select jsonb_agg(jsonb_build_object('role',f.role,'path',f.path,'mime',f.mime) order by f.role) from newsroom_private.story_video_release_files f where f.release_id=r.id) files
 from newsroom_private.story_video_releases r join public.stories s on s.id=r.story_id
 where r.state='active' and r.format='short' and s.status='published' and s.access_level::text='public' and s.published_at<=statement_timestamp()
 and s.body->'attrs'->'editorial'->>'format'='short'
 and exists(select 1 from newsroom_private.story_video_release_files f where f.release_id=r.id and f.role='primary' and f.mime in ('video/mp4','video/webm'))
 and exists(select 1 from newsroom_private.story_video_release_files f where f.release_id=r.id and f.role='cover')
 order by s.published_at desc,s.id limit p_limit
 ) q),'[]'::jsonb);
end $$;
create function public.read_unified_public_shorts(p_limit integer default 12) returns jsonb language sql stable security invoker set search_path='' return newsroom_private.unified_public_shorts(p_limit);
revoke all on function newsroom_private.unified_public_shorts(integer),public.read_unified_public_shorts(integer) from public,anon,authenticated,service_role;
grant execute on function newsroom_private.unified_public_shorts(integer),public.read_unified_public_shorts(integer) to anon,authenticated;
commit;
