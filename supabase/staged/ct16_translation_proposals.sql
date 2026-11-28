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
-- Exact structural comparison: reject any non-text difference, protected code,
-- unsupported nodes, oversized text or excessive depth. Never replace the tree.
create function newsroom_private.proposal_body_text_changes(p_old jsonb,p_new jsonb,p_path text default '',p_depth integer default 0,p_protected boolean default false)
returns jsonb language plpgsql immutable security invoker set search_path='' as $fn$
declare typ text; child jsonb; rows jsonb:='[]'; i integer; n integer; protected boolean;
begin
 if p_depth>20 or jsonb_typeof(p_old) is distinct from 'object' or jsonb_typeof(p_new) is distinct from 'object' then return null;end if;
 typ:=p_old->>'type';
 if typ is null or typ not in('doc','paragraph','heading','text','bulletList','orderedList','listItem','blockquote','codeBlock','horizontalRule','hardBreak','image') or p_new->>'type' is distinct from typ or (p_depth=0 and typ<>'doc') or (p_depth>0 and typ='doc') then return null;end if;
 protected:=p_protected or typ='codeBlock' or (case when jsonb_typeof(p_old->'marks')='array' then exists(select 1 from jsonb_array_elements(p_old->'marks') m where m->>'type'='code') else false end);
 if typ='text' then
  if p_old-'text' is distinct from p_new-'text' or p_old ? 'content' or jsonb_typeof(p_old->'text') is distinct from 'string' or jsonb_typeof(p_new->'text') is distinct from 'string' then return null;end if;
  if p_old=p_new then return rows;end if;
  if protected or length(btrim(p_new->>'text'))=0 or length(p_new->>'text')>3000 or length(p_old->>'text')>3000 or (p_new->>'text')~'[[:cntrl:]]' or p_path='' then return null;end if;
  return jsonb_build_array(jsonb_build_object('field','body:'||p_path,'current',p_old->>'text','proposed',p_new->>'text'));
 end if;
 if p_old-'content' is distinct from p_new-'content' then return null;end if;
 if not(p_old ? 'content') and not(p_new ? 'content') then return rows;end if;
 if jsonb_typeof(p_old->'content') is distinct from 'array' or jsonb_typeof(p_new->'content') is distinct from 'array' then return null;end if;
 n:=jsonb_array_length(p_old->'content');
 if n<>jsonb_array_length(p_new->'content') or n>200 then return null;end if;
 for i in 0..n-1 loop
  child:=newsroom_private.proposal_body_text_changes(p_old->'content'->i,p_new->'content'->i,case when p_path='' then i::text else p_path||'.'||i::text end,p_depth+1,protected);
  if child is null then return null;end if;
  rows:=rows||child;
  if jsonb_array_length(rows)>100 or octet_length(rows::text)>262144 then return null;end if;
 end loop;
 return rows;
end;$fn$;
revoke all on function newsroom_private.proposal_body_text_changes(jsonb,jsonb,text,integer,boolean) from public,anon,authenticated,service_role;
-- Explicit one-time application of selected fields or compatible body text nodes.
create table newsroom_private.translation_story_proposal_applications(
 request_id uuid primary key references newsroom_private.translation_story_proposals(request_id) on delete restrict,
 actor uuid not null, fields text[] not null check(cardinality(fields) between 1 and 107),
 reason text not null check(length(btrim(reason)) between 12 and 500),
 applied_at timestamptz not null default clock_timestamp(),
 target_fingerprint text not null check(target_fingerprint~'^[a-f0-9]{64}$')
);
alter table newsroom_private.translation_story_proposal_applications enable row level security;
revoke all on newsroom_private.translation_story_proposal_applications from public,anon,authenticated,service_role;
create function newsroom_private.read_story_proposal_comparison(p_source uuid)
returns jsonb language plpgsql security definer set search_path='' as $fn$
declare a uuid:=auth.uid(); r newsroom_private.translation_budget_reservations%rowtype; b newsroom_private.translation_story_job_bindings%rowtype; p jsonb; t public.stories%rowtype; current_copy jsonb; fields jsonb:='[]'; body_rows jsonb; k text; proposed text; prior text;
begin
 if p_source is null or not coalesce(public.staff_invite_verified_identity(a),false) or not newsroom_private.publication_actor_permission(a,'newsroom.access') or not newsroom_private.publication_actor_permission(a,'story.view_all',p_source) or not newsroom_private.publication_actor_permission(a,'story.edit_all',p_source) then raise exception 'Proposal unavailable' using errcode='42501';end if;
 select res.* into r from newsroom_private.translation_budget_reservations res join newsroom_private.translation_story_proposals prop on prop.request_id=res.request_id where res.actor=a and res.resource_kind='story' and res.resource_id=p_source and not exists(select 1 from newsroom_private.translation_story_proposal_applications x where x.request_id=res.request_id) order by prop.created_at desc,res.request_id desc limit 1;
 if not found then return null;end if;
 select * into b from newsroom_private.translation_story_job_bindings where request_id=r.request_id;
 perform newsroom_private.check_story_proposal_version(a,p_source,r.source_fingerprint,b.target_id,b.target_fingerprint,b.target_updated_at,b.link_revision);
 select proposed_copy into p from newsroom_private.translation_story_proposals where request_id=r.request_id;
 select * into t from public.stories where id=b.target_id;
 current_copy:=jsonb_build_object('headline',t.headline,'shortTitle',t.short_title,'subheadline',t.subheadline,'summary',t.summary,'seoTitle',t.seo_title,'seoDescription',t.seo_description,'imageCaption',t.image_caption);
 foreach k in array array['headline','shortTitle','subheadline','summary','seoTitle','seoDescription','imageCaption'] loop
  proposed:=p->>k; prior:=current_copy->>k;
  if proposed is null or length(btrim(proposed))=0 or proposed is not distinct from prior or length(proposed)>(case when k in('headline','shortTitle','seoTitle') then 300 when k='subheadline' then 600 else 3000 end) then continue;end if;
  fields:=fields||jsonb_build_array(jsonb_build_object('field',k,'current',prior,'proposed',proposed));
 end loop;
 body_rows:=newsroom_private.proposal_body_text_changes(t.body,p->'body');
 if body_rows is not null then fields:=fields||body_rows;end if;
 return jsonb_build_object('requestId',r.request_id,'sourceId',p_source,'targetId',b.target_id,'sourceFingerprint',r.source_fingerprint,'targetFingerprint',b.target_fingerprint,'fields',fields);
end;$fn$;
create function newsroom_private.apply_story_proposal_fields(p_source uuid,p_request uuid,p_fields text[],p_reason text)
returns jsonb language plpgsql security definer set search_path='' as $fn$
declare a uuid:=auth.uid(); state jsonb; p jsonb; target uuid; k text; fp text; next_body jsonb; body_path text[]; idx text; node_change jsonb;
begin
 if p_source is null or p_request is null or p_fields is null or cardinality(p_fields) not between 1 and 107 or array_ndims(p_fields)<>1 or (select count(distinct x) from unnest(p_fields) x)<>cardinality(p_fields) or p_reason is null or length(btrim(p_reason)) not between 12 and 500 or p_reason~'[[:cntrl:]]' then raise exception 'Invalid proposal application' using errcode='22023';end if;
 perform pg_advisory_xact_lock(202611,2302);
 state:=newsroom_private.read_story_proposal_comparison(p_source);
 if state is null or state->>'requestId' is distinct from p_request::text then raise exception 'Proposal changed or already applied' using errcode='40001';end if;
 foreach k in array p_fields loop
  if not exists(select 1 from jsonb_array_elements(state->'fields') v where v->>'field'=k) then raise exception 'Unsupported or unchanged proposal field' using errcode='22023';end if;
 end loop;
 target:=(state->>'targetId')::uuid;
 select proposed_copy into p from newsroom_private.translation_story_proposals where request_id=p_request;
 select body into next_body from public.stories where id=target;
 foreach k in array p_fields loop
  if k like 'body:%' then
   body_path:='{}'::text[];
   foreach idx in array string_to_array(substr(k,6),'.') loop
    body_path:=body_path||array['content',idx];
   end loop;
   body_path:=body_path||array['text'];
   select value into node_change from jsonb_array_elements(state->'fields') where value->>'field'=k;
   if next_body#>>body_path is distinct from node_change->>'current' then raise exception 'Body text changed' using errcode='40001';end if;
   next_body:=jsonb_set(next_body,body_path,to_jsonb(node_change->>'proposed'),false);
  end if;
 end loop;
 -- Only selected validated text is copied; existing structure and marks retained.
 update public.stories set
 headline=case when 'headline'=any(p_fields) then p->>'headline' else headline end,
 short_title=case when 'shortTitle'=any(p_fields) then p->>'shortTitle' else short_title end,
 subheadline=case when 'subheadline'=any(p_fields) then p->>'subheadline' else subheadline end,
 summary=case when 'summary'=any(p_fields) then p->>'summary' else summary end,
 seo_title=case when 'seoTitle'=any(p_fields) then p->>'seoTitle' else seo_title end,
 seo_description=case when 'seoDescription'=any(p_fields) then p->>'seoDescription' else seo_description end,
 image_caption=case when 'imageCaption'=any(p_fields) then p->>'imageCaption' else image_caption end,
 body=next_body,updated_by=a,updated_at=clock_timestamp() where id=target and status='draft';
 if not found then raise exception 'Target draft changed' using errcode='40001';end if;
 fp:=newsroom_private.translation_source_fingerprint(target);
 insert into newsroom_private.translation_story_proposal_applications(request_id,actor,fields,reason,target_fingerprint) values(p_request,a,p_fields,btrim(p_reason),fp);
 return jsonb_build_object('applied',true,'targetId',target);
end;$fn$;
create function public.staff_read_story_proposal_comparison(p_source uuid)
returns jsonb language sql security invoker set search_path='' RETURN newsroom_private.read_story_proposal_comparison(p_source);
create function public.staff_apply_story_proposal_fields(p_source uuid,p_request uuid,p_fields text[],p_reason text)
returns jsonb language sql security invoker set search_path='' RETURN newsroom_private.apply_story_proposal_fields(p_source,p_request,p_fields,p_reason);
revoke all on function newsroom_private.read_story_proposal_comparison(uuid),newsroom_private.apply_story_proposal_fields(uuid,uuid,text[],text),public.staff_read_story_proposal_comparison(uuid),public.staff_apply_story_proposal_fields(uuid,uuid,text[],text) from public,anon,authenticated,service_role;
grant execute on function newsroom_private.read_story_proposal_comparison(uuid),newsroom_private.apply_story_proposal_fields(uuid,uuid,text[],text),public.staff_read_story_proposal_comparison(uuid),public.staff_apply_story_proposal_fields(uuid,uuid,text[],text) to authenticated;
commit;
