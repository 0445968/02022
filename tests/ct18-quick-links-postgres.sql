-- Disposable cumulative regression: private links are isolated; shared mutation is restricted.
\set ON_ERROR_STOP on
do $fn$begin
 if has_table_privilege('authenticated','newsroom_private.quick_links','SELECT') or has_function_privilege('anon','public.staff_read_quick_links()','EXECUTE') or not (select relrowsecurity from pg_class where oid='newsroom_private.quick_links'::regclass) then raise exception 'Unsafe links ACL';end if;
end;$fn$;
begin;
insert into public.staff_memberships(id,auth_user_id,status,member_type,activated_at) values
 ('c1840000-0000-4000-8000-000000000001','a1500000-0000-4000-8000-000000000001','active','employee',now()),
 ('c1840000-0000-4000-8000-000000000002','a1500000-0000-4000-8000-000000000002','active','employee',now());
insert into public.staff_member_roles(membership_id,role_preset_id)
 select 'c1840000-0000-4000-8000-000000000001'::uuid,id from public.staff_role_presets where role_key='managing_editor'
 union all select 'c1840000-0000-4000-8000-000000000002'::uuid,id from public.staff_role_presets where role_key='managing_editor';
insert into public.staff_role_capabilities(role_preset_id,capability_key,scope)
 select id,'newsroom.access'::public.staff_capability_key,'all' from public.staff_role_presets where role_key='managing_editor' on conflict do nothing;
insert into newsroom_private.quick_links(id,owner_id,name,url) values('c1840000-0000-4000-8000-000000000004',null,'Shared fixture','https://example.org');
set local role authenticated;
set local request.jwt.claim.sub='a1500000-0000-4000-8000-000000000001';
do $fn$declare p jsonb;begin
 p:=public.staff_change_quick_link('create','personal','c1840000-0000-4000-8000-000000000003',0,'Private fixture','https://example.com',null);
 if jsonb_array_length(p->'items')<>2 then raise exception 'Own and shared visibility mismatch';end if;
 begin perform public.staff_change_quick_link('create','shared','c1840000-0000-4000-8000-000000000005',0,'Denied','https://example.com',null);raise exception 'Shared write accepted';exception when insufficient_privilege then null;end;
 begin perform public.staff_change_quick_link('update','personal','c1840000-0000-4000-8000-000000000003',0,'Stale','https://example.com',null);raise exception 'Stale write accepted';exception when serialization_failure then null;end;
end;$fn$;
set local request.jwt.claim.sub='a1500000-0000-4000-8000-000000000002';
do $fn$begin
 if jsonb_array_length(public.staff_read_quick_links()->'items')<>1 then raise exception 'Private link leaked';end if;
 begin perform public.staff_change_quick_link('delete','personal','c1840000-0000-4000-8000-000000000003',1,'Private fixture','https://example.com',null);raise exception 'Foreign delete accepted';exception when insufficient_privilege then null;end;
end;$fn$;
rollback;
