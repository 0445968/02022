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
