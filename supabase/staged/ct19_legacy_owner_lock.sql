-- CT19-A owner-first LEGACY-ONLY candidate. NOT a forward manifest migration.
-- Run inside an explicit transaction with an operator-confirmed owner UUID
-- in SET LOCAL ct19.approved_owner_id; never infer identity from sign-in history.
-- Do not execute on a migrated schema or hosted production without approval.
do $guard$
declare
 owner_id uuid:=nullif(current_setting('ct19.approved_owner_id',true),'')::uuid;
 predicate text;
 t text;
begin
 if to_regclass('public.staff_memberships') is not null then
  raise exception 'CT19 legacy-only guard: scoped schema already present';
 end if;
 if owner_id is null or not exists(
  select 1 from auth.users u join public.profiles p on p.id=u.id
  where u.id=owner_id and u.email_confirmed_at is not null
    and not coalesce(u.is_anonymous,false) and u.deleted_at is null
    and (u.banned_until is null or u.banned_until<=now()) and p.is_editor
 ) then raise exception 'Explicit verified existing editor required';end if;
 -- Preserve accounts, author IDs, historical bylines and all content.
 -- Do not promote a different account or delete any identity.
 update public.profiles set is_author=false,is_editor=false
 where id<>owner_id and (is_author or is_editor);
 if (select count(*) from public.profiles where is_author or is_editor)<>1
 then raise exception 'Expected exactly one legacy editorial account';end if;
 -- Restrictive predicates also cover author_id / created_by based legacy
 -- permissive policies, which otherwise survive clearing old role flags.
 predicate:=format('(select auth.uid()) = %L::uuid',owner_id);
 foreach t in array array['stories','story_revisions','story_versions','story_categories','story_tags',
   'media_assets','media_asset_tags','media_audit_log','media_collections','media_collection_items',
   'media_favorites','media_usage','media_versions','editorial_profiles','homepage_layout_drafts',
   'homepage_slots','breaking_news','categories','tags']
 loop
  if not exists(select 1 from pg_class c join pg_namespace n on n.oid=c.relnamespace
    where n.nspname='public' and c.relname=t and c.relrowsecurity) then
   raise exception 'Missing legacy RLS table: %',t;
  end if;
  execute format('create policy ct19_owner_insert on public.%I as restrictive for insert to authenticated with check (%s)',t,predicate);
  execute format('create policy ct19_owner_update on public.%I as restrictive for update to authenticated using (%s) with check (%s)',t,predicate,predicate);
  execute format('create policy ct19_owner_delete on public.%I as restrictive for delete to authenticated using (%s)',t,predicate);
 end loop;
 foreach t in array array['story_revisions','story_versions','homepage_layout_drafts','media_collections','media_favorites',
   'media_audit_log','media_versions','media_usage','media_asset_tags','media_collection_items']
 loop
  execute format('create policy ct19_owner_private_read on public.%I as restrictive for select to anon,authenticated using (%s)',t,predicate);
 end loop;
 -- First release supports public articles only. Do not expose paid/registered
 -- article bodies through the legacy broad published SELECT policy.
 execute format('create policy ct19_public_or_owner_story on public.stories as restrictive for select to anon,authenticated using ((%s) or (status=''published'' and published_at is not null and published_at<=now() and access_level=''public''))',predicate);
 -- Restrict managed editorial bucket mutation; preserve all public media URLs.
 execute format('create policy ct19_owner_media_insert on storage.objects as restrictive for insert to authenticated with check (bucket_id<>''media'' or (%s))',predicate);
 execute format('create policy ct19_owner_media_update on storage.objects as restrictive for update to authenticated using (bucket_id<>''media'' or (%s)) with check (bucket_id<>''media'' or (%s))',predicate,predicate);
 execute format('create policy ct19_owner_media_delete on storage.objects as restrictive for delete to authenticated using (bucket_id<>''media'' or (%s))',predicate);
end;
$guard$;
-- Existing publisher must retain verified auth.uid() = p_user_id and is_editor
-- guard; inspect actual function and test it before installation. Public raw
-- media projection remains legacy behavior; audit metadata separately. No private
-- upload or restricted-reader access permitted in this initial release.
