-- CT18-D3 disposable ACL / fail-closed regression.
\set ON_ERROR_STOP on
do $fn$begin
 if has_function_privilege('anon','public.staff_read_dashboard_metrics(text)','EXECUTE') or has_function_privilege('service_role','public.staff_read_dashboard_metrics(text)','EXECUTE') then raise exception 'Unexpected dashboard grant';end if;
end;$fn$;
begin;
set local role authenticated;
set local request.jwt.claim.sub='a1500000-0000-4000-8000-000000000001';
do $fn$begin
 begin perform public.staff_read_dashboard_metrics('team');raise exception 'Unassigned account dashboard accepted';exception when insufficient_privilege then null;end;
 begin perform public.staff_read_dashboard_metrics('bad');raise exception 'Invalid mode accepted';exception when invalid_parameter_value then null;end;
end;$fn$;
rollback;

-- Exercise the authorized aggregate as well as the denial path.
begin;
insert into public.staff_memberships(id,auth_user_id,status,member_type,activated_at) values
 ('c1870000-0000-4000-8000-000000000001','a1500000-0000-4000-8000-000000000001','active','employee',now());
insert into public.staff_member_roles(membership_id,role_preset_id)
 select 'c1870000-0000-4000-8000-000000000001'::uuid,id from public.staff_role_presets where role_key='managing_editor';
insert into public.staff_role_capabilities(role_preset_id,capability_key,scope)
 select id,k::public.staff_capability_key,'all' from public.staff_role_presets cross join unnest(array['newsroom.access','story.view_all']) k where role_key='managing_editor' on conflict do nothing;
set local role authenticated;
set local request.jwt.claim.sub='a1500000-0000-4000-8000-000000000001';
do $fn$declare q jsonb;begin
 q:=public.staff_read_dashboard_metrics('team');
 if jsonb_typeof(q->'weeklyStories') is distinct from 'number' or jsonb_typeof(q->'pendingArticles') is distinct from 'number' then raise exception 'Authorized dashboard aggregate unavailable';end if;
 if q->'users' is distinct from 'null'::jsonb or q->'subscribers' is distinct from 'null'::jsonb or q->'library' is distinct from 'null'::jsonb then raise exception 'Organization metric leaked to editor';end if;
 q:=public.staff_read_dashboard_metrics('personal');
 if jsonb_typeof(q->'weeklyStories') is distinct from 'number' or q->'pendingComments' is distinct from 'null'::jsonb or q->'library' is distinct from 'null'::jsonb then raise exception 'Personal dashboard scope mismatch';end if;
end;$fn$;
rollback;
