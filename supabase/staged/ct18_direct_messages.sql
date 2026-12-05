-- CT18-D5 staged candidate: direct staff messaging with per-membership visibility.
begin;
create table newsroom_private.direct_conversations(
 id uuid primary key default gen_random_uuid(),
 member_a uuid not null references public.staff_memberships(id) on delete cascade,
 member_b uuid not null references public.staff_memberships(id) on delete cascade,
 created_at timestamptz not null default clock_timestamp(),
 check(member_a<member_b),unique(member_a,member_b)
);
create table newsroom_private.direct_messages(
 id uuid primary key,
 conversation_id uuid not null references newsroom_private.direct_conversations(id) on delete cascade,
 sender_id uuid not null references public.staff_memberships(id) on delete cascade,
 body text not null check(length(btrim(body)) between 1 and 4000),
 sent_at timestamptz not null default clock_timestamp()
);
create index ct18_direct_messages_sender_rate on newsroom_private.direct_messages(sender_id,sent_at desc);
create index ct18_direct_conversations_member_b on newsroom_private.direct_conversations(member_b);
create index ct18_direct_messages_order on newsroom_private.direct_messages(conversation_id,sent_at desc,id desc);
create table newsroom_private.direct_preferences(
 conversation_id uuid not null references newsroom_private.direct_conversations(id) on delete cascade,
 membership_id uuid not null references public.staff_memberships(id) on delete cascade,
 pinned boolean not null default false,
 read_through timestamptz,
 primary key(conversation_id,membership_id)
);
alter table newsroom_private.direct_conversations enable row level security;
alter table newsroom_private.direct_messages enable row level security;
alter table newsroom_private.direct_preferences enable row level security;
revoke all on newsroom_private.direct_conversations,newsroom_private.direct_messages,newsroom_private.direct_preferences from public,anon,authenticated,service_role;
create function newsroom_private.message_actor() returns uuid language plpgsql stable security invoker set search_path='' as $fn$
declare m uuid;
begin
 if not coalesce(public.staff_invite_verified_identity(auth.uid()) and newsroom_private.has_staff_permission('newsroom.access'),false) then raise exception 'Messaging unavailable' using errcode='42501';end if;
 m:=newsroom_private.work_actor();
 if m is null or public.staff_onboarding_actor_membership(auth.uid()) is distinct from m or not exists(select 1 from public.staff_onboarding_profiles p where p.membership_id=m) then raise exception 'Messaging unavailable' using errcode='42501';end if;
 return m;
end;$fn$;
-- No directory emails or auth identifiers. Only active verified onboarded memberships.
create function newsroom_private.message_peer_active(p_member uuid) returns boolean language sql stable security invoker set search_path='' as $fn$
 select exists(select 1 from public.staff_memberships m join public.staff_onboarding_profiles p on p.membership_id=m.id
 where m.id=p_member and m.status='active' and (m.expires_at is null or m.expires_at>statement_timestamp()) and public.staff_onboarding_actor_membership(m.auth_user_id)=m.id)
$fn$;
create function newsroom_private.read_direct_inbox(p_conversation uuid,p_before timestamptz,p_before_id uuid)
returns jsonb language plpgsql stable security definer set search_path='' as $fn$
declare m uuid:=newsroom_private.message_actor(); inbox jsonb; peers jsonb; messages jsonb:='[]'; peer uuid;
begin
 if (p_before is null)<>(p_before_id is null) then raise exception 'Invalid cursor' using errcode='22023';end if;
 if p_conversation is not null then
  select case when c.member_a=m then c.member_b else c.member_a end into peer from newsroom_private.direct_conversations c where c.id=p_conversation and m in (c.member_a,c.member_b);
  if not found then raise exception 'Conversation unavailable' using errcode='42501';end if;
  select coalesce(jsonb_agg(jsonb_build_object('id',id,'body',body,'mine',sender_id=m,'sentAt',sent_at) order by sent_at desc,id desc),'[]'::jsonb) into messages
  from (select d.* from newsroom_private.direct_messages d where conversation_id=p_conversation and (p_before is null or (sent_at,id)<(p_before,p_before_id)) order by sent_at desc,id desc limit 51) x;
 end if;
 with entries as (
  select c.id,coalesce(p.display_name,'Former staff member') as name,coalesce(pref.pinned,false) as pinned,
   coalesce(last_message.sent_at,c.created_at) as activity,
   (select count(*) from newsroom_private.direct_messages d where d.conversation_id=c.id and d.sender_id<>m and (pref.read_through is null or d.sent_at>pref.read_through)) as unread,
   newsroom_private.message_peer_active(case when c.member_a=m then c.member_b else c.member_a end) as can_send
  from newsroom_private.direct_conversations c
  left join public.staff_onboarding_profiles p on p.membership_id=case when c.member_a=m then c.member_b else c.member_a end
  left join newsroom_private.direct_preferences pref on pref.conversation_id=c.id and pref.membership_id=m
  left join lateral(select sent_at from newsroom_private.direct_messages d where d.conversation_id=c.id order by sent_at desc,id desc limit 1) last_message on true
  where m in (c.member_a,c.member_b)
 )
 select coalesce(jsonb_agg(jsonb_build_object('id',id,'name',name,'pinned',pinned,'activity',activity,'unread',unread,'canSend',can_send) order by pinned desc,activity desc,id),'[]'::jsonb) into inbox
 from (select * from entries order by pinned desc,activity desc,id limit 100) e;
 select coalesce(jsonb_agg(jsonb_build_object('id',id,'name',name) order by name,id),'[]'::jsonb) into peers
 from (select a.id,p.display_name as name from public.staff_memberships a join public.staff_onboarding_profiles p on p.membership_id=a.id where a.id<>m and newsroom_private.message_peer_active(a.id) order by p.display_name,a.id limit 200) q;
 return jsonb_build_object('conversations',inbox,'peers',peers,'messages',messages,'selected',p_conversation,'canSend',case when peer is null then false else newsroom_private.message_peer_active(peer) end);
end;$fn$;
create function newsroom_private.change_direct_inbox(p_action text,p_id uuid,p_peer uuid,p_message uuid,p_body text,p_pinned boolean,p_read_message uuid)
returns jsonb language plpgsql security definer set search_path='' as $fn$
declare m uuid; peer uuid; cid uuid:=p_id; stamp timestamptz;
begin
 perform pg_advisory_xact_lock(202611,2302);
 m:=newsroom_private.message_actor();
 if p_action is null or p_action not in ('start','send','pin','read') then raise exception 'Invalid action' using errcode='22023';end if;
 if p_action='start' then
  if p_peer is null or p_peer=m or not newsroom_private.message_peer_active(p_peer) then raise exception 'Recipient unavailable' using errcode='42501';end if;
  insert into newsroom_private.direct_conversations(member_a,member_b) values(least(m,p_peer),greatest(m,p_peer)) on conflict(member_a,member_b) do nothing;
  select id into cid from newsroom_private.direct_conversations where member_a=least(m,p_peer) and member_b=greatest(m,p_peer);
 else
  select case when member_a=m then member_b else member_a end into peer from newsroom_private.direct_conversations where id=cid and m in (member_a,member_b);
  if not found then raise exception 'Conversation unavailable' using errcode='42501';end if;
  if p_action='send' then
   if not newsroom_private.message_peer_active(peer) then raise exception 'Recipient unavailable' using errcode='42501';end if;
   if p_message is null or p_body is null or length(btrim(p_body)) not between 1 and 4000 then raise exception 'Invalid message' using errcode='22023';end if;
   if exists(select 1 from newsroom_private.direct_messages where id=p_message and conversation_id=cid and sender_id=m and body=btrim(p_body)) then null;
   else
    if (select count(*) from newsroom_private.direct_messages where sender_id=m and sent_at>clock_timestamp()-interval '1 minute')>=30 then raise exception 'Message limit reached' using errcode='22023';end if;
    insert into newsroom_private.direct_messages(id,conversation_id,sender_id,body) values(p_message,cid,m,btrim(p_body));
   end if;
  elsif p_action='pin' then
   if p_pinned is null then raise exception 'Invalid pin' using errcode='22023';end if;
   insert into newsroom_private.direct_preferences(conversation_id,membership_id,pinned) values(cid,m,p_pinned) on conflict(conversation_id,membership_id) do update set pinned=excluded.pinned;
  else
   select sent_at into stamp from newsroom_private.direct_messages where conversation_id=cid and id=p_read_message;
   if not found then raise exception 'Message unavailable' using errcode='42501';end if;
   insert into newsroom_private.direct_preferences(conversation_id,membership_id,read_through) values(cid,m,stamp) on conflict(conversation_id,membership_id) do update set read_through=greatest(newsroom_private.direct_preferences.read_through,excluded.read_through);
  end if;
 end if;
 return newsroom_private.read_direct_inbox(cid,null,null);
end;$fn$;
create function public.staff_read_direct_inbox(p_conversation uuid,p_before timestamptz,p_before_id uuid) returns jsonb language sql stable security invoker set search_path='' as $fn$ select newsroom_private.read_direct_inbox(p_conversation,p_before,p_before_id) $fn$;
create function public.staff_change_direct_inbox(p_action text,p_id uuid,p_peer uuid,p_message uuid,p_body text,p_pinned boolean,p_read_message uuid) returns jsonb language sql security invoker set search_path='' as $fn$ select newsroom_private.change_direct_inbox(p_action,p_id,p_peer,p_message,p_body,p_pinned,p_read_message) $fn$;
revoke all on function newsroom_private.message_actor(),newsroom_private.message_peer_active(uuid),newsroom_private.read_direct_inbox(uuid,timestamptz,uuid),newsroom_private.change_direct_inbox(text,uuid,uuid,uuid,text,boolean,uuid),public.staff_read_direct_inbox(uuid,timestamptz,uuid),public.staff_change_direct_inbox(text,uuid,uuid,uuid,text,boolean,uuid) from public,anon,authenticated,service_role;
grant execute on function newsroom_private.read_direct_inbox(uuid,timestamptz,uuid),newsroom_private.change_direct_inbox(text,uuid,uuid,uuid,text,boolean,uuid),public.staff_read_direct_inbox(uuid,timestamptz,uuid),public.staff_change_direct_inbox(text,uuid,uuid,uuid,text,boolean,uuid) to authenticated;
commit;
