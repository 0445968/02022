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
-- One-time application audit for an existing unpublished working revision.
create table newsroom_private.translation_revision_proposal_applications(
 request_id uuid primary key references newsroom_private.translation_revision_proposals(request_id) on delete restrict,
 actor uuid not null, fields text[] not null check(cardinality(fields) between 1 and 107),
 reason text not null check(length(btrim(reason)) between 12 and 500),
 applied_at timestamptz not null default clock_timestamp(),
 revision_fingerprint text not null check(revision_fingerprint~'^[a-f0-9]{64}$')
);
alter table newsroom_private.translation_revision_proposal_applications enable row level security;
revoke all on newsroom_private.translation_revision_proposal_applications from public,anon,authenticated,service_role;
create function newsroom_private.read_revision_proposal_comparison(p_source uuid)
returns jsonb language plpgsql security definer set search_path='' as $fn$
declare a uuid:=auth.uid(); r newsroom_private.translation_budget_reservations%rowtype; b newsroom_private.translation_revision_job_bindings%rowtype; p jsonb; w public.story_revisions%rowtype; ver jsonb; current_copy jsonb; fields jsonb:='[]'; body_rows jsonb; k text; proposed text; prior text;
begin
 if p_source is null or not coalesce(public.staff_invite_verified_identity(a),false) or not newsroom_private.publication_actor_permission(a,'newsroom.access') or not newsroom_private.publication_actor_permission(a,'story.view_all',p_source) or not newsroom_private.publication_actor_permission(a,'story.edit_all',p_source) then raise exception 'Revision proposal unavailable' using errcode='42501';end if;
 select res.* into r from newsroom_private.translation_budget_reservations res join newsroom_private.translation_revision_proposals prop on prop.request_id=res.request_id where res.actor=a and res.resource_kind='story' and res.resource_id=p_source and not exists(select 1 from newsroom_private.translation_revision_proposal_applications x where x.request_id=res.request_id) order by prop.created_at desc,res.request_id desc limit 1;
 if not found then return null;end if;
 select * into b from newsroom_private.translation_revision_job_bindings where request_id=r.request_id;
 ver:=newsroom_private.translation_revision_version(a,p_source,r.source_fingerprint);
 if ver is distinct from jsonb_build_object('targetId',b.target_id,'revisionId',b.revision_id,'linkRevision',b.link_revision,'liveFingerprint',b.live_fingerprint,'revisionFingerprint',b.revision_fingerprint) then raise exception 'Working revision changed' using errcode='40001';end if;
 select proposed_copy into p from newsroom_private.translation_revision_proposals where request_id=r.request_id;
 select * into w from public.story_revisions where id=b.revision_id;
 current_copy:=jsonb_build_object('headline',w.headline,'shortTitle',w.short_title,'subheadline',w.subheadline,'summary',w.summary,'seoTitle',w.seo_title,'seoDescription',w.seo_description,'imageCaption',w.image_caption);
 foreach k in array array['headline','shortTitle','subheadline','summary','seoTitle','seoDescription','imageCaption'] loop
  proposed:=p->>k;prior:=current_copy->>k;
  if proposed is null or length(btrim(proposed))=0 or proposed is not distinct from prior or length(proposed)>(case when k in('headline','shortTitle','seoTitle') then 300 when k='subheadline' then 600 else 3000 end) then continue;end if;
  fields:=fields||jsonb_build_array(jsonb_build_object('field',k,'current',prior,'proposed',proposed));
 end loop;
 body_rows:=newsroom_private.proposal_body_text_changes(w.body,p->'body');
 if body_rows is not null then fields:=fields||body_rows;end if;
 return jsonb_build_object('requestId',r.request_id,'sourceId',p_source,'targetId',b.target_id,'sourceFingerprint',r.source_fingerprint,'targetFingerprint',b.revision_fingerprint,'fields',fields);
end;$fn$;
create function newsroom_private.apply_revision_proposal_fields(p_source uuid,p_request uuid,p_fields text[],p_reason text)
returns jsonb language plpgsql security definer set search_path='' set timezone='UTC' as $fn$
declare a uuid:=auth.uid(); state jsonb; p jsonb; b newsroom_private.translation_revision_job_bindings%rowtype; k text; fp text; next_body jsonb; body_path text[]; idx text; node_change jsonb;
begin
 if p_source is null or p_request is null or p_fields is null or cardinality(p_fields) not between 1 and 107 or array_ndims(p_fields)<>1 or (select count(distinct x) from unnest(p_fields) x)<>cardinality(p_fields) or p_reason is null or length(btrim(p_reason)) not between 12 and 500 or p_reason~'[[:cntrl:]]' then raise exception 'Invalid revision proposal application' using errcode='22023';end if;
 perform pg_advisory_xact_lock(202611,2302);
 state:=newsroom_private.read_revision_proposal_comparison(p_source);
 if state is null or state->>'requestId' is distinct from p_request::text then raise exception 'Revision proposal changed or already applied' using errcode='40001';end if;
 foreach k in array p_fields loop
  if not exists(select 1 from jsonb_array_elements(state->'fields') v where v->>'field'=k) then raise exception 'Unsupported or unchanged revision field' using errcode='22023';end if;
 end loop;
 select * into b from newsroom_private.translation_revision_job_bindings where request_id=p_request;
 select proposed_copy into p from newsroom_private.translation_revision_proposals where request_id=p_request;
 select body into next_body from public.story_revisions where id=b.revision_id;
 foreach k in array p_fields loop
  if k like 'body:%' then
   body_path:='{}'::text[];
   foreach idx in array string_to_array(substr(k,6),'.') loop
    body_path:=body_path||array['content',idx];
   end loop;
   body_path:=body_path||array['text'];
   select value into node_change from jsonb_array_elements(state->'fields') where value->>'field'=k;
   if next_body#>>body_path is distinct from node_change->>'current' then raise exception 'Working body changed' using errcode='40001';end if;
   next_body:=jsonb_set(next_body,body_path,to_jsonb(node_change->>'proposed'),false);
  end if;
 end loop;
 -- No mutation of public.stories, revision identity, status or access.
 update public.story_revisions set
 headline=case when 'headline'=any(p_fields) then p->>'headline' else headline end,
 short_title=case when 'shortTitle'=any(p_fields) then p->>'shortTitle' else short_title end,
 subheadline=case when 'subheadline'=any(p_fields) then p->>'subheadline' else subheadline end,
 summary=case when 'summary'=any(p_fields) then p->>'summary' else summary end,
 seo_title=case when 'seoTitle'=any(p_fields) then p->>'seoTitle' else seo_title end,
 seo_description=case when 'seoDescription'=any(p_fields) then p->>'seoDescription' else seo_description end,
 image_caption=case when 'imageCaption'=any(p_fields) then p->>'imageCaption' else image_caption end,
 body=next_body,updated_by=a,updated_at=clock_timestamp() where id=b.revision_id and story_id=b.target_id and status='draft';
 if not found then raise exception 'Working revision changed' using errcode='40001';end if;
 select encode(sha256(convert_to(to_jsonb(w)::text,'UTF8')),'hex') into fp from public.story_revisions w where id=b.revision_id;
 insert into newsroom_private.translation_revision_proposal_applications(request_id,actor,fields,reason,revision_fingerprint) values(p_request,a,p_fields,btrim(p_reason),fp);
 return jsonb_build_object('applied',true,'targetId',b.target_id);
end;$fn$;
create function public.staff_read_revision_proposal_comparison(p_source uuid)
returns jsonb language sql security invoker set search_path='' RETURN newsroom_private.read_revision_proposal_comparison(p_source);
create function public.staff_apply_revision_proposal_fields(p_source uuid,p_request uuid,p_fields text[],p_reason text)
returns jsonb language sql security invoker set search_path='' RETURN newsroom_private.apply_revision_proposal_fields(p_source,p_request,p_fields,p_reason);
revoke all on function newsroom_private.read_revision_proposal_comparison(uuid),newsroom_private.apply_revision_proposal_fields(uuid,uuid,text[],text),public.staff_read_revision_proposal_comparison(uuid),public.staff_apply_revision_proposal_fields(uuid,uuid,text[],text) from public,anon,authenticated,service_role;
grant execute on function newsroom_private.read_revision_proposal_comparison(uuid),newsroom_private.apply_revision_proposal_fields(uuid,uuid,text[],text),public.staff_read_revision_proposal_comparison(uuid),public.staff_apply_revision_proposal_fields(uuid,uuid,text[],text) to authenticated;
commit;
