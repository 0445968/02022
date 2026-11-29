-- CT18 candidate 60: version-bound, per-account receipts for live newsroom actions.
-- No copied content, recipients supplied by callers, external sends, or public grants.
begin;
create table newsroom_private.action_notification_receipts(
 reader_id uuid not null,
 source text not null check(source in ('polls','comments','work')),
 item_id uuid not null,
 revision integer not null check(revision>0),
 read_at timestamptz not null default clock_timestamp(),
 primary key(reader_id,source,item_id,revision)
);
alter table newsroom_private.action_notification_receipts enable row level security;
revoke all on newsroom_private.action_notification_receipts from public,anon,authenticated,service_role;
create function newsroom_private.action_notification_scope(p_source text,p_id uuid)
returns integer language plpgsql stable security invoker set search_path='' as $fn$
declare v integer; m uuid;
begin
 if not coalesce(public.staff_invite_verified_identity(auth.uid()) and newsroom_private.has_staff_permission('newsroom.access'),false) then return null;end if;
 if p_source='polls' then
  if not newsroom_private.poll_staff_allowed('poll.view_manage') then return null;end if;
  select version into v from newsroom_private.polls where id=p_id and status='in_review';
 elsif p_source='comments' then
  select moderation_revision into v from public.comments where id=p_id and status='pending' and newsroom_private.comment_scope_allowed(story_id,'read');
 elsif p_source='work' then
  m:=newsroom_private.work_actor();
  if m is null or not newsroom_private.work_permission(m,'assignment.view_assigned',true) then return null;end if;
  select a.revision into v from newsroom_private.work_assignments a where a.id=p_id and a.status in ('assigned','in_progress','blocked') and a.due_at<=statement_timestamp()+interval '48 hours'
   and exists(select 1 from newsroom_private.work_assignment_members am where am.assignment_id=a.id and am.membership_id=m);
 end if;
 return v;
end;$fn$;
revoke all on function newsroom_private.action_notification_scope(text,uuid) from public,anon,authenticated,service_role;
-- Batch only the actual visible preview keys. Recheck scope on each key before
-- reading any receipt. Never return inaccessible identifiers or content.
create function newsroom_private.read_action_notification_receipts(p_items jsonb)
returns jsonb language plpgsql stable security definer set search_path='' as $fn$
declare item jsonb; src text; iid uuid; v integer; stamp timestamptz; result jsonb:='[]';
begin
 if not coalesce(public.staff_invite_verified_identity(auth.uid()) and newsroom_private.has_staff_permission('newsroom.access'),false) then raise exception 'Inbox unavailable' using errcode='42501';end if;
 if p_items is null or jsonb_typeof(p_items)<>'array' then raise exception 'Invalid items' using errcode='22023';end if;
 if jsonb_array_length(p_items)>50 then raise exception 'Too many items' using errcode='22023';end if;
 for item in select value from jsonb_array_elements(p_items) loop
  if jsonb_typeof(item)<>'object' or not (item ? 'source' and item ? 'id') or item-'source'-'id'<>'{}'::jsonb or coalesce(item->>'source','') not in ('polls','comments','work') or coalesce(item->>'id','') !~* '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$' then raise exception 'Invalid item' using errcode='22023';end if;
  src:=item->>'source'; iid:=(item->>'id')::uuid;
  v:=newsroom_private.action_notification_scope(src,iid);
  if v is not null then
   select read_at into stamp from newsroom_private.action_notification_receipts where reader_id=auth.uid() and source=src and item_id=iid and revision=v;
   result:=result||jsonb_build_array(jsonb_build_object('source',src,'id',iid,'revision',v,'readAt',stamp));
  end if;
 end loop;
 return result;
end;$fn$;
create function newsroom_private.mark_action_notification_read(p_source text,p_id uuid,p_revision integer)
returns jsonb language plpgsql security definer set search_path='' as $fn$
declare v integer; stamp timestamptz;
begin
 if p_source is null or p_source not in ('polls','comments','work') or p_id is null or p_revision is null or p_revision<1 then raise exception 'Invalid item' using errcode='22023';end if;
 perform pg_advisory_xact_lock(202611,2302);
 v:=newsroom_private.action_notification_scope(p_source,p_id);
 if v is null then raise exception 'Inbox item unavailable' using errcode='42501';end if;
 if v<>p_revision then raise exception 'Inbox item changed' using errcode='40001';end if;
 insert into newsroom_private.action_notification_receipts(reader_id,source,item_id,revision) values(auth.uid(),p_source,p_id,v) on conflict do nothing;
 select read_at into strict stamp from newsroom_private.action_notification_receipts where reader_id=auth.uid() and source=p_source and item_id=p_id and revision=v;
 return jsonb_build_object('source',p_source,'id',p_id,'revision',v,'readAt',stamp);
end;$fn$;
create function public.staff_read_action_notification_receipts(p_items jsonb) returns jsonb language sql stable security invoker set search_path='' as $fn$ select newsroom_private.read_action_notification_receipts(p_items) $fn$;
create function public.staff_mark_action_notification_read(p_source text,p_id uuid,p_revision integer) returns jsonb language sql security invoker set search_path='' as $fn$ select newsroom_private.mark_action_notification_read(p_source,p_id,p_revision) $fn$;
revoke all on function newsroom_private.read_action_notification_receipts(jsonb),newsroom_private.mark_action_notification_read(text,uuid,integer),public.staff_read_action_notification_receipts(jsonb),public.staff_mark_action_notification_read(text,uuid,integer) from public,anon,authenticated,service_role;
grant execute on function newsroom_private.read_action_notification_receipts(jsonb),newsroom_private.mark_action_notification_read(text,uuid,integer),public.staff_read_action_notification_receipts(jsonb),public.staff_mark_action_notification_read(text,uuid,integer) to authenticated;
-- Exact unread totals for currently accessible, acknowledged workflow sources.
-- Story requests have no read receipt: they are actions, not unread notices.
create function newsroom_private.count_action_notifications(p_sources text[])
returns jsonb language plpgsql stable security definer set search_path='' as $fn$
declare m uuid; actor uuid:=auth.uid(); polls bigint:=0; comments bigint:=0; work bigint:=0; feedback bigint:=0;
begin
 if not coalesce(public.staff_invite_verified_identity(actor) and newsroom_private.has_staff_permission('newsroom.access'),false) then raise exception 'Inbox unavailable' using errcode='42501';end if;
 if p_sources is null or cardinality(p_sources)>4 or exists(select 1 from unnest(p_sources) s where s is null or s not in ('polls','comments','work','feedback')) then raise exception 'Invalid sources' using errcode='22023';end if;
 if 'polls'=any(p_sources) and newsroom_private.poll_staff_allowed('poll.view_manage') then
  select count(*) into polls from newsroom_private.polls p where p.status='in_review' and not exists(select 1 from newsroom_private.action_notification_receipts r where r.reader_id=actor and r.source='polls' and r.item_id=p.id and r.revision=p.version);
 end if;
 if 'comments'=any(p_sources) then
  select count(*) into comments from public.comments c where c.status='pending' and newsroom_private.comment_scope_allowed(c.story_id,'read') and not exists(select 1 from newsroom_private.action_notification_receipts r where r.reader_id=actor and r.source='comments' and r.item_id=c.id and r.revision=c.moderation_revision);
 end if;
 if 'work'=any(p_sources) then
  m:=newsroom_private.work_actor();
  if m is not null and newsroom_private.work_permission(m,'assignment.view_assigned',true) then
   select count(*) into work from newsroom_private.work_assignments a where a.status in ('assigned','in_progress','blocked') and a.due_at<=statement_timestamp()+interval '48 hours'
    and exists(select 1 from newsroom_private.work_assignment_members am where am.assignment_id=a.id and am.membership_id=m)
    and not exists(select 1 from newsroom_private.action_notification_receipts r where r.reader_id=actor and r.source='work' and r.item_id=a.id and r.revision=a.revision);
  end if;
 end if;
 if 'feedback'=any(p_sources) then
  select count(*) into feedback from newsroom_private.story_review_requests q join newsroom_private.story_review_decisions d on d.request_id=q.id
  where q.requested_by=actor and newsroom_private.review_feedback_allowed(q.id) and not exists(select 1 from newsroom_private.review_feedback_receipts r where r.request_id=q.id and r.reader_id=actor);
 end if;
 return jsonb_build_object('polls',polls,'comments',comments,'work',work,'feedback',feedback,'total',polls+comments+work+feedback);
end;$fn$;
create function public.staff_count_action_notifications(p_sources text[]) returns jsonb language sql stable security invoker set search_path='' as $fn$ select newsroom_private.count_action_notifications(p_sources) $fn$;
revoke all on function newsroom_private.count_action_notifications(text[]),public.staff_count_action_notifications(text[]) from public,anon,authenticated,service_role;
grant execute on function newsroom_private.count_action_notifications(text[]),public.staff_count_action_notifications(text[]) to authenticated;

-- Personal acknowledgement history, not a copied workflow event log.
-- Current authorization is rechecked even for resolved or superseded actions.
create index ct18_receipts_reader_history on newsroom_private.action_notification_receipts(reader_id,read_at desc,source,item_id,revision);
create function newsroom_private.read_action_notification_history(p_sources text[],p_page integer)
returns jsonb language plpgsql stable security definer set search_path='' as $fn$
declare actor uuid:=auth.uid(); m uuid; result jsonb;
begin
 if not coalesce(public.staff_invite_verified_identity(actor) and newsroom_private.has_staff_permission('newsroom.access'),false) then raise exception 'Inbox unavailable' using errcode='42501';end if;
 if p_sources is null or cardinality(p_sources)>3 or exists(select 1 from unnest(p_sources) s where s is null or s not in ('polls','comments','work')) or p_page is null or p_page not between 0 and 200 then raise exception 'Invalid history page' using errcode='22023';end if;
 m:=newsroom_private.work_actor();
 with eligible as (
  select r.source,r.item_id,r.revision,r.read_at
  from newsroom_private.action_notification_receipts r
  where r.reader_id=actor and r.source=any(p_sources) and (
   (r.source='polls' and newsroom_private.poll_staff_allowed('poll.view_manage') and exists(select 1 from newsroom_private.polls p where p.id=r.item_id))
   or (r.source='comments' and exists(select 1 from public.comments c where c.id=r.item_id and newsroom_private.comment_scope_allowed(c.story_id,'read')))
   or (r.source='work' and m is not null and newsroom_private.work_permission(m,'assignment.view_assigned',true) and exists(select 1 from newsroom_private.work_assignment_members a where a.assignment_id=r.item_id and a.membership_id=m))
  )
 ), paged as (
  select * from eligible order by read_at desc,source,item_id,revision desc offset p_page*50 limit 51
 )
 select coalesce(jsonb_agg(jsonb_build_object('source',source,'id',item_id,'revision',revision,'readAt',read_at) order by read_at desc,source,item_id,revision desc),'[]'::jsonb) into result from paged;
 return result;
end;$fn$;
create function public.staff_read_action_notification_history(p_sources text[],p_page integer) returns jsonb language sql stable security invoker set search_path='' as $fn$ select newsroom_private.read_action_notification_history(p_sources,p_page) $fn$;
revoke all on function newsroom_private.read_action_notification_history(text[],integer),public.staff_read_action_notification_history(text[],integer) from public,anon,authenticated,service_role;
grant execute on function newsroom_private.read_action_notification_history(text[],integer),public.staff_read_action_notification_history(text[],integer) to authenticated;

commit;
