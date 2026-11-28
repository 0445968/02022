-- Candidate 54. Private version-bound poll proposals; never changes ballots or publishes.
begin;
create table newsroom_private.translation_poll_job_bindings(
 request_id uuid primary key references newsroom_private.translation_budget_reservations(request_id) on delete restrict,
 poll_id uuid not null references newsroom_private.polls(id) on delete restrict,
 target_version text not null check(target_version~'^[a-f0-9]{64}$')
);
create table newsroom_private.translation_poll_proposals(
 request_id uuid primary key references newsroom_private.translation_poll_job_bindings(request_id) on delete restrict,
 proposed_copy jsonb not null check(jsonb_typeof(proposed_copy)='object' and octet_length(proposed_copy::text)<=16384),
 created_at timestamptz not null default clock_timestamp()
);
create table newsroom_private.translation_poll_proposal_applications(
 request_id uuid primary key references newsroom_private.translation_poll_proposals(request_id) on delete restrict,
 actor uuid not null, revision integer not null check(revision>0),
 reason text not null check(length(btrim(reason)) between 12 and 500),
 applied_at timestamptz not null default clock_timestamp()
);
alter table newsroom_private.translation_poll_job_bindings enable row level security;
alter table newsroom_private.translation_poll_proposals enable row level security;
alter table newsroom_private.translation_poll_proposal_applications enable row level security;
revoke all on newsroom_private.translation_poll_job_bindings,newsroom_private.translation_poll_proposals,newsroom_private.translation_poll_proposal_applications from public,anon,authenticated,service_role;
create function newsroom_private.poll_proposal_version(p_actor uuid,p_id uuid,p_fp text)
returns text language plpgsql security invoker set search_path='' set timezone='UTC' as $fn$
declare p newsroom_private.polls%rowtype;t newsroom_private.poll_translations%rowtype;v jsonb;
begin
 if p_actor is null or p_id is null or p_fp is null or p_fp!~'^[a-f0-9]{64}$' then raise exception 'Invalid poll proposal' using errcode='22023';end if;
 perform pg_advisory_xact_lock(202611,2302);
 if not coalesce(public.staff_invite_verified_identity(p_actor),false) or not newsroom_private.publication_actor_permission(p_actor,'newsroom.access') or not newsroom_private.publication_actor_permission(p_actor,'poll.view_manage') or not newsroom_private.publication_actor_permission(p_actor,'poll.edit') then raise exception 'Poll proposal unavailable' using errcode='42501';end if;
 select * into p from newsroom_private.polls where id=p_id for update;
 if not found or p.status<>'published' then raise exception 'Published original required' using errcode='42501';end if;
 if newsroom_private.poll_source_fingerprint(p) is distinct from p_fp then raise exception 'Poll source changed' using errcode='40001';end if;
 select * into t from newsroom_private.poll_translations where poll_id=p_id for update;
 if found then
  if t.status not in ('draft','published') then raise exception 'Withdraw review first' using errcode='40001';end if;
  v:=to_jsonb(t);
 else v:='null'::jsonb;end if;
 return encode(sha256(convert_to(v::text,'UTF8')),'hex');
end;$fn$;
create function newsroom_private.reserve_poll_proposal(p_request uuid,p_actor uuid,p_id uuid,p_fp text,p_version text,p_characters integer)
returns jsonb language plpgsql security invoker set search_path='' as $fn$
declare v text;result jsonb;b newsroom_private.translation_poll_job_bindings%rowtype;
begin
 v:=newsroom_private.poll_proposal_version(p_actor,p_id,p_fp);
 if v is distinct from p_version then raise exception 'Poll translation changed' using errcode='40001';end if;
 result:=newsroom_private.reserve_translation_budget(p_request,p_actor,'poll',p_id,p_fp,p_characters);
 if result->>'reserved'='true' then
  insert into newsroom_private.translation_poll_job_bindings values(p_request,p_id,v);
 else
  select * into b from newsroom_private.translation_poll_job_bindings where request_id=p_request;
  if not found or b.poll_id is distinct from p_id or b.target_version is distinct from v then raise exception 'Poll reservation conflict' using errcode='40001';end if;
 end if;
 return result;
end;$fn$;
create function newsroom_private.store_poll_proposal(p_request uuid,p_actor uuid,p_copy jsonb)
returns boolean language plpgsql security invoker set search_path='' as $fn$
declare r newsroom_private.translation_budget_reservations%rowtype;b newsroom_private.translation_poll_job_bindings%rowtype;old jsonb;q text;opts text[];n integer;
begin
 select * into r from newsroom_private.translation_budget_reservations where request_id=p_request;
 select * into b from newsroom_private.translation_poll_job_bindings where request_id=p_request;
 if r.request_id is null or b.request_id is null or p_actor is null or r.actor is distinct from p_actor or r.resource_kind<>'poll' or r.resource_id is distinct from b.poll_id then raise exception 'Poll proposal unavailable' using errcode='42501';end if;
 if newsroom_private.poll_proposal_version(p_actor,b.poll_id,r.source_fingerprint) is distinct from b.target_version then raise exception 'Poll translation changed' using errcode='40001';end if;
 if not exists(select 1 from newsroom_private.translation_budget_settings where singleton and enabled) then raise exception 'Translation budget disabled' using errcode='42501';end if;
 if jsonb_typeof(p_copy) is distinct from 'object' or octet_length(p_copy::text)>16384 or not(p_copy?&array['question','options']) or (select count(*) from jsonb_object_keys(p_copy))<>2 or jsonb_typeof(p_copy->'question') is distinct from 'string' or jsonb_typeof(p_copy->'options') is distinct from 'array' then raise exception 'Invalid poll proposal copy' using errcode='22023';end if;
 select cardinality(options) into n from newsroom_private.polls where id=b.poll_id;
 if jsonb_array_length(p_copy->'options')<>n or exists(select 1 from jsonb_array_elements(p_copy->'options') x where jsonb_typeof(x) is distinct from 'string') then raise exception 'Original option positions required' using errcode='22023';end if;
 q:=btrim(p_copy->>'question');select array_agg(btrim(x.value) order by x.n) into opts from jsonb_array_elements_text(p_copy->'options') with ordinality x(value,n);
 if length(q) not between 3 and 240 or q~'[[:cntrl:]]' or exists(select 1 from unnest(opts) x where length(x) not between 1 and 120 or x~'[[:cntrl:]]') or (select count(distinct lower(x)) from unnest(opts) x)<>n then raise exception 'Invalid poll proposal labels' using errcode='22023';end if;
 p_copy:=jsonb_build_object('question',q,'options',opts);
 select proposed_copy into old from newsroom_private.translation_poll_proposals where request_id=p_request;
 if found then
  if old is distinct from p_copy then raise exception 'Poll proposal already stored' using errcode='40001';end if;
  return false;
 end if;
 insert into newsroom_private.translation_poll_proposals(request_id,proposed_copy) values(p_request,p_copy);
 return true;
end;$fn$;
create function newsroom_private.read_poll_proposal(p_id uuid)
returns jsonb language plpgsql security definer set search_path='' as $fn$
declare a uuid:=auth.uid();r newsroom_private.translation_budget_reservations%rowtype;b newsroom_private.translation_poll_job_bindings%rowtype;c jsonb;s jsonb;
begin
 if p_id is null or not coalesce(public.staff_invite_verified_identity(a),false) or not newsroom_private.publication_actor_permission(a,'newsroom.access') or not newsroom_private.publication_actor_permission(a,'poll.view_manage') or not newsroom_private.publication_actor_permission(a,'poll.edit') then raise exception 'Poll proposal unavailable' using errcode='42501';end if;
 select res.* into r from newsroom_private.translation_budget_reservations res join newsroom_private.translation_poll_proposals p on p.request_id=res.request_id where res.actor=a and res.resource_kind='poll' and res.resource_id=p_id and not exists(select 1 from newsroom_private.translation_poll_proposal_applications x where x.request_id=res.request_id) order by p.created_at desc,res.request_id desc limit 1;
 if not found then return null;end if;
 select * into b from newsroom_private.translation_poll_job_bindings where request_id=r.request_id;
 if newsroom_private.poll_proposal_version(a,p_id,r.source_fingerprint) is distinct from b.target_version then raise exception 'Poll translation changed' using errcode='40001';end if;
 select proposed_copy into c from newsroom_private.translation_poll_proposals where request_id=r.request_id;
 s:=newsroom_private.read_poll_translation(p_id);
 return jsonb_build_object('pollId',p_id,'requestId',r.request_id,'sourceFingerprint',r.source_fingerprint,'revision',(s->>'revision')::integer,'copy',c);
end;$fn$;
create function newsroom_private.apply_poll_proposal(p_id uuid,p_request uuid,p_reason text)
returns jsonb language plpgsql security definer set search_path='' as $fn$
declare a uuid:=auth.uid();s jsonb;result jsonb;
begin
 if p_id is null or p_request is null or p_reason is null or length(btrim(p_reason)) not between 12 and 500 or p_reason~'[[:cntrl:]]' then raise exception 'Invalid poll proposal application' using errcode='22023';end if;
 perform pg_advisory_xact_lock(202611,2302);
 s:=newsroom_private.read_poll_proposal(p_id);
 if s is null or s->>'requestId' is distinct from p_request::text then raise exception 'Poll proposal changed or applied' using errcode='40001';end if;
 -- Reuse audited save only; no publishing, new poll, option index or vote changes.
 result:=newsroom_private.change_poll_translation(p_id,(s->>'revision')::integer,s->>'sourceFingerprint','save',s->'copy',p_reason);
 insert into newsroom_private.translation_poll_proposal_applications(request_id,actor,revision,reason) values(p_request,a,(result->>'revision')::integer,btrim(p_reason));
 return result;
end;$fn$;
create function public.staff_read_poll_proposal(p_id uuid) returns jsonb language sql security invoker set search_path='' RETURN newsroom_private.read_poll_proposal(p_id);
create function public.staff_apply_poll_proposal(p_id uuid,p_request uuid,p_reason text) returns jsonb language sql security invoker set search_path='' RETURN newsroom_private.apply_poll_proposal(p_id,p_request,p_reason);
revoke all on function newsroom_private.poll_proposal_version(uuid,uuid,text),newsroom_private.reserve_poll_proposal(uuid,uuid,uuid,text,text,integer),newsroom_private.store_poll_proposal(uuid,uuid,jsonb),newsroom_private.read_poll_proposal(uuid),newsroom_private.apply_poll_proposal(uuid,uuid,text),public.staff_read_poll_proposal(uuid),public.staff_apply_poll_proposal(uuid,uuid,text) from public,anon,authenticated,service_role;
grant execute on function newsroom_private.read_poll_proposal(uuid),newsroom_private.apply_poll_proposal(uuid,uuid,text),public.staff_read_poll_proposal(uuid),public.staff_apply_poll_proposal(uuid,uuid,text) to authenticated;
commit;
