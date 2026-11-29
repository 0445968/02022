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
