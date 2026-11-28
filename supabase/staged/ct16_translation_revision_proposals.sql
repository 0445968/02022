-- Candidate 53: separate published-target working revision proposals.
-- No working copy or live content mutation; no exposed writer or provider.
begin;
create table newsroom_private.translation_revision_job_bindings(
 request_id uuid primary key references newsroom_private.translation_budget_reservations(request_id) on delete restrict,
 target_id uuid not null references public.stories(id) on delete restrict,
 revision_id uuid not null,
 link_revision integer not null check(link_revision>0),
 live_fingerprint text not null check(live_fingerprint~'^[0-9a-f]{64}$'),
 revision_fingerprint text not null check(revision_fingerprint~'^[0-9a-f]{64}$'),
 created_at timestamptz not null default clock_timestamp()
);
create table newsroom_private.translation_revision_proposals(
 request_id uuid primary key references newsroom_private.translation_revision_job_bindings(request_id) on delete restrict,
 proposed_copy jsonb not null check(jsonb_typeof(proposed_copy)='object' and octet_length(proposed_copy::text)<=524288),
 created_at timestamptz not null default clock_timestamp()
);
alter table newsroom_private.translation_revision_job_bindings enable row level security;
alter table newsroom_private.translation_revision_proposals enable row level security;
revoke all on newsroom_private.translation_revision_job_bindings,newsroom_private.translation_revision_proposals from public,anon,authenticated,service_role;
-- Hash all persisted columns, including identity, status and timestamps.
-- UTC guarantees stable timestamptz serialization independent of session.
create function newsroom_private.translation_revision_version(p_actor uuid,p_source uuid,p_expected text)
returns jsonb language plpgsql security invoker set search_path='' set timezone='UTC' as $fn$
declare l newsroom_private.story_translation_links%rowtype; s public.stories%rowtype; t public.stories%rowtype; r public.story_revisions%rowtype;
begin
 if p_actor is null or p_source is null or p_expected is null or p_expected!~'^[0-9a-f]{64}$' then raise exception 'Invalid revision proposal source' using errcode='22023';end if;
 perform pg_advisory_xact_lock(202611,2302);
 select * into l from newsroom_private.story_translation_links where source_id=p_source for update;
 if not found or l.retired_at is not null or not coalesce(public.staff_invite_verified_identity(p_actor),false) or not newsroom_private.publication_actor_permission(p_actor,'newsroom.access') or not newsroom_private.publication_actor_permission(p_actor,'story.view_all',l.source_id) or not newsroom_private.publication_actor_permission(p_actor,'story.edit_all',l.source_id) or not newsroom_private.publication_actor_permission(p_actor,'story.view_all',l.target_id) or not newsroom_private.publication_actor_permission(p_actor,'story.edit_all',l.target_id) or not newsroom_private.publication_actor_permission(p_actor,'revision.view',l.target_id) or not newsroom_private.publication_actor_permission(p_actor,'revision.publish',l.target_id) then raise exception 'Revision proposal unavailable' using errcode='42501';end if;
 perform 1 from public.stories where id in(l.source_id,l.target_id) order by id for update;
 select * into s from public.stories where id=l.source_id;select * into t from public.stories where id=l.target_id;
 select * into r from public.story_revisions where story_id=t.id for update;
 if not found or s.status<>'published' or t.status<>'published' or r.status<>'draft' or r.scheduled_at is not null or s.language<>l.source_language or t.language<>l.target_language or r.language<>t.language or s.access_level<>t.access_level or r.access_level<>t.access_level or s.access_level not in('public','registered') or newsroom_private.translation_source_fingerprint(s.id) is distinct from p_expected or exists(select 1 from public.story_revisions where story_id=s.id) or exists(select 1 from newsroom_private.reviewed_publication_schedules where story_id=t.id and state in('pending','blocked')) or exists(select 1 from newsroom_private.story_review_requests q join newsroom_private.story_review_epochs e on e.story_id=q.story_id and e.generation=q.generation where q.story_id=t.id and not exists(select 1 from newsroom_private.story_review_decisions d where d.request_id=q.id)) then raise exception 'Current editable working revision required' using errcode='40001';end if;
 return jsonb_build_object('targetId',t.id,'revisionId',r.id,'linkRevision',l.revision,'liveFingerprint',encode(sha256(convert_to(to_jsonb(t)::text,'UTF8')),'hex'),'revisionFingerprint',encode(sha256(convert_to(to_jsonb(r)::text,'UTF8')),'hex'));
end;$fn$;
create function newsroom_private.reserve_revision_proposal(p_request uuid,p_actor uuid,p_source uuid,p_expected text,p_version jsonb,p_characters integer)
returns jsonb language plpgsql security invoker set search_path='' as $fn$
declare current_version jsonb; result jsonb; b newsroom_private.translation_revision_job_bindings%rowtype;
begin
 current_version:=newsroom_private.translation_revision_version(p_actor,p_source,p_expected);
 if current_version is distinct from p_version then raise exception 'Working revision version changed' using errcode='40001';end if;
 result:=newsroom_private.reserve_translation_budget(p_request,p_actor,'story',p_source,p_expected,p_characters);
 if result->>'reserved'='true' then
  insert into newsroom_private.translation_revision_job_bindings(request_id,target_id,revision_id,link_revision,live_fingerprint,revision_fingerprint) values(p_request,(p_version->>'targetId')::uuid,(p_version->>'revisionId')::uuid,(p_version->>'linkRevision')::integer,p_version->>'liveFingerprint',p_version->>'revisionFingerprint');
 else
  select * into b from newsroom_private.translation_revision_job_bindings where request_id=p_request;
  if not found or current_version is distinct from jsonb_build_object('targetId',b.target_id,'revisionId',b.revision_id,'linkRevision',b.link_revision,'liveFingerprint',b.live_fingerprint,'revisionFingerprint',b.revision_fingerprint) then raise exception 'Reservation revision conflict' using errcode='40001';end if;
 end if;
 return result;
end;$fn$;
create function newsroom_private.store_revision_proposal(p_request uuid,p_actor uuid,p_copy jsonb)
returns boolean language plpgsql security invoker set search_path='' as $fn$
declare b newsroom_private.translation_revision_job_bindings%rowtype; r newsroom_private.translation_budget_reservations%rowtype; current_version jsonb; old jsonb; k text;
begin
 if p_request is null or p_actor is null or jsonb_typeof(p_copy) is distinct from 'object' or octet_length(p_copy::text)>524288 or not(p_copy ?& array['headline','shortTitle','subheadline','summary','seoTitle','seoDescription','imageCaption','body']) or (select count(*) from jsonb_object_keys(p_copy))<>8 or jsonb_typeof(p_copy->'headline') is distinct from 'string' or length(btrim(p_copy->>'headline')) not between 1 and 300 or jsonb_typeof(p_copy->'body') is distinct from 'object' or p_copy#>>'{body,type}' is distinct from 'doc' then raise exception 'Invalid revision proposal copy' using errcode='22023';end if;
 foreach k in array array['shortTitle','subheadline','summary','seoTitle','seoDescription','imageCaption'] loop
  if jsonb_typeof(p_copy->k) not in('null','string') or length(p_copy->>k)>(case when k in('shortTitle','seoTitle') then 300 when k='subheadline' then 600 else 3000 end) then raise exception 'Invalid revision proposal field' using errcode='22023';end if;
 end loop;
 select * into r from newsroom_private.translation_budget_reservations where request_id=p_request;
 select * into b from newsroom_private.translation_revision_job_bindings where request_id=p_request;
 if r.request_id is null or b.request_id is null or r.actor is distinct from p_actor or r.resource_kind<>'story' then raise exception 'Revision proposal unavailable' using errcode='42501';end if;
 current_version:=newsroom_private.translation_revision_version(p_actor,r.resource_id,r.source_fingerprint);
 if current_version is distinct from jsonb_build_object('targetId',b.target_id,'revisionId',b.revision_id,'linkRevision',b.link_revision,'liveFingerprint',b.live_fingerprint,'revisionFingerprint',b.revision_fingerprint) then raise exception 'Working revision version changed' using errcode='40001';end if;
 if not exists(select 1 from newsroom_private.translation_budget_settings where singleton and enabled) then raise exception 'Translation budget disabled' using errcode='42501';end if;
 select proposed_copy into old from newsroom_private.translation_revision_proposals where request_id=p_request;
 if found then
  if old is distinct from p_copy then raise exception 'Revision proposal already stored' using errcode='40001';end if;
  return false;
 end if;
 insert into newsroom_private.translation_revision_proposals(request_id,proposed_copy) values(p_request,p_copy);
 return true;
end;$fn$;
revoke all on function newsroom_private.translation_revision_version(uuid,uuid,text),newsroom_private.reserve_revision_proposal(uuid,uuid,uuid,text,jsonb,integer),newsroom_private.store_revision_proposal(uuid,uuid,jsonb) from public,anon,authenticated,service_role;
commit;
