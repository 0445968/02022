-- PCR-06A: staged only, after the verified 60-file manifest.
-- Deliberately empty activation table. No identity selection, grant, or hosted
-- mutation in this candidate. Future approved DBA activation must record reason.
begin;
create table newsroom_private.pcr_owner_release_settings(
 singleton boolean primary key default true check(singleton),
 owner_auth_id uuid not null references auth.users(id) on delete restrict,
 archive_enabled boolean not null default false,
 activation_reason text not null check(length(btrim(activation_reason)) between 12 and 1000 and activation_reason !~ '[[:cntrl:]]'),
 activated_at timestamptz not null default clock_timestamp()
);
alter table newsroom_private.pcr_owner_release_settings enable row level security;
revoke all on newsroom_private.pcr_owner_release_settings from public,anon,authenticated,service_role;
-- New historical imports keep actual publication time and a separate,
-- immutable source-date marker. Existing legacy records receive NULL; no
-- published_at, byline, or original date backfill is performed.
alter table public.stories add column pcr_archive_original_at timestamptz;
alter table public.stories add column pcr_feed_at timestamptz
 generated always as (coalesce(pcr_archive_original_at,published_at)) stored;
create index pcr_stories_public_feed_idx on public.stories(pcr_feed_at desc,id)
 where status='published' and access_level='public';
create table newsroom_private.pcr_owner_publication_events(
 request_id uuid primary key,
 story_id uuid not null,
 kind text not null check(kind in ('draft','revision')),
 fingerprint text not null check(fingerprint~'^[0-9a-f]{64}$'),
 actor uuid not null references auth.users(id) on delete restrict,
 reason text not null check(length(btrim(reason)) between 12 and 1000 and reason !~ '[[:cntrl:]]'),
 published_at timestamptz not null default clock_timestamp()
);
alter table newsroom_private.pcr_owner_publication_events enable row level security;
revoke all on newsroom_private.pcr_owner_publication_events from public,anon,authenticated,service_role;

-- Explicit owner identity plus only one active membership. No legacy profile
-- flags, JWT metadata, delegated overrides, or environment flag authorization.
create function newsroom_private.pcr_owner_release_allowed(p_actor uuid)
returns boolean language sql stable security invoker set search_path='' as $fn$
 select p_actor is not null and p_actor=auth.uid()
 and coalesce(public.staff_invite_verified_identity(p_actor),false)
 and exists(select 1 from newsroom_private.pcr_owner_release_settings c where c.singleton and c.owner_auth_id=p_actor)
 and (select count(*) from public.staff_memberships where status='active')=1
 and exists(select 1 from public.staff_memberships m
  join public.staff_member_roles mr on mr.membership_id=m.id
  join public.staff_role_presets p on p.id=mr.role_preset_id
  where m.auth_user_id=p_actor and m.status='active' and m.member_type='employee'
  and m.expires_at is null and mr.expires_at is null and p.role_key='owner')
 and newsroom_private.publication_actor_permission(p_actor,'newsroom.access')
$fn$;
revoke all on function newsroom_private.pcr_owner_release_allowed(uuid) from public,anon,authenticated,service_role;

-- Only the exact authorized transaction-bound publication may establish an
-- archive marker. It is never writable as ordinary draft/revision metadata.
create function newsroom_private.pcr_guard_archive_provenance()
returns trigger language plpgsql security definer set search_path='' set timezone='UTC' as $fn$
begin
 if tg_op='INSERT' then
  if new.pcr_archive_original_at is not null then raise exception 'Archive import permit required' using errcode='42501';end if;
  return new;
 end if;
 if old.pcr_archive_original_at is not null then
  if new.pcr_archive_original_at is distinct from old.pcr_archive_original_at
   or new.originally_published_at is distinct from old.originally_published_at
  then raise exception 'Archive publication provenance is immutable' using errcode='42501';end if;
 elsif new.pcr_archive_original_at is not null then
  if old.status<>'draft' or new.status<>'published' or old.published_at is not null
   or old.originally_published_at is null
   or new.originally_published_at is distinct from old.originally_published_at
   or new.pcr_archive_original_at is distinct from old.originally_published_at::timestamptz
   or not isfinite(new.pcr_archive_original_at) or new.pcr_archive_original_at>statement_timestamp()
   or not coalesce(newsroom_private.pcr_owner_release_allowed(auth.uid()),false)
   or not exists(select 1 from newsroom_private.pcr_owner_release_settings where singleton and archive_enabled)
   or not newsroom_private.publication_permitted(new.id)
  then raise exception 'Archive import permit required' using errcode='42501';end if;
 end if;
 return new;
end;$fn$;
revoke all on function newsroom_private.pcr_guard_archive_provenance() from public,anon,authenticated,service_role;
create trigger pcr_archive_provenance before insert or update on public.stories
 for each row execute function newsroom_private.pcr_guard_archive_provenance();

create function newsroom_private.pcr_owner_publish_scope(p_actor uuid,p_story uuid,p_kind text)
returns boolean language sql stable security invoker set search_path='' as $fn$
 select p_kind in ('draft','revision')
 and newsroom_private.pcr_owner_release_allowed(p_actor)
 and newsroom_private.publication_actor_permission(p_actor,'story.publish',p_story)
 and newsroom_private.publication_actor_permission(p_actor,'story.edit_all',p_story)
 and newsroom_private.publication_actor_permission(p_actor,'story.view_all',p_story)
 and (p_kind='draft' or (newsroom_private.publication_actor_permission(p_actor,'revision.view',p_story)
 and newsroom_private.publication_actor_permission(p_actor,'revision.publish',p_story)))
$fn$;
revoke all on function newsroom_private.pcr_owner_publish_scope(uuid,uuid,text) from public,anon,authenticated,service_role;

create function newsroom_private.pcr_owner_publish_eligible(p_story uuid,p_kind text)
returns boolean language sql stable security invoker set search_path='' as $fn$
 select newsroom_private.pcr_owner_publish_scope(auth.uid(),p_story,p_kind)
 and exists(select 1 from public.stories s where s.id=p_story and s.access_level::text='public'
  and ((p_kind='draft' and s.status='draft' and s.published_at is null and (s.originally_published_at is null or
    (exists(select 1 from newsroom_private.pcr_owner_release_settings where singleton and archive_enabled)
     and isfinite(s.originally_published_at::timestamptz) and s.originally_published_at::timestamptz<=statement_timestamp())))
   or (p_kind='revision' and s.status='published' and exists(
    select 1 from public.story_revisions r where r.story_id=s.id and r.status='draft'
    and r.access_level::text='public' and r.originally_published_at is not distinct from s.originally_published_at))))
 -- Preserve final CT16 translation restrictions and scheduling isolation.
 and not exists(select 1 from newsroom_private.story_translation_links l where l.target_id=p_story)
 and not exists(select 1 from newsroom_private.story_translation_events a where a.source_id=p_story and a.action='access'
  and not exists(select 1 from newsroom_private.publication_events e where e.story_id=p_story and e.published_at>=a.created_at))
 and not exists(select 1 from newsroom_private.reviewed_publication_schedules q where q.story_id=p_story and q.state in ('pending','blocked'))
$fn$;
revoke all on function newsroom_private.pcr_owner_publish_eligible(uuid,text) from public,anon,authenticated,service_role;

create function newsroom_private.pcr_read_owner_publish(p_story uuid,p_kind text)
returns boolean language sql stable security definer set search_path='' as $fn$
 select coalesce(newsroom_private.pcr_owner_publish_eligible(p_story,p_kind),false)
$fn$;
create function public.staff_pcr_can_publish(p_story uuid,p_kind text)
returns boolean language sql stable security invoker set search_path='' as $fn$
 select newsroom_private.pcr_read_owner_publish(p_story,p_kind)
$fn$;

-- New separate operation: leaves ordinary self-publication and independent
-- approval functions untouched. Never rewrites creator or author to qualify.
-- Historical publication is independently gated by archive_enabled (default false).
-- Schedule execution remains intentionally deferred.
create function newsroom_private.pcr_publish_owner_story(p_story uuid,p_kind text,p_request uuid,p_fingerprint text,p_reason text)
returns jsonb language plpgsql security definer set search_path='' set timezone='UTC' as $fn$
declare actor uuid:=auth.uid(); snap jsonb; s public.stories%rowtype;
 r public.story_revisions%rowtype; previous newsroom_private.pcr_owner_publication_events%rowtype;
begin
 if p_story is null or p_request is null or p_kind is null or p_kind not in ('draft','revision')
 or p_fingerprint is null or p_fingerprint!~'^[0-9a-f]{64}$'
 or p_reason is null or length(btrim(p_reason)) not between 12 and 1000 or p_reason~'[[:cntrl:]]'
 then raise exception 'Invalid owner publication' using errcode='22023';end if;
 -- Share the existing authorization/publication serialization lock.
 perform pg_advisory_xact_lock(202611,2302);
 -- Prevent concurrent direct privileged staff membership/role/settings changes.
 lock table public.staff_memberships,public.staff_member_roles,newsroom_private.pcr_owner_release_settings in share mode;
 if not coalesce(newsroom_private.pcr_owner_publish_scope(actor,p_story,p_kind),false)
 then raise exception 'Owner publication unavailable' using errcode='42501';end if;
 select * into previous from newsroom_private.pcr_owner_publication_events where request_id=p_request;
 if found then
  if previous.actor is distinct from actor or previous.story_id is distinct from p_story
   or previous.kind is distinct from p_kind or previous.fingerprint is distinct from p_fingerprint
   or previous.reason is distinct from btrim(p_reason)
  then raise exception 'Request conflict' using errcode='40001';end if;
  return jsonb_build_object('storyId',p_story,'kind',p_kind,'requestId',p_request,'status','published','method','owner_editorial_publication');
 end if;
 snap:=newsroom_private.lock_review_snapshot(p_story,p_kind);
 if not coalesce(newsroom_private.pcr_owner_publish_eligible(p_story,p_kind),false)
 then raise exception 'Owner publication unavailable' using errcode='42501';end if;
 if snap is null or snap->>'status' is distinct from 'draft' or snap->>'fingerprint' is distinct from p_fingerprint
 then raise exception 'Saved copy changed; reload' using errcode='40001';end if;
 select * into s from public.stories where id=p_story;
 if p_kind='revision' then
  select * into r from public.story_revisions where story_id=p_story;
  perform newsroom_private.check_publication_media(r.body,r.featured_image_id,r.image_credit);
 else
  perform newsroom_private.check_publication_media(s.body,s.featured_image_id,s.image_credit);
 end if;
 insert into newsroom_private.publication_permits values(p_story,pg_current_xact_id(),pg_backend_pid(),actor);
 if p_kind='revision' then
  perform newsroom_private.apply_reviewed_revision(p_story,actor);
 else
  update public.stories set status='published',published_at=now(),scheduled_at=null,updated_by=actor,
   pcr_archive_original_at=s.originally_published_at::timestamptz
   where id=p_story and status='draft' returning * into s;
  if not found then raise exception 'Story changed' using errcode='40001';end if;
  insert into public.story_versions(story_id,headline,short_title,story_type,subheadline,summary,body,author_id,editor_id,language,primary_category_id,created_by)
  values(s.id,s.headline,s.short_title,s.story_type,s.subheadline,s.summary,s.body,s.author_id,s.editor_id,s.language,s.primary_category_id,actor);
 end if;
 insert into newsroom_private.pcr_owner_publication_events(request_id,story_id,kind,fingerprint,actor,reason)
 values(p_request,p_story,p_kind,p_fingerprint,actor,btrim(p_reason));
 delete from newsroom_private.publication_permits where story_id=p_story and transaction_id=pg_current_xact_id() and backend_pid=pg_backend_pid();
 return jsonb_build_object('storyId',p_story,'kind',p_kind,'requestId',p_request,'status','published','method','owner_editorial_publication');
end;$fn$;
create function public.staff_pcr_publish_story(p_story uuid,p_kind text,p_request uuid,p_fingerprint text,p_reason text)
returns jsonb language sql security invoker set search_path='' as $fn$
 select newsroom_private.pcr_publish_owner_story(p_story,p_kind,p_request,p_fingerprint,p_reason)
$fn$;
revoke all on function newsroom_private.pcr_read_owner_publish(uuid,text),public.staff_pcr_can_publish(uuid,text),
 newsroom_private.pcr_publish_owner_story(uuid,text,uuid,text,text),public.staff_pcr_publish_story(uuid,text,uuid,text,text)
 from public,anon,authenticated,service_role;
grant execute on function newsroom_private.pcr_read_owner_publish(uuid,text),public.staff_pcr_can_publish(uuid,text),
 newsroom_private.pcr_publish_owner_story(uuid,text,uuid,text,text),public.staff_pcr_publish_story(uuid,text,uuid,text,text)
 to authenticated;

-- When the explicit sole-owner activation row exists, the old delegated path
-- must not be usable as an alternative Data API entry point. Keep all final
-- CT16 own-scope/translation/scheduling checks, restore ordinary behavior
-- when an authorized DBA removes the activation row during team transition.
create or replace function newsroom_private.may_self_publish(p_story uuid,p_kind text)
returns boolean language sql stable security invoker set search_path='' as $fn$
 select not exists(select 1 from newsroom_private.pcr_owner_release_settings where singleton)
 and newsroom_private.editorial_own_privilege(auth.uid(),'story.publish_own_without_review')
 and newsroom_private.publication_actor_permission(auth.uid(),'story.publish',p_story)
 and newsroom_private.publication_actor_permission(auth.uid(),'story.edit_all',p_story)
 and newsroom_private.publication_actor_permission(auth.uid(),'story.view_all',p_story)
 and exists(select 1 from public.stories s where s.id=p_story and s.author_id=auth.uid() and s.created_by=auth.uid()
 and ((p_kind='draft' and s.status='draft') or (p_kind='revision' and s.status='published' and newsroom_private.publication_actor_permission(auth.uid(),'revision.view',p_story) and newsroom_private.publication_actor_permission(auth.uid(),'revision.publish',p_story)
 and exists(select 1 from public.story_revisions r where r.story_id=s.id and r.status='draft' and r.author_id=auth.uid() and r.created_by=auth.uid()))))
 and not exists(select 1 from newsroom_private.story_translation_links l where l.target_id=p_story)
 and not exists(select 1 from newsroom_private.story_translation_events a where a.source_id=p_story and a.action='access'
  and not exists(select 1 from newsroom_private.publication_events e where e.story_id=p_story and e.published_at>=a.created_at))
 and not exists(select 1 from newsroom_private.reviewed_publication_schedules q where q.story_id=p_story and q.state in ('pending','blocked'))
$fn$;
revoke all on function newsroom_private.may_self_publish(uuid,text) from public,anon,authenticated,service_role;

-- Preserve CT13 reply/privacy notices and ordinary new-story notices.
create or replace function newsroom_private.capture_reader_notice() returns trigger language plpgsql security definer set search_path='' as $fn$
declare parent_user uuid;
begin
 if tg_table_name='stories' then
  -- Imported archive copies are not new-news announcements.
  if new.pcr_archive_original_at is not null then return new;end if;
  if new.status='published' and new.published_at is not null and new.published_at<=statement_timestamp() and new.access_level::text='public' then
   if tg_op='INSERT' then
    insert into newsroom_private.reader_notice_events(kind,story_id) values('story',new.id) on conflict do nothing;
   elsif old.status is distinct from new.status or old.access_level is distinct from new.access_level then
    insert into newsroom_private.reader_notice_events(kind,story_id) values('story',new.id) on conflict do nothing;
   end if;
  end if;
 elsif tg_table_name='comments' then
  if new.status='published' and new.parent_id is not null and new.user_id is not null then
   select user_id into parent_user from public.comments where id=new.parent_id and story_id=new.story_id and status='published';
   if parent_user is not null and parent_user<>new.user_id and exists(select 1 from public.stories where id=new.story_id and status='published' and published_at<=statement_timestamp() and access_level::text='public') then
    insert into newsroom_private.reader_notice_events(kind,recipient,story_id,comment_id) values('reply',parent_user,new.story_id,new.id) on conflict do nothing;
   end if;
  end if;
 elsif tg_table_name='reader_privacy_requests' then
  if new.account_id is not null and old.status is distinct from new.status then
   insert into newsroom_private.reader_notice_events(kind,recipient,request_id,request_status) values('privacy',new.account_id,new.id,new.status) on conflict do nothing;
  end if;
 end if;
 return new;
end;$fn$;
commit;
