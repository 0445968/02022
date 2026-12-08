-- CT19 legacy owner-only homepage publisher. Stage alongside owner lock.
-- Not a forward migration. SECURITY INVOKER; retains table RLS.
-- The live legacy function already has WHERE true; the repository's last
-- legacy definition lost that correction. Use an explicit bounded predicate.
do $ct19_preflight$
begin
 if to_regclass('public.staff_memberships') is not null
   or nullif(current_setting('ct19.approved_owner_id',true),'') is null
   or not exists(select 1 from public.profiles p where p.id=nullif(current_setting('ct19.approved_owner_id',true),'')::uuid and p.is_editor)
   or (select count(*) from public.profiles where is_editor or is_author)<>1
   or not exists(select 1 from pg_policies where schemaname='public' and tablename='homepage_slots' and policyname='ct19_owner_insert')
 then raise exception 'CT19 homepage publisher requires the approved legacy owner lock in the same transaction';end if;
end;
$ct19_preflight$;
create or replace function public.publish_homepage_layout(p_selections jsonb,p_user_id uuid default null)
returns void language plpgsql security invoker set search_path='' as $ct19_home$
declare inserted_count integer;
begin
 if auth.uid() is null or p_user_id is distinct from auth.uid() or not exists(
  select 1 from public.profiles p where p.id=auth.uid() and p.is_editor
 ) then raise exception 'Editor access required' using errcode='42501';end if;
 if p_selections is null or jsonb_typeof(p_selections)<>'array' then
  raise exception 'Homepage selections must be an array';end if;
 if jsonb_array_length(p_selections)>200 then raise exception 'Too many homepage selections';end if;
 if exists(select 1 from jsonb_array_elements(p_selections) item
  where jsonb_typeof(item)<>'object' or nullif(item->>'storyId','') is null
    or nullif(item->>'slot','') is null or coalesce((item->>'position')::integer,0)<0) then
  raise exception 'Invalid homepage selection';end if;
 if exists(select 1 from jsonb_array_elements(p_selections) item
  group by (item->>'slot'='headline_bar'),(item->>'storyId')::uuid having count(*)>1) then
  raise exception 'A story cannot appear more than once in the same homepage scope';end if;
 if exists(select 1 from jsonb_array_elements(p_selections) item
  group by item->>'slot',coalesce((item->>'position')::integer,0) having count(*)>1) then
  raise exception 'A homepage position cannot contain more than one story';end if;
 -- Serialize homepage replacements and prevent a selected story being
 -- archived or restricted concurrently with this publication transaction.
 perform pg_catalog.pg_advisory_xact_lock(19492319);
 perform s.id from public.stories s where s.id in
  (select (item->>'storyId')::uuid from jsonb_array_elements(p_selections) item)
  order by s.id for share;
 if exists(select 1 from jsonb_array_elements(p_selections) item
  left join public.stories s on s.id=(item->>'storyId')::uuid
  where s.id is null or s.status<>'published' or s.access_level<>'public'
    or s.published_at is null or s.published_at>now()) then
  raise exception 'Every homepage selection must reference a current public story';end if;
 -- WHERE id IS NOT NULL is intentional: replace the complete layout atomically.
 delete from public.homepage_slots where id is not null;
 insert into public.homepage_slots(slot,story_id,position,category_id,active,created_by,updated_by)
 select (item->>'slot')::public.homepage_slot_type,(item->>'storyId')::uuid,
  coalesce((item->>'position')::integer,0),nullif(item->>'categoryId','')::uuid,true,p_user_id,p_user_id
 from jsonb_array_elements(p_selections) item
 join public.stories s on s.id=(item->>'storyId')::uuid
 where s.status='published' and s.access_level='public' and s.published_at<=now();
 get diagnostics inserted_count=row_count;
 if inserted_count<>jsonb_array_length(p_selections) then raise exception 'Homepage selections changed';end if;
 insert into public.homepage_layout_drafts(id,selections,updated_by,updated_at)
 values('current',p_selections,p_user_id,now())
 on conflict(id) do update set selections=excluded.selections,updated_by=excluded.updated_by,updated_at=now();
end;
$ct19_home$;
-- Existing ACL is retained by CREATE OR REPLACE; no new privilege is granted.
-- Production currently denies anon EXECUTE. Keep that denial and verify it
-- independently during preflight. The explicit identity/role check also
-- rejects anonymous or reader calls on historical fixtures.
