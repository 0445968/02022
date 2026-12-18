-- Additive after the ten receipt-pinned files and the Shorts extension.
-- Select only independently distribution-approved active audio releases.
-- Current verified bilingual pairs share the source story GUID; the selected
-- release's own story ID continues to govern every enclosure/artwork request.
begin;
create function newsroom_private.unified_podcast_feed(p_show uuid)
returns jsonb language sql stable security definer set search_path='' as $fn$
with pairs as materialized (
 select p.source_story,p.target_story
 from newsroom_private.unified_current_recording_pairs() p
 join newsroom_private.story_translation_links l on l.source_id=p.source_story and l.target_id=p.target_story
 where l.retired_at is null
), candidates as (
 select coalesce(p.source_story,s.id) feed_id,s.id story_id,r.id release_id,r.show_id,r.show_title,s.slug,s.headline title,
 coalesce(s.summary,'') description,s.language::text language,s.published_at,f.path recording_path,f.mime,f.bytes,c.path cover_path,
 (r.source_body->'attrs'->'editorialRelationships'->'series'->>'season')::integer season_number,
 (r.source_body->'attrs'->'editorialRelationships'->'series'->>'episode')::integer episode_number,
 true distributed
 from newsroom_private.story_video_releases r join public.stories s on s.id=r.story_id
 left join pairs p on s.id in (p.source_story,p.target_story)
 join newsroom_private.story_video_release_files f on f.release_id=r.id and f.role='primary'
 join newsroom_private.story_video_release_files c on c.release_id=r.id and c.role='cover'
 where p_show is not null and r.show_id=p_show and r.state='active' and r.format='audio'
 and s.status='published' and s.access_level::text='public' and s.published_at<=statement_timestamp()
 and s.body->'attrs'->'editorial'->>'format'='audio' and s.body->'attrs'->'editorial'->>'treatment'='episode'
 and f.mime like 'audio/%'
 and coalesce((select a.approved from newsroom_private.unified_podcast_distribution a where a.release_id=r.id order by a.id desc limit 1),false)
), ranked as (
 select *,max(published_at) over(partition by feed_id) group_date,
 row_number() over(partition by feed_id order by (story_id=feed_id) desc,published_at,story_id) choice
 from candidates
), selected as (
 select * from ranked where choice=1 order by group_date desc,feed_id limit 100
)
select coalesce(jsonb_agg(to_jsonb(q)-'group_date'-'choice' order by q.group_date desc,q.feed_id),'[]'::jsonb) from selected q
$fn$;
create function public.read_unified_podcast_feed(p_show uuid)
returns jsonb language sql stable security invoker set search_path='' return newsroom_private.unified_podcast_feed(p_show);
revoke all on function newsroom_private.unified_podcast_feed(uuid),public.read_unified_podcast_feed(uuid) from public,anon,authenticated,service_role;
grant execute on function newsroom_private.unified_podcast_feed(uuid),public.read_unified_podcast_feed(uuid) to anon,authenticated;

-- Match the distribution feed's approved/deduplicated inventory rather than
-- the website directory's 100-row window, which may contain unapproved rows.
create or replace function public.read_unified_podcast_feed_metadata(p_show uuid) returns jsonb language sql stable security definer set search_path='' as $fn$
select jsonb_build_object('publisher',m.publisher,'category',m.category,'language',m.language,'explicit',m.explicit)
from newsroom_private.podcast_show_distribution_metadata m where m.show_id=p_show
and jsonb_array_length(newsroom_private.unified_podcast_feed(p_show))>0
$fn$;
revoke all on function public.read_unified_podcast_feed_metadata(uuid) from public,anon,authenticated,service_role;
grant execute on function public.read_unified_podcast_feed_metadata(uuid) to anon,authenticated;
commit;
