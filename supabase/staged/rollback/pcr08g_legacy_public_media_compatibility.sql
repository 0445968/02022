-- Revert only the compatibility patch. Never replay earlier migrations.
begin;
create or replace view public.media_public_assets with (security_barrier=true) as
select m.id,m.url,m.alt_text,m.caption,m.credit,m.width,m.height,m.display_caption,m.display_credit,m.decorative from public.media_assets m where m.status='approved' and m.rights_status::text not in ('unknown','restricted') and (m.embargo_until is null or m.embargo_until<=now()) and (m.license_expires_at is null or m.license_expires_at>now()) and not m.is_superseded and m.trashed_at is null;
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
  perform 1 from public.media_assets m where m.id=new.headshot_media_id and m.mime_type like 'image/%' and exists(select 1 from public.media_public_assets v where v.id=m.id) for share;
  if not found then raise exception 'Headshot unavailable' using errcode='22023';end if;
 end if;
 return new;
end;$function$;
commit;
