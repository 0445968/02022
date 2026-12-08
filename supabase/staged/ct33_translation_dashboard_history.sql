-- STAGED ONLY: read-only, owner-authorized projection. Apply only to approved environments.
begin;
create function newsroom_private.read_translation_dashboard_history()
returns jsonb language plpgsql stable security definer set search_path='' set timezone='UTC' as $fn$
declare today date:=statement_timestamp()::date; first_day date:=(date_trunc('month',statement_timestamp())-interval '3 months')::date; result jsonb;
begin
 perform newsroom_private.read_translation_budget();
 with days as (select first_day+i as day from generate_series(0,today-first_day) i),
 reservations as (select reserved_at::date as day,sum(characters)::bigint as value from newsroom_private.translation_budget_reservations
 where reserved_at>=first_day::timestamptz and reserved_at<=statement_timestamp() group by reserved_at::date)
 select coalesce(jsonb_agg(jsonb_build_object('day',to_char(d.day,'YYYY-MM-DD'),'value',coalesce(r.value,0)) order by d.day),'[]'::jsonb)
 into result from days d left join reservations r on r.day=d.day;
 return result;
end;$fn$;
create function public.staff_read_translation_dashboard_history() returns jsonb language sql stable security invoker set search_path='' RETURN newsroom_private.read_translation_dashboard_history();
revoke all on function newsroom_private.read_translation_dashboard_history(),public.staff_read_translation_dashboard_history() from public,anon,authenticated,service_role;
grant execute on function newsroom_private.read_translation_dashboard_history(),public.staff_read_translation_dashboard_history() to authenticated;
commit;
