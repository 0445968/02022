-- PCR08G production compatibility patch; intentionally outside immutable 65-file plan.
-- Ten exact previously public story/media pairs; no copyright metadata changes.
-- Preserve original public display and strict new publication/byline eligibility.
begin;
set local lock_timeout='5s';
set local statement_timeout='30s';
do $gate$
begin
 if current_user<>'postgres' or (select count(*) from supabase_migrations.schema_migrations)<>60 or (select count(*) from newsroom_private.pcr_owner_release_settings where archive_enabled)<>1 or (select count(*) from public.stories)<>23 or (select count(*) from public.media_assets)<>25 or (select count(*) from storage.objects)<>25 then raise exception 'Unexpected release baseline'; end if;
 if (select count(*) from public.media_public_assets)<>1 or exists(select 1 from public.media_public_assets where id in ('d000d8b9-d9a2-467d-89fd-dd65b8770f0f'::uuid,'9ec932f6-5162-49f8-ad97-b6f76a0bce9f'::uuid,'376ef093-be2d-41cf-ab4d-75b869be8e67'::uuid,'2847dbbe-b140-4600-a72c-229d7ff9a15f'::uuid,'df1c6d71-f9a8-4e1c-b481-02b022321e43'::uuid,'a0c29e6d-f696-4298-932c-ba00f100eafc'::uuid,'ae52d852-46a4-45ae-891d-fd335ef8c628'::uuid,'820406d0-6bbc-4279-bc36-a4c6ab1d04be'::uuid,'572085ba-f61d-4cb4-97f9-6e7c6425b529'::uuid,'c6eaebe1-aba6-422a-b111-ce138753c006'::uuid)) then raise exception 'Unexpected old public projection';end if;
 if (select count(*) from public.media_assets m where m.id in ('d000d8b9-d9a2-467d-89fd-dd65b8770f0f'::uuid,'9ec932f6-5162-49f8-ad97-b6f76a0bce9f'::uuid,'376ef093-be2d-41cf-ab4d-75b869be8e67'::uuid,'2847dbbe-b140-4600-a72c-229d7ff9a15f'::uuid,'df1c6d71-f9a8-4e1c-b481-02b022321e43'::uuid,'a0c29e6d-f696-4298-932c-ba00f100eafc'::uuid,'ae52d852-46a4-45ae-891d-fd335ef8c628'::uuid,'820406d0-6bbc-4279-bc36-a4c6ab1d04be'::uuid,'572085ba-f61d-4cb4-97f9-6e7c6425b529'::uuid,'c6eaebe1-aba6-422a-b111-ce138753c006'::uuid) and m.status='approved' and (m.embargo_until is null or m.embargo_until<=now()) and (m.license_expires_at is null or m.license_expires_at>now()) and not m.is_superseded and m.trashed_at is null and m.rights_status::text='unknown' and m.archived_at is null and coalesce(cardinality(m.restrictions),0)=0 and coalesce(length(btrim(m.rights_notes)),0)=0
 and m.url='https://yqqzohrlhiitctwacdad.supabase.co/storage/v1/object/public/media/'||m.storage_path
 and exists(select 1 from storage.objects o where o.bucket_id='media' and o.name=m.storage_path)
 and exists(select 1 from public.stories s join (values
      ('46dfad85-6d53-4675-92c7-298db84a4078'::uuid,'d000d8b9-d9a2-467d-89fd-dd65b8770f0f'::uuid),
      ('4b385371-71ed-46f9-a0e1-2c185155e3c8'::uuid,'9ec932f6-5162-49f8-ad97-b6f76a0bce9f'::uuid),
      ('4fedfa53-6064-40af-8451-8c4fed6c621b'::uuid,'376ef093-be2d-41cf-ab4d-75b869be8e67'::uuid),
      ('5080e186-d51d-419b-8d81-7e560210353d'::uuid,'2847dbbe-b140-4600-a72c-229d7ff9a15f'::uuid),
      ('59a0c66e-4941-41e6-922d-04e8e68fc89e'::uuid,'df1c6d71-f9a8-4e1c-b481-02b022321e43'::uuid),
      ('91f7436d-f6a7-4e2c-8eae-56b0e373174e'::uuid,'a0c29e6d-f696-4298-932c-ba00f100eafc'::uuid),
      ('ac024653-7226-40ed-9cc9-957e601ad45f'::uuid,'ae52d852-46a4-45ae-891d-fd335ef8c628'::uuid),
      ('c84792db-0d27-4b82-b6a1-b37dce0fd17a'::uuid,'820406d0-6bbc-4279-bc36-a4c6ab1d04be'::uuid),
      ('ec5c1f46-eb4a-4d4d-847c-f9ea72c53c9d'::uuid,'572085ba-f61d-4cb4-97f9-6e7c6425b529'::uuid),
      ('f87cdb13-50f4-4470-93ba-69503a930a4c'::uuid,'c6eaebe1-aba6-422a-b111-ce138753c006'::uuid)
 ) as fixed(story_id,media_id) on fixed.story_id=s.id and fixed.media_id=m.id
 where s.featured_image_id=m.id and s.status='published' and s.access_level='public' and s.published_at<='2026-12-12T17:12:24.359313+00:00'::timestamptz))<>10 then raise exception 'Legacy pair mismatch';end if;
end $gate$;
create or replace view public.media_public_assets with (security_barrier=true) as
select m.id,m.url,m.alt_text,m.caption,m.credit,m.width,m.height,m.display_caption,m.display_credit,m.decorative
from public.media_assets m
where m.status='approved' and (m.embargo_until is null or m.embargo_until<=now()) and (m.license_expires_at is null or m.license_expires_at>now()) and not m.is_superseded and m.trashed_at is null
and (m.rights_status::text not in ('unknown','restricted') or (m.rights_status::text='unknown' and m.archived_at is null and coalesce(cardinality(m.restrictions),0)=0 and coalesce(length(btrim(m.rights_notes)),0)=0
 and m.url='https://yqqzohrlhiitctwacdad.supabase.co/storage/v1/object/public/media/'||m.storage_path
 and exists(select 1 from storage.objects o where o.bucket_id='media' and o.name=m.storage_path)
 and exists(select 1 from public.stories s join (values
      ('46dfad85-6d53-4675-92c7-298db84a4078'::uuid,'d000d8b9-d9a2-467d-89fd-dd65b8770f0f'::uuid),
      ('4b385371-71ed-46f9-a0e1-2c185155e3c8'::uuid,'9ec932f6-5162-49f8-ad97-b6f76a0bce9f'::uuid),
      ('4fedfa53-6064-40af-8451-8c4fed6c621b'::uuid,'376ef093-be2d-41cf-ab4d-75b869be8e67'::uuid),
      ('5080e186-d51d-419b-8d81-7e560210353d'::uuid,'2847dbbe-b140-4600-a72c-229d7ff9a15f'::uuid),
      ('59a0c66e-4941-41e6-922d-04e8e68fc89e'::uuid,'df1c6d71-f9a8-4e1c-b481-02b022321e43'::uuid),
      ('91f7436d-f6a7-4e2c-8eae-56b0e373174e'::uuid,'a0c29e6d-f696-4298-932c-ba00f100eafc'::uuid),
      ('ac024653-7226-40ed-9cc9-957e601ad45f'::uuid,'ae52d852-46a4-45ae-891d-fd335ef8c628'::uuid),
      ('c84792db-0d27-4b82-b6a1-b37dce0fd17a'::uuid,'820406d0-6bbc-4279-bc36-a4c6ab1d04be'::uuid),
      ('ec5c1f46-eb4a-4d4d-847c-f9ea72c53c9d'::uuid,'572085ba-f61d-4cb4-97f9-6e7c6425b529'::uuid),
      ('f87cdb13-50f4-4470-93ba-69503a930a4c'::uuid,'c6eaebe1-aba6-422a-b111-ce138753c006'::uuid)
 ) as fixed(story_id,media_id) on fixed.story_id=s.id and fixed.media_id=m.id
 where s.featured_image_id=m.id and s.status='published' and s.access_level='public' and s.published_at<='2026-12-12T17:12:24.359313+00:00'::timestamptz)));
CREATE OR REPLACE FUNCTION newsroom_private.guard_byline_ct12()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
 if (select auth.uid()) is null then return new;end if;
 if not coalesce(public.staff_invite_verified_identity((select auth.uid())),false) or not newsroom_private.has_staff_permission('newsroom.access') or not newsroom_private.has_staff_permission('byline.manage') then raise exception 'Byline update denied' using errcode='42501';end if;
 if new.id is distinct from old.id or new.account_id is distinct from old.account_id or new.slug is distinct from old.slug or new.created_at is distinct from old.created_at then raise exception 'Byline identity immutable' using errcode='42501';end if;
 if char_length(btrim(new.byline_name)) not between 1 and 160 or coalesce(char_length(new.editorial_title),0)>160 or coalesce(char_length(new.bio),0)>10000 or new.byline_status not in ('active','former','hidden') then raise exception 'Invalid byline' using errcode='22023';end if;
 if new.headshot_media_id is distinct from old.headshot_media_id and new.headshot_media_id is not null then
  perform 1 from public.media_assets m where m.id=new.headshot_media_id and m.mime_type like 'image/%' and m.rights_status::text not in ('unknown','restricted') and exists(select 1 from public.media_public_assets v where v.id=m.id) for share;
  if not found then raise exception 'Headshot unavailable' using errcode='22023';end if;
 end if;
 return new;
end;$function$;
do $verify$
begin
 if (select count(*) from public.media_public_assets)<>11 or (select count(*) from public.media_public_assets where id in ('d000d8b9-d9a2-467d-89fd-dd65b8770f0f'::uuid,'9ec932f6-5162-49f8-ad97-b6f76a0bce9f'::uuid,'376ef093-be2d-41cf-ab4d-75b869be8e67'::uuid,'2847dbbe-b140-4600-a72c-229d7ff9a15f'::uuid,'df1c6d71-f9a8-4e1c-b481-02b022321e43'::uuid,'a0c29e6d-f696-4298-932c-ba00f100eafc'::uuid,'ae52d852-46a4-45ae-891d-fd335ef8c628'::uuid,'820406d0-6bbc-4279-bc36-a4c6ab1d04be'::uuid,'572085ba-f61d-4cb4-97f9-6e7c6425b529'::uuid,'c6eaebe1-aba6-422a-b111-ce138753c006'::uuid))<>10 or exists(select 1 from public.media_public_assets v join public.media_assets m on m.id=v.id where m.rights_status='restricted' or m.status<>'approved' or m.trashed_at is not null or (m.rights_status='unknown' and m.id not in ('d000d8b9-d9a2-467d-89fd-dd65b8770f0f'::uuid,'9ec932f6-5162-49f8-ad97-b6f76a0bce9f'::uuid,'376ef093-be2d-41cf-ab4d-75b869be8e67'::uuid,'2847dbbe-b140-4600-a72c-229d7ff9a15f'::uuid,'df1c6d71-f9a8-4e1c-b481-02b022321e43'::uuid,'a0c29e6d-f696-4298-932c-ba00f100eafc'::uuid,'ae52d852-46a4-45ae-891d-fd335ef8c628'::uuid,'820406d0-6bbc-4279-bc36-a4c6ab1d04be'::uuid,'572085ba-f61d-4cb4-97f9-6e7c6425b529'::uuid,'c6eaebe1-aba6-422a-b111-ce138753c006'::uuid))) then raise exception 'Unexpected public projection';end if;
 if exists(select 1 from newsroom_private.assigned_approved_media where id in ('d000d8b9-d9a2-467d-89fd-dd65b8770f0f'::uuid,'9ec932f6-5162-49f8-ad97-b6f76a0bce9f'::uuid,'376ef093-be2d-41cf-ab4d-75b869be8e67'::uuid,'2847dbbe-b140-4600-a72c-229d7ff9a15f'::uuid,'df1c6d71-f9a8-4e1c-b481-02b022321e43'::uuid,'a0c29e6d-f696-4298-932c-ba00f100eafc'::uuid,'ae52d852-46a4-45ae-891d-fd335ef8c628'::uuid,'820406d0-6bbc-4279-bc36-a4c6ab1d04be'::uuid,'572085ba-f61d-4cb4-97f9-6e7c6425b529'::uuid,'c6eaebe1-aba6-422a-b111-ce138753c006'::uuid)) then raise exception 'New publication gate weakened';end if;
 if has_table_privilege('anon','public.media_assets','SELECT') or has_table_privilege('anon','public.media_public_assets','INSERT,UPDATE,DELETE') or not has_table_privilege('anon','public.media_public_assets','SELECT') then raise exception 'Unexpected public ACL';end if;
 if (select count(*) from public.stories)<>23 or (select count(*) from public.media_assets)<>25 then raise exception 'Unexpected content change';end if;
end $verify$;
commit;
