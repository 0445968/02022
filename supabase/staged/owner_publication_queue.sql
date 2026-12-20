begin;
create table newsroom_private.owner_queue(
 story uuid primary key references public.stories(id) on delete cascade,
 actor uuid not null, kind text not null check(kind in ('draft','revision')),
 fingerprint text not null, request_id uuid not null unique, due timestamptz not null,
 failed boolean not null default false
);
alter table newsroom_private.owner_queue enable row level security;
revoke all on newsroom_private.owner_queue from public,anon,authenticated,service_role;
create function public.staff_owner_queue(p_story uuid,p_action text,p_kind text,p_request uuid default null,p_due timestamptz default null,p_fingerprint text default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare actor_id uuid:=auth.uid(); snap jsonb; q newsroom_private.owner_queue;
begin
 perform pg_advisory_xact_lock(202611,2302);
 if actor_id is null or not coalesce(newsroom_private.pcr_owner_publish_scope(actor_id,p_story,p_kind),false) then raise exception 'Owner required' using errcode='42501';end if;
 select * into q from newsroom_private.owner_queue where story=p_story and actor=actor_id;
 if p_action='read' then
  return jsonb_build_object('due',q.due,'failed',q.failed,'request',q.request_id);
 elsif p_action='cancel' then
  delete from newsroom_private.owner_queue where story=p_story and actor=actor_id and request_id=p_request;
  if not found then raise exception 'Schedule changed';end if;
  return '{"cancelled":true}'::jsonb;
 elsif p_action='schedule' then
  if p_due is null or not isfinite(p_due) or p_due<clock_timestamp()+interval '1 minute' or p_request is null or p_fingerprint is null then raise exception 'Invalid schedule';end if;
  snap:=newsroom_private.lock_review_snapshot(p_story,p_kind);
  if not coalesce(newsroom_private.pcr_owner_publish_eligible(p_story,p_kind),false) or snap->>'status' is distinct from 'draft' or snap->>'fingerprint' is distinct from p_fingerprint then raise exception 'Draft unavailable';end if;
  insert into newsroom_private.owner_queue(story,actor,kind,fingerprint,request_id,due) values(p_story,actor_id,p_kind,p_fingerprint,p_request,p_due);
  return jsonb_build_object('due',p_due,'request',p_request);
 end if;
 raise exception 'Unknown schedule action';
end $$;
revoke all on function public.staff_owner_queue(uuid,text,text,uuid,timestamptz,text) from public,anon,service_role;
grant execute on function public.staff_owner_queue(uuid,text,text,uuid,timestamptz,text) to authenticated;
create function newsroom_private.run_owner_queue() returns void language plpgsql security invoker set search_path='' as $$
declare q newsroom_private.owner_queue; previous_sub text:=current_setting('request.jwt.claim.sub',true); result jsonb;
begin
 if not pg_try_advisory_xact_lock(202611,2302) then return;end if;
 for q in select * from newsroom_private.owner_queue where not failed and due<=statement_timestamp() order by due limit 5 for update skip locked loop
  begin
   -- Only the database job can run this. The actor came from auth.uid() at confirmation.
   perform set_config('request.jwt.claim.sub',q.actor::text,true);
   result:=newsroom_private.pcr_publish_owner_story(q.story,q.kind,q.request_id,q.fingerprint,'Owner confirmed scheduled publication');
   if result->>'status' is distinct from 'published' then raise exception 'Not published';end if;
   perform set_config('request.jwt.claim.sub',coalesce(previous_sub,''),true);
   delete from newsroom_private.owner_queue where story=q.story;
  exception when others then
   update newsroom_private.owner_queue set failed=true where story=q.story;
  end;
 end loop;
end $$;
revoke all on function newsroom_private.run_owner_queue() from public,anon,authenticated,service_role;
notify pgrst,'reload schema';
commit;
