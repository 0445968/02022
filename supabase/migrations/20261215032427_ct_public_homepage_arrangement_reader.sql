-- Bind the restricted helper at definition time, as for public homepage visibility.
-- No private schema usage or direct draft access is granted to anonymous readers.
create or replace function public.read_public_homepage_arrangement()
returns jsonb language sql stable security invoker set search_path=''
return newsroom_private.read_public_homepage_arrangement();
revoke all on function public.read_public_homepage_arrangement() from public,anon,authenticated,service_role;
grant execute on function public.read_public_homepage_arrangement() to anon,authenticated;
