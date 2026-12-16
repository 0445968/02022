-- Staged after podcast publication and distribution controls. No scheduler job required.
begin;
create function newsroom_private.schedule_podcast_initial(p_id uuid,p_revision integer,p_payload jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare e newsroom_private.podcast_episodes%rowtype; result jsonb; planned timestamptz; expires timestamptz;
begin
 if not coalesce(newsroom_private.shorts_editor_allowed(),false) or not coalesce(newsroom_private.multimedia_access(),false) then raise exception 'Podcast access denied' using errcode='42501';end if;
 perform pg_advisory_xact_lock(202612,1507);
 select * into e from newsroom_private.podcast_episodes where id=p_id for update;
 if not found or e.revision is distinct from p_revision then raise exception 'Episode changed elsewhere' using errcode='40001';end if;
 if exists(select 1 from newsroom_private.podcast_publications where episode_id=p_id) then raise exception 'Scheduling is available for initial publication only; cancel existing schedule first' using errcode='22023';end if;
 planned:=e.planned_at;
 expires:=(p_payload->>'rights_expires_at')::timestamptz;
 if planned is null or not isfinite(planned) or planned<=clock_timestamp()+interval '1 minute' or planned>clock_timestamp()+interval '365 days'
 or planned is distinct from (p_payload->>'scheduled_at')::timestamptz
 or (expires is not null and (not isfinite(expires) or expires<=planned)) then raise exception 'Invalid scheduled date or rights expiration' using errcode='22023';end if;
 -- Reuse existing snapshot validation, atomically setting its future visibility.
 result:=newsroom_private.manage_podcast_publication('publish',p_id,p_revision,p_payload);
 if result->>'ok' is distinct from 'true' then raise exception 'Snapshot not confirmed';end if;
 update newsroom_private.podcast_publications set published_at=planned where episode_id=p_id;
 return jsonb_build_object('ok',true,'scheduled_at',planned);
end $$;
create function public.staff_schedule_podcast_initial(p_id uuid,p_revision integer,p_payload jsonb) returns jsonb language sql security invoker set search_path=''
return newsroom_private.schedule_podcast_initial(p_id,p_revision,p_payload);
revoke all on function newsroom_private.schedule_podcast_initial(uuid,integer,jsonb),public.staff_schedule_podcast_initial(uuid,integer,jsonb) from public,anon,authenticated,service_role;
grant execute on function newsroom_private.schedule_podcast_initial(uuid,integer,jsonb),public.staff_schedule_podcast_initial(uuid,integer,jsonb) to authenticated;
-- Both public metadata and storage reads already use published_at<=now().
-- Prevent broader legacy storage policies from leaking future or withdrawn copies.
create policy podcast_delivery_anon_live_only on storage.objects as restrictive for select to anon
using(bucket_id<>'podcast-delivery' or newsroom_private.podcast_delivery_public(name));
-- Existing staff predicate is private; grant only boolean check for authorized storage evaluation.
create function newsroom_private.podcast_delivery_reader_allowed(p_path text) returns boolean language sql stable security definer set search_path='' as $$
select newsroom_private.podcast_delivery_public(p_path) or (coalesce(newsroom_private.shorts_editor_allowed(),false) and coalesce(newsroom_private.multimedia_access(),false))
$$;
revoke all on function newsroom_private.podcast_delivery_reader_allowed(text) from public,anon,authenticated,service_role;
grant execute on function newsroom_private.podcast_delivery_reader_allowed(text) to authenticated;
create policy podcast_delivery_authenticated_live_or_staff on storage.objects as restrictive for select to authenticated
using(bucket_id<>'podcast-delivery' or newsroom_private.podcast_delivery_reader_allowed(name));
-- Replace staff permissive policy so its private checks execute inside the guarded helper.
drop policy podcast_delivery_staff_read on storage.objects;
create policy podcast_delivery_staff_read on storage.objects for select to authenticated using(bucket_id='podcast-delivery' and newsroom_private.podcast_delivery_reader_allowed(name));
commit;
