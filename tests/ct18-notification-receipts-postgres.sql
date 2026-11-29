-- Cumulative-only security contract; no hosted seed.
\set ON_ERROR_STOP on
do $fn$begin
 if not (select relrowsecurity from pg_class where oid='newsroom_private.action_notification_receipts'::regclass) or has_table_privilege('authenticated','newsroom_private.action_notification_receipts','SELECT') or has_table_privilege('authenticated','newsroom_private.action_notification_receipts','INSERT') or has_function_privilege('anon','public.staff_read_action_notification_receipts(jsonb)','EXECUTE') or has_function_privilege('authenticated','newsroom_private.action_notification_scope(text,uuid)','EXECUTE') then raise exception 'Unsafe notification ACL';end if;
end;$fn$;
begin;
set local role authenticated;
set local request.jwt.claim.sub='a1500000-0000-4000-8000-000000000001';
do $fn$begin
 begin perform public.staff_read_action_notification_receipts('[]'::jsonb);raise exception 'Unassigned account read accepted';exception when insufficient_privilege then null;end;
 begin perform public.staff_mark_action_notification_read('polls','c1800000-0000-4000-8000-000000000001',1);raise exception 'Unassigned acknowledgement accepted';exception when insufficient_privilege then null;end;
end;$fn$;
rollback;
