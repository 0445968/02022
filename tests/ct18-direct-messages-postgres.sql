-- CT18-D5: deny raw message table access and unauthenticated RPC; test nonparticipant.
\set ON_ERROR_STOP on
do $fn$begin
 if has_table_privilege('authenticated','newsroom_private.direct_messages','SELECT') or has_function_privilege('anon','public.staff_read_direct_inbox(uuid,timestamptz,uuid)','EXECUTE') or has_function_privilege('service_role','public.staff_change_direct_inbox(text,uuid,uuid,uuid,text,boolean,uuid)','EXECUTE') then raise exception 'Unsafe messages ACL';end if;
end;$fn$;
begin;
set local role authenticated;
set local request.jwt.claim.sub='a1500000-0000-4000-8000-000000000001';
do $fn$begin
 begin perform public.staff_read_direct_inbox(null,null,null);raise exception 'Unassigned inbox accepted';exception when insufficient_privilege then null;end;
end;$fn$;
rollback;

-- Dedicated disposable identities: no dependencies on historical fixture state.
begin;
insert into auth.users(id,email,email_confirmed_at) values
 ('c1860000-0000-4000-8000-000000000001','ct18-dm-a@example.invalid',now()),
 ('c1860000-0000-4000-8000-000000000002','ct18-dm-b@example.invalid',now()),
 ('c1860000-0000-4000-8000-000000000003','ct18-dm-c@example.invalid',now());
insert into public.staff_memberships(id,auth_user_id,status,member_type,activated_at) values
 ('c1860000-0000-4000-8000-000000000011','c1860000-0000-4000-8000-000000000001','active','employee',now()),
 ('c1860000-0000-4000-8000-000000000012','c1860000-0000-4000-8000-000000000002','active','employee',now()),
 ('c1860000-0000-4000-8000-000000000013','c1860000-0000-4000-8000-000000000003','active','employee',now());
insert into public.staff_member_roles(membership_id,role_preset_id)
 select m.id,p.id from public.staff_memberships m cross join public.staff_role_presets p
 where m.id in ('c1860000-0000-4000-8000-000000000011','c1860000-0000-4000-8000-000000000012','c1860000-0000-4000-8000-000000000013') and p.role_key='managing_editor';
insert into public.staff_role_capabilities(role_preset_id,capability_key,scope)
 select id,'newsroom.access'::public.staff_capability_key,'all' from public.staff_role_presets where role_key='managing_editor' on conflict do nothing;
-- Exercise the guarded onboarding transaction, never bypass its trigger.
select public.staff_save_onboarding('c1860000-0000-4000-8000-000000000001',0,'Message A','en',false,1,'c1860000-0000-4000-8000-000000000031');
select public.staff_save_onboarding('c1860000-0000-4000-8000-000000000002',0,'Message B','en',false,1,'c1860000-0000-4000-8000-000000000032');
select public.staff_save_onboarding('c1860000-0000-4000-8000-000000000003',0,'Message C','en',false,1,'c1860000-0000-4000-8000-000000000033');
set local role authenticated;
set local request.jwt.claim.sub='c1860000-0000-4000-8000-000000000001';
do $fn$declare q jsonb; cid uuid; mid uuid:='c1860000-0000-4000-8000-000000000021';begin
 q:=public.staff_change_direct_inbox('start',null,'c1860000-0000-4000-8000-000000000012',null,null,null,null);cid:=(q->>'selected')::uuid;
 perform set_config('test.ct18_dm_cid',cid::text,true);
 q:=public.staff_change_direct_inbox('send',cid,null,mid,'Private fixture message',null,null);
 if jsonb_array_length(q->'messages')<>1 or q->'messages'->0->>'mine'<>'true' then raise exception 'Sender message missing';end if;
 q:=public.staff_change_direct_inbox('send',cid,null,mid,'Private fixture message',null,null);
 if jsonb_array_length(q->'messages')<>1 then raise exception 'Retry duplicated message';end if;
 q:=public.staff_change_direct_inbox('pin',cid,null,null,null,true,null);
 if q->'conversations'->0->>'pinned'<>'true' then raise exception 'Pin missing';end if;
end;$fn$;
set local request.jwt.claim.sub='c1860000-0000-4000-8000-000000000002';
do $fn$declare q jsonb; cid uuid:=current_setting('test.ct18_dm_cid')::uuid;begin
 q:=public.staff_read_direct_inbox(cid,null,null);
 if q->'messages'->0->>'body'<>'Private fixture message' or q->'messages'->0->>'mine'<>'false' or q->'conversations'->0->>'pinned'<>'false' or q->'conversations'->0->>'unread'<>'1' then raise exception 'Recipient isolation/read mismatch';end if;
 q:=public.staff_change_direct_inbox('read',cid,null,null,null,null,'c1860000-0000-4000-8000-000000000021');
 if q->'conversations'->0->>'unread'<>'0' then raise exception 'Read watermark not saved';end if;
end;$fn$;
set local request.jwt.claim.sub='c1860000-0000-4000-8000-000000000003';
do $fn$declare cid uuid:=current_setting('test.ct18_dm_cid')::uuid;begin
 if jsonb_array_length(public.staff_read_direct_inbox(null,null,null)->'conversations')<>0 then raise exception 'Conversation leaked';end if;
 begin perform public.staff_read_direct_inbox(cid,null,null);raise exception 'Foreign read accepted';exception when insufficient_privilege then null;end;
 begin perform public.staff_change_direct_inbox('pin',cid,null,null,null,true,null);raise exception 'Foreign pin accepted';exception when insufficient_privilege then null;end;
 begin perform public.staff_change_direct_inbox('send',cid,null,'c1860000-0000-4000-8000-000000000022','Denied',null,null);raise exception 'Foreign send accepted';exception when insufficient_privilege then null;end;
end;$fn$;
reset role;
delete from public.staff_member_roles where membership_id='c1860000-0000-4000-8000-000000000012';
set local role authenticated;
set local request.jwt.claim.sub='c1860000-0000-4000-8000-000000000001';
do $fn$declare q jsonb; cid uuid:=current_setting('test.ct18_dm_cid')::uuid;begin
 q:=public.staff_read_direct_inbox(cid,null,null);
 if q->>'canSend'<>'false' or exists(select 1 from jsonb_array_elements(q->'peers') p where p->>'id'='c1860000-0000-4000-8000-000000000012') then raise exception 'Revoked peer still available';end if;
 begin perform public.staff_change_direct_inbox('send',cid,null,'c1860000-0000-4000-8000-000000000023','Denied',null,null);raise exception 'Send after revocation accepted';exception when insufficient_privilege then null;end;
end;$fn$;
set local request.jwt.claim.sub='c1860000-0000-4000-8000-000000000002';
do $fn$begin
 begin perform public.staff_read_direct_inbox(null,null,null);raise exception 'Revoked actor read accepted';exception when insufficient_privilege then null;end;
end;$fn$;
rollback;
