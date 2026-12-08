-- CT40: staged, review only. Apply only after CT12 on an isolated rehearsal.
begin;
create function newsroom_private.reader_avatar_preset(p_value text)
returns text language sql immutable security invoker set search_path='' as $fn$
 select case when p_value in ('mango','flower','maraca','macaw','palm-tree','pelican','snorkel','lighthouse','tropical','kraken','fish','jellyfish','starfish','turtle') then '/avatars/reader-'||p_value||'.png' else null end
$fn$;
revoke all on function newsroom_private.reader_avatar_preset(text) from public,anon,authenticated,service_role;
-- Metadata is used only for the allowlisted decorative choice, never permissions.
create function newsroom_private.reader_avatar_onboarding()
returns trigger language plpgsql security definer set search_path='' as $fn$
declare chosen text;
begin
 if new.image is null then
  select newsroom_private.reader_avatar_preset(u.raw_user_meta_data->>'reader_avatar_preset') into chosen from auth.users u where u.id=new.id;
  if chosen is not null then new.image:=chosen;end if;
 end if;
 return new;
end;$fn$;
revoke all on function newsroom_private.reader_avatar_onboarding() from public,anon,authenticated,service_role;
create trigger ct40_reader_avatar_onboarding before insert on public.profiles for each row execute function newsroom_private.reader_avatar_onboarding();

create table newsroom_private.reader_avatar_requests(
 id uuid primary key default gen_random_uuid(),
 account_id uuid not null references public.profiles(id) on delete cascade,
 status text not null default 'pending' check(status in ('pending','approved','rejected','superseded')),
 payload bytea,
 created_at timestamptz not null default clock_timestamp(),
 reviewed_at timestamptz,
 reviewer uuid references auth.users(id) on delete set null,
 reason text,
 check((status in ('pending','approved'))=(payload is not null)),
 check(payload is null or octet_length(payload) between 64 and 300000)
);
alter table newsroom_private.reader_avatar_requests enable row level security;
revoke all on newsroom_private.reader_avatar_requests from public,anon,authenticated,service_role;
create unique index ct40_avatar_one_pending on newsroom_private.reader_avatar_requests(account_id) where status='pending';
create unique index ct40_avatar_one_approved on newsroom_private.reader_avatar_requests(account_id) where status='approved';
create index ct40_avatar_queue on newsroom_private.reader_avatar_requests(status,created_at,id);
create index ct40_avatar_account on newsroom_private.reader_avatar_requests(account_id,created_at desc);

create function newsroom_private.reader_avatar_staff(p_moderate boolean)
returns boolean language sql stable security invoker set search_path='' as $fn$
 select coalesce(public.staff_invite_verified_identity((select auth.uid())),false)
 and newsroom_private.has_staff_permission('newsroom.access')
 and (newsroom_private.has_staff_permission('comment.moderate') or (not p_moderate and newsroom_private.has_staff_permission('comment.view_queue')))
$fn$;
revoke all on function newsroom_private.reader_avatar_staff(boolean) from public,anon,authenticated,service_role;
create function newsroom_private.reader_avatar_status()
returns jsonb language plpgsql stable security definer set search_path='' as $fn$
declare result jsonb;
begin
 if not newsroom_private.reader_account_allowed() then raise exception 'Account unavailable' using errcode='42501';end if;
 select jsonb_build_object('id',r.id,'status',r.status,'createdAt',r.created_at,'reviewedAt',r.reviewed_at) into result from newsroom_private.reader_avatar_requests r where account_id=(select auth.uid()) order by created_at desc,id desc limit 1;
 return coalesce(result,'null'::jsonb);
end;$fn$;
-- Accept a canonical, fixed 256px RGB/RGBA PNG container, max 300KB.
-- API verifies CRC, bounded inflate and strips metadata; SQL rejects ancillary
-- chunks and extra trailing bytes even if a caller bypasses the API.
create function newsroom_private.reader_avatar_submit(p_payload text)
returns jsonb language plpgsql security definer set search_path='' as $fn$
declare actor uuid:=(select auth.uid()); image_bytes bytea; new_id uuid;
begin
 if not newsroom_private.reader_account_allowed() then raise exception 'Account unavailable' using errcode='42501';end if;
 if p_payload is null or length(p_payload)>400000 or p_payload !~ '^[A-Za-z0-9+/]+={0,2}$' then raise exception 'Invalid picture' using errcode='22023';end if;
 image_bytes:=decode(p_payload,'base64');
 if octet_length(image_bytes) not between 64 and 300000 then raise exception 'Invalid PNG' using errcode='22023';end if;
 if substring(image_bytes from 1 for 33) not in (decode('89504e470d0a1a0a0000000d4948445200000100000001000802000000d3103f31','hex'),decode('89504e470d0a1a0a0000000d49484452000001000000010008060000005c72a866','hex')) or substring(image_bytes from 38 for 4)<>decode('49444154','hex') or substring(image_bytes from octet_length(image_bytes)-11 for 12)<>decode('0000000049454e44ae426082','hex') or octet_length(image_bytes)-57<>(get_byte(image_bytes,33)::bigint*16777216+get_byte(image_bytes,34)*65536+get_byte(image_bytes,35)*256+get_byte(image_bytes,36)) then raise exception 'Invalid PNG container' using errcode='22023';end if;
 perform 1 from public.profiles where id=actor for update;
 if (select count(*) from newsroom_private.reader_avatar_requests where account_id=actor and created_at>clock_timestamp()-interval '24 hours')>=3 then raise exception 'Upload limit' using errcode='40001';end if;
 update newsroom_private.reader_avatar_requests set status='superseded',payload=null where account_id=actor and status='pending';
 insert into newsroom_private.reader_avatar_requests(account_id,payload) values(actor,image_bytes) returning id into new_id;
 return newsroom_private.reader_avatar_status();
end;$fn$;
create function newsroom_private.reader_avatar_queue(p_page integer)
returns jsonb language plpgsql stable security definer set search_path='' as $fn$
declare result jsonb;
begin
 if not newsroom_private.reader_avatar_staff(false) then raise exception 'Moderation unavailable' using errcode='42501';end if;
 if p_page is null or p_page not between 0 and 100 then raise exception 'Invalid page' using errcode='22023';end if;
 select jsonb_build_object('items',coalesce(jsonb_agg(jsonb_build_object('id',q.id,'name',q.display_name,'createdAt',q.created_at) order by q.created_at,q.id),'[]'::jsonb),'canModerate',newsroom_private.reader_avatar_staff(true)) into result
 from (select r.id,coalesce(nullif(btrim(p.display_name),''),'Reader') as display_name,r.created_at from newsroom_private.reader_avatar_requests r join public.profiles p on p.id=r.account_id where r.status='pending' order by r.created_at,r.id limit 20 offset p_page*20) q;
 return result;
end;$fn$;
create function newsroom_private.reader_avatar_review(p_id uuid,p_action text,p_reason text)
returns jsonb language plpgsql security definer set search_path='' as $fn$
declare actor uuid:=(select auth.uid()); account uuid;
begin
 if not newsroom_private.reader_avatar_staff(true) then raise exception 'Moderation unavailable' using errcode='42501';end if;
 if p_id is null or p_action is null or p_action not in ('approve','reject') or p_reason is null or length(btrim(p_reason)) not between 12 and 1000 or p_reason~'[[:cntrl:]]' then raise exception 'Invalid decision' using errcode='22023';end if;
 select account_id into account from newsroom_private.reader_avatar_requests where id=p_id;
 if account is null or account=actor then raise exception 'Moderation unavailable' using errcode='42501';end if;
 perform 1 from public.profiles where id=account for update;
 if not exists(select 1 from newsroom_private.reader_avatar_requests where id=p_id and status='pending') then raise exception 'Picture changed' using errcode='40001';end if;
 if p_action='approve' then
  update newsroom_private.reader_avatar_requests set status='superseded',payload=null where account_id=account and status='approved';
  update newsroom_private.reader_avatar_requests set status='approved',reviewed_at=clock_timestamp(),reviewer=actor,reason=btrim(p_reason) where id=p_id;
  update public.profiles set image='/api/reader-avatar/'||p_id::text,updated_at=clock_timestamp() where id=account;
 else
  update newsroom_private.reader_avatar_requests set status='rejected',payload=null,reviewed_at=clock_timestamp(),reviewer=actor,reason=btrim(p_reason) where id=p_id;
 end if;
 return jsonb_build_object('id',p_id,'status',case when p_action='approve' then 'approved' else 'rejected' end);
end;$fn$;
create function newsroom_private.reader_avatar_image(p_id uuid,p_private boolean)
returns text language plpgsql stable security definer set search_path='' as $fn$
declare result text;
begin
 if p_private then
  select encode(r.payload,'base64') into result from newsroom_private.reader_avatar_requests r where r.id=p_id and r.status='pending' and ((r.account_id=(select auth.uid()) and newsroom_private.reader_account_allowed()) or newsroom_private.reader_avatar_staff(false));
 else
  select encode(r.payload,'base64') into result from newsroom_private.reader_avatar_requests r join public.profiles p on p.id=r.account_id where r.id=p_id and r.status='approved' and p.image='/api/reader-avatar/'||r.id::text;
 end if;
 return result;
end;$fn$;

-- Existing reader RPC: keep the old choices compatible; new presets never
-- accept a URL. Switching to a preset/default cancels any pending upload.
create or replace function newsroom_private.save_reader_account(p_expected timestamptz,p_name text,p_locale text,p_avatar text)
returns jsonb language plpgsql security definer set search_path='' set timezone='UTC' as $fn$
declare actor uuid:=(select auth.uid()); preset text;
begin
 if not newsroom_private.reader_account_allowed() then raise exception 'Account unavailable' using errcode='42501';end if;
 preset:=newsroom_private.reader_avatar_preset(p_avatar);
 if p_expected is null or not isfinite(p_expected) or p_name is null or char_length(btrim(p_name)) not between 1 and 80 or p_name~'[[:cntrl:]]'
 or p_locale is null or p_locale not in ('en','es') or p_avatar is null or (p_avatar not in ('keep','initials','ocean','sun','island') and preset is null) then raise exception 'Invalid profile' using errcode='22023';end if;
 update public.profiles set display_name=btrim(p_name),preferred_locale=p_locale,
 image=case when p_avatar='keep' then image when p_avatar='initials' then null when preset is not null then preset else '/avatars/reader-'||p_avatar||'.svg' end,
 updated_at=clock_timestamp() where id=actor and updated_at=p_expected;
 if not found then raise exception 'Profile changed' using errcode='40001';end if;
 if p_avatar<>'keep' then update newsroom_private.reader_avatar_requests set status='superseded',payload=null where account_id=actor and status in ('pending','approved');end if;
 return newsroom_private.read_reader_account();
end;$fn$;
create function public.reader_avatar_status() returns jsonb language sql stable security invoker set search_path='' return newsroom_private.reader_avatar_status();
create function public.reader_avatar_submit(p_payload text) returns jsonb language sql security invoker set search_path='' return newsroom_private.reader_avatar_submit(p_payload);
create function public.staff_reader_avatar_queue(p_page integer) returns jsonb language sql stable security invoker set search_path='' return newsroom_private.reader_avatar_queue(p_page);
create function public.staff_reader_avatar_review(p_id uuid,p_action text,p_reason text) returns jsonb language sql security invoker set search_path='' return newsroom_private.reader_avatar_review(p_id,p_action,p_reason);
create function public.reader_avatar_image(p_id uuid,p_private boolean) returns text language sql stable security invoker set search_path='' return newsroom_private.reader_avatar_image(p_id,p_private);
revoke all on function newsroom_private.reader_avatar_status(),newsroom_private.reader_avatar_submit(text),newsroom_private.reader_avatar_queue(integer),newsroom_private.reader_avatar_review(uuid,text,text),newsroom_private.reader_avatar_image(uuid,boolean),public.reader_avatar_status(),public.reader_avatar_submit(text),public.staff_reader_avatar_queue(integer),public.staff_reader_avatar_review(uuid,text,text),public.reader_avatar_image(uuid,boolean) from public,anon,authenticated,service_role;
grant execute on function newsroom_private.reader_avatar_status(),newsroom_private.reader_avatar_submit(text),newsroom_private.reader_avatar_queue(integer),newsroom_private.reader_avatar_review(uuid,text,text),public.reader_avatar_status(),public.reader_avatar_submit(text),public.staff_reader_avatar_queue(integer),public.staff_reader_avatar_review(uuid,text,text) to authenticated;
grant execute on function newsroom_private.reader_avatar_image(uuid,boolean),public.reader_avatar_image(uuid,boolean) to anon,authenticated;
commit;
