-- CT18 candidate; do not apply to hosted database before rehearsal/adoption.
alter type public.staff_capability_key add value 'poll.publish_own_without_review';
begin;
alter table newsroom_private.poll_settings add column bypass_enabled boolean not null default false;
alter table newsroom_private.poll_events add column reason text;
alter table newsroom_private.poll_events add constraint ct18_poll_bypass_reason check(action<>'publish_without_review' or (reason is not null and char_length(btrim(reason)) between 12 and 1000 and reason !~ '[[:cntrl:]]'));
create index ct18_pending_polls on newsroom_private.polls(updated_at desc,id) where status='in_review';
-- No default role grants. The existing owner-only, expiring, audited override
-- path can delegate own-poll bypass; arbitrary scope/preset grants cannot.
create function newsroom_private.can_bypass_own_poll(p newsroom_private.polls)
returns boolean language sql stable security invoker set search_path=''
as $fn$
 select coalesce((select bypass_enabled from newsroom_private.poll_settings where singleton),false)
 and newsroom_private.poll_staff_allowed('poll.publish')
 and newsroom_private.poll_staff_allowed('poll.edit')
 and p.creator=auth.uid() and p.last_editor=auth.uid()
 and p.status in ('draft','in_review') and p.closes_at>statement_timestamp()
 and exists(select 1 from public.staff_memberships m where m.auth_user_id=auth.uid() and m.status='active'
 and (m.expires_at is null or m.expires_at>statement_timestamp())
 and not exists(select 1 from public.staff_capability_overrides o where o.membership_id=m.id and o.capability_key::text='poll.publish_own_without_review'
 and o.effect='deny' and (o.expires_at is null or o.expires_at>statement_timestamp()))
 and (exists(select 1 from public.staff_member_roles mr join public.staff_role_presets pr on pr.id=mr.role_preset_id where mr.membership_id=m.id and pr.role_key='owner' and mr.expires_at is null and m.expires_at is null and m.member_type='employee')
 or exists(select 1 from public.staff_capability_overrides o where o.membership_id=m.id and o.capability_key::text='poll.publish_own_without_review' and o.effect='allow' and o.scope='own' and o.expires_at>statement_timestamp())))
$fn$;
revoke all on function newsroom_private.can_bypass_own_poll(newsroom_private.polls) from public,anon,authenticated,service_role;
create function newsroom_private.read_poll_workspace(p_page integer,p_review_only boolean)
returns jsonb language plpgsql stable security definer set search_path='' set timezone='UTC' as $fn$
declare items jsonb; ids jsonb; more boolean;
begin
 if not newsroom_private.poll_staff_allowed('poll.view_manage') then raise exception 'Poll access denied' using errcode='42501';end if;
 if p_page is null or p_page not between 0 and 100 or p_review_only is null then raise exception 'Invalid page' using errcode='22023';end if;
 with rows as materialized(select p.id,p.updated_at from newsroom_private.polls p where not p_review_only or p.status='in_review' order by p.updated_at desc,p.id limit 21 offset p_page*20),
 numbered as(select r.*,row_number() over(order by updated_at desc,id) rn from rows r)
 select coalesce(jsonb_agg(newsroom_private.staff_poll_projection(p) order by r.rn) filter(where r.rn<=20),'[]'::jsonb),
 coalesce(jsonb_agg(p.id order by r.rn) filter(where r.rn<=20 and newsroom_private.can_bypass_own_poll(p)),'[]'::jsonb),
 count(*)>20 and p_page<100 into items,ids,more from numbered r join newsroom_private.polls p on p.id=r.id;
 return jsonb_build_object('page',jsonb_build_object('items',items,'hasMore',more,'canEdit',newsroom_private.poll_staff_allowed('poll.edit'),'canPublish',newsroom_private.poll_staff_allowed('poll.publish'),'canManageResults',newsroom_private.poll_staff_allowed('poll.manage_results')),'bypassIds',ids);
end;$fn$;
create function newsroom_private.publish_poll_without_review(p_id uuid,p_version integer,p_reason text)
returns jsonb language plpgsql security definer set search_path='' set timezone='UTC' as $fn$
declare p newsroom_private.polls%rowtype; actor uuid:=auth.uid();
begin
 if p_id is null or p_version is null or p_version<1 or p_reason is null or char_length(btrim(p_reason)) not between 12 and 1000 or p_reason~'[[:cntrl:]]' then raise exception 'Invalid exception' using errcode='22023';end if;
 perform pg_advisory_xact_lock(202611,2302);
 if not newsroom_private.poll_staff_allowed('poll.publish') or not newsroom_private.poll_staff_allowed('poll.edit') then raise exception 'Poll unavailable' using errcode='42501';end if;
 select * into p from newsroom_private.polls where id=p_id for update;
 if not found or not newsroom_private.can_bypass_own_poll(p) then raise exception 'Poll exception unavailable' using errcode='42501';end if;
 if p.version<>p_version then raise exception 'Poll changed' using errcode='40001';end if;
 if p.closes_at<=clock_timestamp() then raise exception 'Poll closed' using errcode='40001';end if;
 update newsroom_private.polls set status='published',reviewer=null,version=version+1,updated_at=clock_timestamp() where id=p.id returning * into p;
 insert into newsroom_private.poll_events(poll_id,actor,action,version,reason) values(p.id,actor,'publish_without_review',p.version,btrim(p_reason));
 return newsroom_private.staff_poll_projection(p);
end;$fn$;
create function public.staff_read_poll_workspace(p_page integer,p_review_only boolean) returns jsonb language sql stable security invoker set search_path='' as $fn$ select newsroom_private.read_poll_workspace(p_page,p_review_only) $fn$;
create function public.staff_publish_poll_without_review(p_id uuid,p_version integer,p_reason text) returns jsonb language sql security invoker set search_path='' as $fn$ select newsroom_private.publish_poll_without_review(p_id,p_version,p_reason) $fn$;
revoke all on function newsroom_private.read_poll_workspace(integer,boolean),newsroom_private.publish_poll_without_review(uuid,integer,text),public.staff_read_poll_workspace(integer,boolean),public.staff_publish_poll_without_review(uuid,integer,text) from public,anon,authenticated,service_role;
grant execute on function newsroom_private.read_poll_workspace(integer,boolean),newsroom_private.publish_poll_without_review(uuid,integer,text),public.staff_read_poll_workspace(integer,boolean),public.staff_publish_poll_without_review(uuid,integer,text) to authenticated;
-- Owner-managed editorial workflow switches. These settings do not change
-- role membership, underlying grants, provider execution, polling or delivery.
alter table newsroom_private.poll_settings add column controls_revision integer not null default 0 check(controls_revision>=0);
create table newsroom_private.owner_editorial_control_events(
 revision integer primary key check(revision>0),actor uuid not null,reason text not null check(char_length(btrim(reason)) between 12 and 1000),
 before_state jsonb not null,after_state jsonb not null,occurred_at timestamptz not null default clock_timestamp()
);
alter table newsroom_private.owner_editorial_control_events enable row level security;
revoke all on newsroom_private.owner_editorial_control_events from public,anon,authenticated,service_role;
create function newsroom_private.owner_editorial_controls_allowed()
returns boolean language sql stable security invoker set search_path='' as $fn$
 select coalesce(public.staff_invite_verified_identity(auth.uid()),false)
 and newsroom_private.publication_actor_permission(auth.uid(),'newsroom.access')
 and newsroom_private.publication_actor_permission(auth.uid(),'team.manage_overrides')
 and exists(select 1 from public.staff_memberships m join public.staff_member_roles mr on mr.membership_id=m.id join public.staff_role_presets p on p.id=mr.role_preset_id
 where m.auth_user_id=auth.uid() and m.status='active' and m.member_type='employee' and m.expires_at is null and mr.expires_at is null and p.role_key='owner')
$fn$;
revoke all on function newsroom_private.owner_editorial_controls_allowed() from public,anon,authenticated,service_role;
create function newsroom_private.read_owner_editorial_controls()
returns jsonb language plpgsql stable security definer set search_path='' as $fn$
declare result jsonb;
begin
 if not newsroom_private.owner_editorial_controls_allowed() then raise exception 'Owner access required' using errcode='42501';end if;
 select jsonb_build_object('revision',p.controls_revision,'editorialEnabled',e.enabled,'pollBypassEnabled',p.bypass_enabled)
 into strict result from newsroom_private.poll_settings p cross join newsroom_private.editorial_privilege_settings e where p.singleton and e.id;
 return result;
end;$fn$;
create function newsroom_private.save_owner_editorial_controls(p_expected integer,p_editorial boolean,p_poll boolean,p_reason text)
returns jsonb language plpgsql security definer set search_path='' as $fn$
declare prev jsonb; next_state jsonb;
begin
 if p_expected is null or p_expected not between 0 and 2147483646 or p_editorial is null or p_poll is null or p_reason is null or char_length(btrim(p_reason)) not between 12 and 1000 or p_reason~'[[:cntrl:]]' then raise exception 'Invalid settings' using errcode='22023';end if;
 perform pg_advisory_xact_lock(202611,2302);
 if not newsroom_private.owner_editorial_controls_allowed() then raise exception 'Owner access required' using errcode='42501';end if;
 perform 1 from newsroom_private.poll_settings where singleton for update;
 perform 1 from newsroom_private.editorial_privilege_settings where id for update;
 prev:=newsroom_private.read_owner_editorial_controls();
 if (prev->>'revision')::integer<>p_expected then raise exception 'Settings changed' using errcode='40001';end if;
 if (prev->>'editorialEnabled')::boolean=p_editorial and (prev->>'pollBypassEnabled')::boolean=p_poll then raise exception 'No settings change' using errcode='22023';end if;
 update newsroom_private.editorial_privilege_settings set enabled=p_editorial where id;
 update newsroom_private.poll_settings set bypass_enabled=p_poll,controls_revision=controls_revision+1 where singleton;
 next_state:=newsroom_private.read_owner_editorial_controls();
 insert into newsroom_private.owner_editorial_control_events(revision,actor,reason,before_state,after_state) values(p_expected+1,auth.uid(),btrim(p_reason),prev,next_state);
 return next_state;
end;$fn$;
create function public.staff_read_owner_editorial_controls() returns jsonb language sql stable security invoker set search_path='' as $fn$ select newsroom_private.read_owner_editorial_controls() $fn$;
create function public.staff_save_owner_editorial_controls(p_expected integer,p_editorial boolean,p_poll boolean,p_reason text) returns jsonb language sql security invoker set search_path='' as $fn$ select newsroom_private.save_owner_editorial_controls(p_expected,p_editorial,p_poll,p_reason) $fn$;
revoke all on function newsroom_private.read_owner_editorial_controls(),newsroom_private.save_owner_editorial_controls(integer,boolean,boolean,text),public.staff_read_owner_editorial_controls(),public.staff_save_owner_editorial_controls(integer,boolean,boolean,text) from public,anon,authenticated,service_role;
grant execute on function newsroom_private.read_owner_editorial_controls(),newsroom_private.save_owner_editorial_controls(integer,boolean,boolean,text),public.staff_read_owner_editorial_controls(),public.staff_save_owner_editorial_controls(integer,boolean,boolean,text) to authenticated;
commit;
