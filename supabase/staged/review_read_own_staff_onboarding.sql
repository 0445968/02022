-- Review environment only. Existing production service endpoint unchanged.
begin;
create function newsroom_private.read_own_staff_onboarding_review() returns jsonb language sql stable security definer set search_path='' as $$
 select public.staff_read_onboarding(auth.uid())
$$;
revoke all on function newsroom_private.read_own_staff_onboarding_review() from public,anon,authenticated,service_role;
grant execute on function newsroom_private.read_own_staff_onboarding_review() to authenticated;
create function public.read_own_staff_onboarding_review() returns jsonb language sql stable security invoker set search_path='' as $$
 select newsroom_private.read_own_staff_onboarding_review()
$$;
revoke all on function public.read_own_staff_onboarding_review() from public,anon,authenticated,service_role;
grant execute on function public.read_own_staff_onboarding_review() to authenticated;
commit;
