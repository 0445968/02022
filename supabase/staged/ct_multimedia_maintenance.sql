-- Candidate: apply only after both publication schemas and podcast analytics exist.
-- Does not schedule jobs, enable analytics, or delete any storage object.
begin;
create function newsroom_private.prune_podcast_playback_receipts() returns bigint
language plpgsql security invoker set search_path='' as $$
declare removed bigint;
begin
 delete from newsroom_private.podcast_playback_receipts where started_at < statement_timestamp()-interval '30 days';
 get diagnostics removed=row_count;
 return removed;
end $$;
revoke all on function newsroom_private.prune_podcast_playback_receipts() from public,anon,authenticated,service_role;

-- This report includes all snapshots, not only currently public projections.
-- Pending, expired and temporarily hidden publications must retain their media.
create function newsroom_private.multimedia_delivery_reconciliation() returns table(
 bucket_id text,object_path text,created_at timestamptz,bytes bigint,status text)
language sql stable security invoker set search_path='' as $$
with refs as (
 select 'podcast-delivery'::text as bucket,p.recording_path as path from newsroom_private.podcast_publications p
 union select 'podcast-delivery',p.en_path from newsroom_private.podcast_publications p
 union select 'podcast-delivery',p.es_path from newsroom_private.podcast_publications p
 union select 'editorial-video-delivery',p.video_path from newsroom_private.editorial_video_publications p
 union select 'editorial-video-delivery',p.en_path from newsroom_private.editorial_video_publications p
 union select 'editorial-video-delivery',p.es_path from newsroom_private.editorial_video_publications p
), referenced as (select distinct bucket,path from refs where path is not null)
select o.bucket_id,o.name,o.created_at,case when o.metadata->>'size'~'^[0-9]{1,15}$' then (o.metadata->>'size')::bigint else null end,
 case when r.path is not null then 'referenced' when o.created_at < statement_timestamp()-interval '48 hours' then 'review_candidate' else 'recent_unreferenced' end
from storage.objects o left join referenced r on r.bucket=o.bucket_id and r.path=o.name
where o.bucket_id in ('podcast-delivery','editorial-video-delivery')
union all
select r.bucket,r.path,null::timestamptz,null::bigint,'missing_reference'
from referenced r where not exists(select 1 from storage.objects o where o.bucket_id=r.bucket and o.name=r.path)
$$;
revoke all on function newsroom_private.multimedia_delivery_reconciliation() from public,anon,authenticated,service_role;
commit;
