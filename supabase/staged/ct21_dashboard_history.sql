-- STAGED ONLY. Requires CT16 translation budget, CT18 dashboard metrics.
-- Read-only, owner-only aggregate projections; no new collection, no sends.
begin;
create function newsroom_private.read_dashboard_acquisition()
returns jsonb language plpgsql stable security definer set search_path='' as $fn$
declare actor uuid:=auth.uid(); month_start timestamptz:=(date_trunc('month',statement_timestamp() at time zone 'America/Bogota') at time zone 'America/Bogota'); users_total bigint; users_new bigint; subscribers_total bigint; subscribers_new bigint;
begin
 if not coalesce(public.staff_invite_verified_identity(actor) and newsroom_private.has_staff_permission('newsroom.access') and newsroom_private.has_staff_permission('story.view_all'),false)
 or not exists(select 1 from public.staff_memberships m join public.staff_member_roles mr on mr.membership_id=m.id join public.staff_role_presets p on p.id=mr.role_preset_id where m.auth_user_id=actor and m.status='active' and m.member_type='employee' and m.expires_at is null and mr.expires_at is null and p.role_key='owner')
 then raise exception 'Dashboard acquisition unavailable' using errcode='42501';end if;
 select count(*),count(*) filter(where u.created_at>=month_start and u.created_at<=statement_timestamp()) into users_total,users_new
 from auth.users u where public.staff_invite_verified_identity(u.id);
 select count(distinct n.account_id),count(distinct n.account_id) filter(where n.confirmed_at>=month_start and n.confirmed_at<=statement_timestamp()) into subscribers_total,subscribers_new
 from newsroom_private.newsletter_subscriptions n join auth.users u on u.id=n.account_id
 where n.status='active' and lower(n.email)=lower(u.email) and public.staff_invite_verified_identity(u.id)
 and not exists(select 1 from newsroom_private.newsletter_suppressions x where x.email_hash=newsroom_private.newsletter_email_hash(n.email));
 return jsonb_build_object('usersTotal',users_total,'usersNew',users_new,'subscribersTotal',subscribers_total,'subscribersNew',subscribers_new);
end;$fn$;
create function public.staff_read_dashboard_acquisition() returns jsonb language sql stable security invoker set search_path='' RETURN newsroom_private.read_dashboard_acquisition();
revoke all on function newsroom_private.read_dashboard_acquisition(),public.staff_read_dashboard_acquisition() from public,anon,authenticated,service_role;
grant execute on function newsroom_private.read_dashboard_acquisition(),public.staff_read_dashboard_acquisition() to authenticated;

create function newsroom_private.read_translation_daily_usage()
returns jsonb language plpgsql stable security definer set search_path='' set timezone='UTC' as $fn$
declare today date:=statement_timestamp()::date; result jsonb;
begin
 -- Reuse verified identity, current indefinite Owner and newsroom.access gate.
 perform newsroom_private.read_translation_budget();
 with days as (select today-i as day from generate_series(0,13) i),
 reservations as (select reserved_at::date as day,sum(characters)::bigint as value from newsroom_private.translation_budget_reservations
 where reserved_at>=(today-13)::timestamptz and reserved_at<=statement_timestamp() group by reserved_at::date)
 select coalesce(jsonb_agg(jsonb_build_object('day',to_char(d.day,'YYYY-MM-DD'),'value',coalesce(r.value,0)) order by d.day),'[]'::jsonb)
 into result from days d left join reservations r on r.day=d.day;
 return result;
end;$fn$;
create function public.staff_read_translation_daily_usage() returns jsonb language sql stable security invoker set search_path='' RETURN newsroom_private.read_translation_daily_usage();
revoke all on function newsroom_private.read_translation_daily_usage(),public.staff_read_translation_daily_usage() from public,anon,authenticated,service_role;
grant execute on function newsroom_private.read_translation_daily_usage(),public.staff_read_translation_daily_usage() to authenticated;
commit;
