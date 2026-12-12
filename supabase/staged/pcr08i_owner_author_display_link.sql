-- Public picture/byline display association only. No Auth merge, story reassignment or grants.
-- Explicit operator confirmation: Peter Bent Archbold is the existing verified Owner.
-- Apply only to the verified modern production baseline; not an immutable forward migration.
begin;
set local lock_timeout='5s';
set local statement_timeout='30s';
lock table public.editorial_profiles,public.profiles,public.stories in share mode;
create temporary table pcr_display_baseline on commit drop as
select 'stories' as name,md5(coalesce(string_agg(to_jsonb(s)::text,E'\n' order by id),'')) as digest from public.stories s
union all select 'editorial_profiles',md5(coalesce(string_agg(to_jsonb(e)::text,E'\n' order by id),'')) from public.editorial_profiles e
union all select 'profiles',md5(coalesce(string_agg(to_jsonb(p)::text,E'\n' order by id),'')) from public.profiles p;
create table public.author_display_links(
 editorial_profile_id uuid primary key references public.editorial_profiles(id) on delete cascade,
 legacy_account_id uuid not null unique references public.profiles(id) on delete cascade,
 display_account_id uuid not null unique references public.profiles(id) on delete cascade,
 check(legacy_account_id<>display_account_id)
);
alter table public.author_display_links enable row level security;
revoke all on public.author_display_links from public,anon,authenticated,service_role;
grant select on public.author_display_links to anon,authenticated;
create policy public_active_author_display_links on public.author_display_links for select to anon,authenticated
using(exists(select 1 from public.editorial_profiles e where e.id=editorial_profile_id and e.account_id=legacy_account_id and e.byline_status in ('active','former')));
do $gate$
declare owner_id uuid; legacy_id uuid; byline_id uuid;
begin
 if current_user<>'postgres' or (select count(*) from supabase_migrations.schema_migrations)<>60 or (select count(*) from public.staff_memberships)<>1 or (select count(*) from public.staff_role_capabilities)<>41 or (select count(*) from public.stories)<>23 then raise exception 'Unexpected release baseline'; end if;
 select r.owner_auth_id into strict owner_id from newsroom_private.pcr_owner_release_settings r where r.singleton and r.archive_enabled and public.staff_invite_verified_identity(r.owner_auth_id);
 select e.id,e.account_id into strict byline_id,legacy_id from public.editorial_profiles e join auth.users u on u.id=e.account_id join public.media_assets m on m.id=e.headshot_media_id join public.media_public_assets v on v.id=m.id where e.byline_name='Peter Bent Archbold' and e.byline_status='active' and m.rights_status='owned' and public.staff_invite_verified_identity(u.id) and u.last_sign_in_at is null;
 if owner_id=legacy_id or exists(select 1 from public.editorial_profiles where account_id=owner_id) or exists(select 1 from public.staff_memberships where auth_user_id=legacy_id) or (select count(*) from public.stories where author_id=legacy_id)<>17 or (select count(*) from public.stories where author_id=legacy_id and status='published')<>13 then raise exception 'Identity or attribution drift';end if;
 insert into public.author_display_links values(byline_id,legacy_id,owner_id);
end $gate$;
set local role anon;
do $public_check$
begin
 if (select count(*) from public.author_display_links)<>1 or has_table_privilege(current_user,'public.author_display_links','INSERT,UPDATE,DELETE') then raise exception 'Public projection unavailable or writable';end if;
end $public_check$;
reset role;
do $verify$
begin
 if exists(select 1 from pcr_display_baseline b join (
 select 'stories' as name,md5(coalesce(string_agg(to_jsonb(s)::text,E'\n' order by id),'')) as digest from public.stories s
 union all select 'editorial_profiles',md5(coalesce(string_agg(to_jsonb(e)::text,E'\n' order by id),'')) from public.editorial_profiles e
 union all select 'profiles',md5(coalesce(string_agg(to_jsonb(p)::text,E'\n' order by id),'')) from public.profiles p
 ) a using(name) where a.digest is distinct from b.digest) then raise exception 'Historical record changed';end if;
 if has_table_privilege('authenticated','public.author_display_links','INSERT,UPDATE,DELETE') or (select count(*) from public.author_display_links)<>1 then raise exception 'Unexpected link privileges';end if;
end $verify$;
commit;
