-- Candidate 52: private version-bound reservations and separate proposed copy.
-- Initial scope: linked unpublished target drafts only. No live writes or grants.
begin;
create table newsroom_private.translation_story_job_bindings(
 request_id uuid primary key references newsroom_private.translation_budget_reservations(request_id) on delete restrict,
 target_id uuid not null references public.stories(id) on delete restrict,
 link_revision integer not null check(link_revision>0),
 target_fingerprint text not null check(target_fingerprint~'^[a-f0-9]{64}$'),
 target_updated_at timestamptz not null,
 created_at timestamptz not null default clock_timestamp()
);
create table newsroom_private.translation_story_proposals(
 request_id uuid primary key references newsroom_private.translation_story_job_bindings(request_id) on delete restrict,
 proposed_copy jsonb not null check(jsonb_typeof(proposed_copy)='object' and octet_length(proposed_copy::text)<=524288),
 created_at timestamptz not null default clock_timestamp()
);
alter table newsroom_private.translation_story_job_bindings enable row level security;
alter table newsroom_private.translation_story_proposals enable row level security;
revoke all on newsroom_private.translation_story_job_bindings,newsroom_private.translation_story_proposals from public,anon,authenticated,service_role;
-- Locks in the same order as linked lifecycle operations, then the budget
-- singleton. Caller is a future trusted orchestrator, never a browser.
create function newsroom_private.check_story_proposal_version(p_actor uuid,p_source uuid,p_source_hash text,p_target uuid,p_target_hash text,p_target_updated timestamptz,p_revision integer)
returns void language plpgsql security invoker set search_path='' as $fn$
declare l newsroom_private.story_translation_links%rowtype; s public.stories%rowtype; t public.stories%rowtype;
begin
 if p_actor is null or p_source is null or p_target is null or p_source_hash is null or p_source_hash!~'^[a-f0-9]{64}$' or p_target_hash is null or p_target_hash!~'^[a-f0-9]{64}$' or p_target_updated is null or not isfinite(p_target_updated) or p_revision is null or p_revision<1 then raise exception 'Invalid proposal version' using errcode='22023';end if;
 perform pg_advisory_xact_lock(202611,2302);
 select * into l from newsroom_private.story_translation_links where source_id=p_source for update;
 if not found or not coalesce(public.staff_invite_verified_identity(p_actor),false) or not newsroom_private.publication_actor_permission(p_actor,'newsroom.access') or not newsroom_private.publication_actor_permission(p_actor,'story.view_all',p_source) or not newsroom_private.publication_actor_permission(p_actor,'story.edit_all',p_source) or not newsroom_private.publication_actor_permission(p_actor,'story.view_all',p_target) or not newsroom_private.publication_actor_permission(p_actor,'story.edit_all',p_target) then raise exception 'Translation proposal unavailable' using errcode='42501';end if;
 perform 1 from public.stories where id in(p_source,p_target) order by id for update;
 select * into s from public.stories where id=p_source;select * into t from public.stories where id=p_target;
 if l.retired_at is not null or l.target_id is distinct from p_target or l.revision<>p_revision or s.status not in('draft','published') or t.status<>'draft' or s.language<>l.source_language or t.language<>l.target_language or s.access_level<>t.access_level or s.access_level not in('public','registered') or t.updated_at is distinct from p_target_updated or newsroom_private.translation_source_fingerprint(s.id) is distinct from p_source_hash or newsroom_private.translation_source_fingerprint(t.id) is distinct from p_target_hash or exists(select 1 from public.story_revisions where story_id in(p_source,p_target)) or exists(select 1 from newsroom_private.reviewed_publication_schedules where story_id=p_target and state in('pending','blocked')) or exists(select 1 from newsroom_private.story_review_requests q join newsroom_private.story_review_epochs e on e.story_id=q.story_id and e.generation=q.generation where q.story_id=p_target and not exists(select 1 from newsroom_private.story_review_decisions d where d.request_id=q.id)) then raise exception 'Saved proposal version changed' using errcode='40001';end if;
end;$fn$;
create function newsroom_private.reserve_story_proposal(p_request uuid,p_actor uuid,p_source uuid,p_source_hash text,p_target uuid,p_target_hash text,p_target_updated timestamptz,p_revision integer,p_characters integer)
returns jsonb language plpgsql security invoker set search_path='' as $fn$
declare result jsonb; binding newsroom_private.translation_story_job_bindings%rowtype;
begin
 perform newsroom_private.check_story_proposal_version(p_actor,p_source,p_source_hash,p_target,p_target_hash,p_target_updated,p_revision);
 result:=newsroom_private.reserve_translation_budget(p_request,p_actor,'story',p_source,p_source_hash,p_characters);
 if result->>'reserved'='true' then
  insert into newsroom_private.translation_story_job_bindings(request_id,target_id,link_revision,target_fingerprint,target_updated_at) values(p_request,p_target,p_revision,p_target_hash,p_target_updated);
 else
  select * into binding from newsroom_private.translation_story_job_bindings where request_id=p_request;
  if not found or binding.target_id is distinct from p_target or binding.link_revision is distinct from p_revision or binding.target_fingerprint is distinct from p_target_hash or binding.target_updated_at is distinct from p_target_updated then raise exception 'Reservation target conflict' using errcode='40001';end if;
 end if;
 return result;
end;$fn$;
create function newsroom_private.store_story_proposal(p_request uuid,p_actor uuid,p_copy jsonb)
returns boolean language plpgsql security invoker set search_path='' as $fn$
declare r newsroom_private.translation_budget_reservations%rowtype; b newsroom_private.translation_story_job_bindings%rowtype; old jsonb; key text;
begin
 if p_request is null or p_actor is null or jsonb_typeof(p_copy) is distinct from 'object' or octet_length(p_copy::text)>524288 or not(p_copy ?& array['headline','shortTitle','subheadline','summary','seoTitle','seoDescription','imageCaption','body']) or (select count(*) from jsonb_object_keys(p_copy))<>8 or jsonb_typeof(p_copy->'headline') is distinct from 'string' or length(btrim(p_copy->>'headline')) not between 1 and 300 or jsonb_typeof(p_copy->'body') is distinct from 'object' or p_copy#>>'{body,type}' is distinct from 'doc' then raise exception 'Invalid proposed copy' using errcode='22023';end if;
 foreach key in array array['shortTitle','subheadline','summary','seoTitle','seoDescription','imageCaption'] loop
  if jsonb_typeof(p_copy->key) not in('null','string') or length(p_copy->>key)>3000 then raise exception 'Invalid proposed field' using errcode='22023';end if;
 end loop;
 select * into r from newsroom_private.translation_budget_reservations where request_id=p_request;
 select * into b from newsroom_private.translation_story_job_bindings where request_id=p_request;
 if r.request_id is null or b.request_id is null or r.actor is distinct from p_actor or r.resource_kind<>'story' then raise exception 'Proposal unavailable' using errcode='42501';end if;
 perform newsroom_private.check_story_proposal_version(p_actor,r.resource_id,r.source_fingerprint,b.target_id,b.target_fingerprint,b.target_updated_at,b.link_revision);
 if not exists(select 1 from newsroom_private.translation_budget_settings where singleton and enabled) then raise exception 'Translation budget disabled' using errcode='42501';end if;
 select proposed_copy into old from newsroom_private.translation_story_proposals where request_id=p_request;
 if found then
  if old is distinct from p_copy then raise exception 'Proposal already stored' using errcode='40001';end if;
  return false;
 end if;
 insert into newsroom_private.translation_story_proposals(request_id,proposed_copy) values(p_request,p_copy);
 return true;
end;$fn$;
revoke all on function newsroom_private.check_story_proposal_version(uuid,uuid,text,uuid,text,timestamptz,integer),newsroom_private.reserve_story_proposal(uuid,uuid,uuid,text,uuid,text,timestamptz,integer,integer),newsroom_private.store_story_proposal(uuid,uuid,jsonb) from public,anon,authenticated,service_role;
commit;
