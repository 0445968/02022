-- Disposable cumulative rehearsal only.
\set ON_ERROR_STOP on
do $fn$begin
 if (select bypass_enabled from newsroom_private.poll_settings where singleton) or (select public_enabled from newsroom_private.poll_settings where singleton) or has_function_privilege('anon','public.staff_publish_poll_without_review(uuid,integer,text)','EXECUTE') or has_function_privilege('authenticated','newsroom_private.can_bypass_own_poll(newsroom_private.polls)','EXECUTE') or has_table_privilege('authenticated','newsroom_private.poll_events','INSERT') then raise exception 'Unsafe poll bypass defaults';end if;
end;$fn$;
begin;
insert into public.staff_memberships(id,auth_user_id,status,member_type,activated_at) values
 ('c1800000-0000-4000-8000-000000000001','a1500000-0000-4000-8000-000000000001','active','employee',now()),
 ('c1800000-0000-4000-8000-000000000002','a1500000-0000-4000-8000-000000000002','active','employee',now());
insert into public.staff_member_roles(membership_id,role_preset_id)
 select 'c1800000-0000-4000-8000-000000000001'::uuid,id from public.staff_role_presets where role_key='managing_editor'
 union all select 'c1800000-0000-4000-8000-000000000002'::uuid,id from public.staff_role_presets where role_key='managing_editor';
insert into public.staff_role_capabilities(role_preset_id,capability_key,scope)
 select id,k::public.staff_capability_key,'all' from public.staff_role_presets cross join unnest(array['newsroom.access','poll.view_manage','poll.edit','poll.publish']) k where role_key='managing_editor' on conflict do nothing;
insert into public.staff_capability_overrides(membership_id,capability_key,effect,scope,reason,granted_by,expires_at)
 values('c1800000-0000-4000-8000-000000000001','poll.publish_own_without_review','allow','own','Disposable delegation fixture','a1500000-0000-4000-8000-000000000002',now()+interval '2 days');
set local role authenticated;
set local request.jwt.claim.sub='a1500000-0000-4000-8000-000000000001';
do $fn$declare copy jsonb; p jsonb; aid uuid;begin
 copy:=jsonb_build_object('language','en','question','CT18 fixture poll','options',jsonb_build_array('Yes','No'),'opensAt',to_char(now()-interval '1 hour','YYYY-MM-DD"T"HH24:MI:SS"Z"'),'closesAt',to_char(now()+interval '1 day','YYYY-MM-DD"T"HH24:MI:SS"Z"'),'cap',5);
 p:=public.staff_change_poll('create',null,null,copy);aid:=(p->>'id')::uuid;perform set_config('test.ct18_poll',aid::text,true);
 begin perform public.staff_publish_poll_without_review(aid,1,'Bypass remains disabled');raise exception 'Disabled bypass accepted';exception when insufficient_privilege then null;end;
 p:=public.staff_change_poll('submit',aid,1,null);
 if not exists(select 1 from jsonb_array_elements(public.staff_read_poll_workspace(0,true)#>'{page,items}') v where v->>'id'=aid::text) then raise exception 'Filtered queue missing item';end if;
 begin perform public.staff_change_poll('approve',aid,2,null);raise exception 'Ordinary self review accepted';exception when insufficient_privilege then null;end;
end;$fn$;
do $fn$declare iid uuid:=current_setting('test.ct18_poll')::uuid; q jsonb; a jsonb; b jsonb;begin
 q:=public.staff_read_action_notification_receipts(jsonb_build_array(jsonb_build_object('source','polls','id',iid)));
 if jsonb_array_length(q)<>1 or q->0->>'revision'<>'2' or q->0->>'readAt' is not null then raise exception 'Initial receipt missing';end if;
 if (public.staff_count_action_notifications(array['polls'])->>'polls')::integer<1 then raise exception 'Unread poll not counted';end if;
 perform set_config('test.ct18_unread_before',public.staff_count_action_notifications(array['polls'])->>'polls',true);
 a:=public.staff_mark_action_notification_read('polls',iid,2);
 b:=public.staff_mark_action_notification_read('polls',iid,2);
 if not exists(select 1 from jsonb_array_elements(public.staff_read_action_notification_history(array['polls'],0)) v where v->>'id'=iid::text and v->>'revision'='2') then raise exception 'Acknowledgement history missing';end if;
 if (public.staff_count_action_notifications(array['polls'])->>'polls')::integer<>current_setting('test.ct18_unread_before')::integer-1 then raise exception 'Unread count not decremented exactly once';end if;
 if a<>b or a->>'readAt' is null then raise exception 'Non-idempotent acknowledgement';end if;
 begin perform public.staff_mark_action_notification_read('polls',iid,1);raise exception 'Stale acknowledgement accepted';exception when serialization_failure then null;end;
end;$fn$;
set local request.jwt.claim.sub='a1500000-0000-4000-8000-000000000002';
do $fn$declare iid uuid:=current_setting('test.ct18_poll')::uuid; q jsonb;begin
 q:=public.staff_read_action_notification_receipts(jsonb_build_array(jsonb_build_object('source','polls','id',iid)));
 if jsonb_array_length(q)<>1 or q->0->>'readAt' is not null then raise exception 'Receipt leaked across users';end if;
end;$fn$;
reset role;
update newsroom_private.poll_settings set bypass_enabled=true where singleton;
set local role authenticated;
set local request.jwt.claim.sub='a1500000-0000-4000-8000-000000000002';
do $fn$begin
 begin perform public.staff_publish_poll_without_review(current_setting('test.ct18_poll')::uuid,2,'Another person cannot bypass');raise exception 'Foreign bypass accepted';exception when insufficient_privilege then null;end;
end;$fn$;
set local request.jwt.claim.sub='a1500000-0000-4000-8000-000000000001';
do $fn$declare aid uuid:=current_setting('test.ct18_poll')::uuid; p jsonb;begin
 if not (public.staff_read_poll_workspace(0,true)->'bypassIds' ? aid::text) then raise exception 'Delegated eligibility missing';end if;
 begin perform public.staff_publish_poll_without_review(aid,1,'Stale version rejected');raise exception 'Stale bypass accepted';exception when serialization_failure then null;end;
 begin perform public.staff_publish_poll_without_review(aid,2,'short');raise exception 'Short reason accepted';exception when invalid_parameter_value then null;end;
 p:=public.staff_publish_poll_without_review(aid,2,'Explicit delegated publication fixture');
 if p->>'status'<>'published' or p->>'version'<>'3' then raise exception 'Delegated publication failed';end if;
 if exists(select 1 from jsonb_array_elements(public.staff_read_poll_workspace(0,true)#>'{page,items}') v where v->>'id'=aid::text) then raise exception 'Published poll still in queue';end if;
 if public.staff_read_action_notification_receipts(jsonb_build_array(jsonb_build_object('source','polls','id',aid)))<>'[]'::jsonb then raise exception 'Resolved poll receipt exposed';end if;
 if not exists(select 1 from jsonb_array_elements(public.staff_read_action_notification_history(array['polls'],0)) v where v->>'id'=aid::text and v->>'revision'='2') then raise exception 'Resolved poll acknowledgement history missing';end if;
end;$fn$;
reset role;
do $fn$begin
 if not exists(select 1 from newsroom_private.poll_events where poll_id=current_setting('test.ct18_poll')::uuid and action='publish_without_review' and version=3 and reason='Explicit delegated publication fixture') or not exists(select 1 from newsroom_private.polls where id=current_setting('test.ct18_poll')::uuid and reviewer is null) or (select public_enabled from newsroom_private.poll_settings where singleton) then raise exception 'Audit or public gate failure';end if;
end;$fn$;
rollback;
select 'CT18 delegated bypass, exact queue, disabled defaults, stale version and audit passed' as result;
