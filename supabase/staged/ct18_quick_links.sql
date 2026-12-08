-- CT18-D4 staged candidate. Personal links and verified indefinite Owner shared links.
begin;
create table newsroom_private.quick_links(
 id uuid primary key default gen_random_uuid(),
 owner_id uuid references auth.users(id) on delete cascade,
 name text not null check(length(btrim(name)) between 1 and 80 and name !~ '[[:cntrl:]]'),
 url text not null check(length(url) between 9 and 2048 and url ~ '^https://[A-Za-z0-9.-]+([:/?#]|$)' and url !~ '[[:space:][:cntrl:]]' and strpos(url,chr(92))=0 and split_part(split_part(split_part(substr(url,9), '/',1),'?',1),'#',1) !~ '@'),
 logo text check(logo is null or (length(logo)<=100000 and logo ~ '^data:image/png;base64,iVBORw0KGgo[A-Za-z0-9+/]*={0,2}$')),
 revision integer not null default 1 check(revision>0),
 sort_order integer not null default 0 check(sort_order>=0),
 created_at timestamptz not null default clock_timestamp()
);
alter table newsroom_private.quick_links enable row level security;
revoke all on newsroom_private.quick_links from public,anon,authenticated,service_role;
create index ct18_quick_links_owner on newsroom_private.quick_links(owner_id,created_at,id);
create function newsroom_private.quick_links_can_manage_shared()
returns boolean language sql stable security invoker set search_path='' as $fn$
 select exists(select 1 from public.staff_memberships m join public.staff_member_roles r on r.membership_id=m.id join public.staff_role_presets p on p.id=r.role_preset_id
 where m.auth_user_id=auth.uid() and m.status='active' and m.member_type='employee' and m.expires_at is null and r.expires_at is null and p.role_key='owner')
 and coalesce(public.staff_invite_verified_identity(auth.uid()) and newsroom_private.has_staff_permission('newsroom.access') and newsroom_private.has_staff_permission('team.manage_overrides'),false)
$fn$;
revoke all on function newsroom_private.quick_links_can_manage_shared() from public,anon,authenticated,service_role;
create function newsroom_private.read_quick_links()
returns jsonb language plpgsql stable security definer set search_path='' as $fn$
declare actor uuid:=auth.uid(); result jsonb;
begin
 if not coalesce(public.staff_invite_verified_identity(actor) and newsroom_private.has_staff_permission('newsroom.access'),false) then raise exception 'Quick links unavailable' using errcode='42501';end if;
 select coalesce(jsonb_agg(jsonb_build_object('id',id,'name',name,'url',url,'logo',logo,'scope',case when owner_id is null then 'shared' else 'personal' end,'revision',revision) order by owner_id nulls first,sort_order,created_at,id),'[]'::jsonb)
 into result from newsroom_private.quick_links where owner_id is null or owner_id=actor;
 return jsonb_build_object('canManageShared',newsroom_private.quick_links_can_manage_shared(),'items',result);
end;$fn$;
create function newsroom_private.change_quick_link(p_action text,p_scope text,p_id uuid,p_revision integer,p_name text,p_url text,p_logo text)
returns jsonb language plpgsql security definer set search_path='' as $fn$
declare actor uuid:=auth.uid(); target uuid; old_revision integer;
begin
 perform pg_advisory_xact_lock(202611,2302);
 if not coalesce(public.staff_invite_verified_identity(actor) and newsroom_private.has_staff_permission('newsroom.access'),false) then raise exception 'Quick links unavailable' using errcode='42501';end if;
 if p_action is null or p_action not in ('create','update','delete') or p_scope is null or p_scope not in ('personal','shared') then raise exception 'Invalid operation' using errcode='22023';end if;
 if p_scope='shared' and not newsroom_private.quick_links_can_manage_shared() then raise exception 'Shared links unavailable' using errcode='42501';end if;
 target:=case when p_scope='shared' then null else actor end;
 if p_action='create' then
  if p_id is null or p_revision is distinct from 0 then raise exception 'Invalid creation' using errcode='22023';end if;
  if (select count(*) from newsroom_private.quick_links where owner_id is not distinct from target)>=12 then raise exception 'Link limit reached' using errcode='22023';end if;
  insert into newsroom_private.quick_links(id,owner_id,name,url,logo,sort_order) values(p_id,target,btrim(p_name),p_url,p_logo,coalesce((select max(sort_order)+1 from newsroom_private.quick_links where owner_id is not distinct from target),0));
 else
  select revision into old_revision from newsroom_private.quick_links where id=p_id and owner_id is not distinct from target for update;
  if not found then raise exception 'Link unavailable' using errcode='42501';end if;
  if old_revision is distinct from p_revision then raise exception 'Link changed' using errcode='40001';end if;
  if p_action='delete' then delete from newsroom_private.quick_links where id=p_id;
  else update newsroom_private.quick_links set name=btrim(p_name),url=p_url,logo=p_logo,revision=revision+1 where id=p_id;end if;
 end if;
 return newsroom_private.read_quick_links();
end;$fn$;
create function public.staff_read_quick_links() returns jsonb language sql stable security invoker set search_path='' as $fn$ select newsroom_private.read_quick_links() $fn$;
create function public.staff_change_quick_link(p_action text,p_scope text,p_id uuid,p_revision integer,p_name text,p_url text,p_logo text)
returns jsonb language sql security invoker set search_path='' as $fn$ select newsroom_private.change_quick_link(p_action,p_scope,p_id,p_revision,p_name,p_url,p_logo) $fn$;
revoke all on function newsroom_private.read_quick_links(),newsroom_private.change_quick_link(text,text,uuid,integer,text,text,text),public.staff_read_quick_links(),public.staff_change_quick_link(text,text,uuid,integer,text,text,text) from public,anon,authenticated,service_role;
grant execute on function newsroom_private.read_quick_links(),newsroom_private.change_quick_link(text,text,uuid,integer,text,text,text),public.staff_read_quick_links(),public.staff_change_quick_link(text,text,uuid,integer,text,text,text) to authenticated;
-- CT41: reorder is a single revision-checked transaction, with the same scope lock as CRUD.
create function newsroom_private.reorder_quick_links(p_scope text,p_items jsonb)
returns jsonb language plpgsql security definer set search_path='' as $fn$
declare actor uuid:=auth.uid(); target uuid; n integer;
begin
 perform pg_advisory_xact_lock(202611,2302);
 if not coalesce(public.staff_invite_verified_identity(actor) and newsroom_private.has_staff_permission('newsroom.access'),false) then raise exception 'Quick links unavailable' using errcode='42501';end if;
 if p_scope is null or p_scope not in ('personal','shared') then raise exception 'Invalid scope' using errcode='22023';end if;
 if p_scope='shared' and not newsroom_private.quick_links_can_manage_shared() then raise exception 'Shared links unavailable' using errcode='42501';end if;
 target:=case when p_scope='shared' then null else actor end;
 if p_items is null or jsonb_typeof(p_items)<>'array' then raise exception 'Invalid order' using errcode='22023';end if;
 n:=jsonb_array_length(p_items);
 if n not between 2 and 12 then raise exception 'Invalid order' using errcode='22023';end if;
 if exists(select 1 from jsonb_array_elements(p_items) as x(v) where jsonb_typeof(v)<>'object' or not (v ? 'id' and v ? 'revision') or (v-'id'-'revision')<>'{}'::jsonb or jsonb_typeof(v->'id')<>'string' or jsonb_typeof(v->'revision')<>'number' or coalesce(v->>'id','')!~*'^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' or coalesce(v->>'revision','')!~'^[1-9][0-9]{0,9}$') then raise exception 'Invalid order item' using errcode='22023';end if;
 if (select count(distinct (v->>'id')::uuid) from jsonb_array_elements(p_items) as x(v))<>n then raise exception 'Duplicate order item' using errcode='22023';end if;
 if (select count(*) from newsroom_private.quick_links where owner_id is not distinct from target)<>n or (select count(*) from jsonb_array_elements(p_items) as x(v) join newsroom_private.quick_links q on q.id=(v->>'id')::uuid and q.revision::bigint=(v->>'revision')::bigint where q.owner_id is not distinct from target and q.revision<2147483647)<>n then raise exception 'Link order changed' using errcode='40001';end if;
 update newsroom_private.quick_links q set sort_order=(x.ordinality-1)::integer,revision=q.revision+1 from jsonb_array_elements(p_items) with ordinality as x(v,ordinality) where q.id=(x.v->>'id')::uuid and q.owner_id is not distinct from target;
 return newsroom_private.read_quick_links();
end;$fn$;
create function public.staff_reorder_quick_links(p_scope text,p_items jsonb) returns jsonb language sql security invoker set search_path='' as $fn$ select newsroom_private.reorder_quick_links(p_scope,p_items) $fn$;
revoke all on function newsroom_private.reorder_quick_links(text,jsonb),public.staff_reorder_quick_links(text,jsonb) from public,anon,authenticated,service_role;
grant execute on function newsroom_private.reorder_quick_links(text,jsonb),public.staff_reorder_quick_links(text,jsonb) to authenticated;
commit;
