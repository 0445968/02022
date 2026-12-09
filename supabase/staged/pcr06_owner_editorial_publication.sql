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

-- Linked manual translations may be published only after the source is live,
-- current, public, in the expected language, and has the same original date.
-- The existing translation trigger independently checks the saved body and
-- locks/revalidates the source when the target is published.
create function newsroom_private.pcr_linked_translation_ready(p_story uuid)
returns boolean language sql stable security invoker set search_path='' set timezone='UTC' as $fn$
 select not exists(select 1 from newsroom_private.story_translation_links where target_id=p_story)
 or exists(
  select 1 from newsroom_private.story_translation_links l
  join public.stories src on src.id=l.source_id
  join public.stories tgt on tgt.id=l.target_id
  where l.target_id=p_story and l.retired_at is null
   and src.status='published' and src.published_at<=statement_timestamp()
   and src.access_level='public' and tgt.access_level='public'
   and src.language=l.source_language and tgt.language=l.target_language
   and tgt.originally_published_at is not distinct from src.originally_published_at
   and newsroom_private.translation_source_fingerprint(src.id)=l.draft_fingerprint
   and newsroom_private.publication_actor_permission(auth.uid(),'story.view_all',src.id)
   and not exists(select 1 from newsroom_private.story_translation_events a
     where a.source_id=src.id and a.action='access'
     and not exists(select 1 from newsroom_private.publication_events e where e.story_id=src.id and e.published_at>=a.created_at))
 );
$fn$;
revoke all on function newsroom_private.pcr_linked_translation_ready(uuid) from public,anon,authenticated,service_role;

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
 -- Keep final CT16 source/target integrity and scheduling isolation.
 and newsroom_private.pcr_linked_translation_ready(p_story)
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
-- Preserve existing archive-only comparison, excluding the new generated
-- value just as the existing generated search_vector is excluded. Abort the
-- rehearsal if the exact existing guard does not contain both expected clauses.
do $pcr$
declare body text; needle text:='array[''status'',''updated_at'',''updated_by'',''search_vector'']';
 replacement text:='array[''status'',''updated_at'',''updated_by'',''search_vector'',''pcr_feed_at'']';
begin
 body:=pg_get_functiondef('newsroom_private.guard_reviewed_live_story()'::regprocedure);
 if (length(body)-length(replace(body,needle,'')))/length(needle)<>2 then
  raise exception 'Unexpected live story guard definition; stop and inspect';
 end if;
 execute replace(body,needle,replacement);
end;$pcr$;

-- Preserve the existing manual translation creation contract, copying the
-- original publication date only for an explicitly activated sole Owner.
create or replace function newsroom_private.create_story_translation(p_source uuid,p_expected text,p_headline text,p_request uuid,p_reason text)
returns jsonb language plpgsql security definer set search_path='' set timezone='UTC' as $fn$
declare actor uuid:=auth.uid(); s public.stories%rowtype; target uuid; lang public.story_language; prior newsroom_private.story_translation_events%rowtype; cmd_hash text;
begin
 if p_source is null or p_request is null or p_expected is null or p_expected!~'^[a-f0-9]{64}$' or p_headline is null or length(btrim(p_headline)) not between 1 and 300 or p_headline~'[[:cntrl:]]' or p_reason is null or length(btrim(p_reason)) not between 12 and 500 or p_reason~'[[:cntrl:]]' then raise exception 'Invalid translation request' using errcode='22023';end if;
 perform pg_advisory_xact_lock(202611,2302);
 if not newsroom_private.translation_editor_allowed(p_source) or not newsroom_private.publication_actor_permission(actor,'story.create') then raise exception 'Translation creation denied' using errcode='42501';end if;
 cmd_hash:=encode(sha256(convert_to(jsonb_build_array('create',p_source,p_expected,btrim(p_headline),btrim(p_reason))::text,'UTF8')),'hex');
 select * into prior from newsroom_private.story_translation_events where request_id=p_request;
 if found then
  if prior.actor is distinct from actor or prior.source_id is distinct from p_source or prior.command_hash is distinct from cmd_hash then raise exception 'Request conflict' using errcode='40001';end if;
  return newsroom_private.read_story_translation(p_source);
 end if;
 select * into s from public.stories where id=p_source for update;
 if not found or s.status not in ('draft','published') or s.access_level not in ('public','registered') then raise exception 'Source unavailable' using errcode='42501';end if;
 if newsroom_private.translation_source_fingerprint(p_source) is distinct from p_expected then raise exception 'Source changed' using errcode='40001';end if;
 if exists(select 1 from newsroom_private.story_translation_links where source_id=p_source or target_id=p_source) then raise exception 'Story already linked' using errcode='40001';end if;
 lang:=case when s.language='en' then 'es'::public.story_language else 'en'::public.story_language end;
 -- A manual starting draft is deliberately blank, not a fake translation.
 -- Copy classification and rights metadata, preserve original attribution.
 target:=gen_random_uuid();
 insert into public.stories(id,slug,headline,body,language,status,access_level,story_type,author_id,editor_id,primary_category_id,island,featured_image_id,image_credit,originally_published_at,created_by,updated_by)
 values(target,'translation-'||target::text,btrim(p_headline),'{"type":"doc","content":[{"type":"paragraph"}]}'::jsonb,lang,'draft',s.access_level,s.story_type,s.author_id,s.editor_id,s.primary_category_id,s.island,s.featured_image_id,s.image_credit,case when newsroom_private.pcr_owner_release_allowed(actor) then s.originally_published_at else null end,actor,actor);
 insert into public.story_categories(story_id,category_id) select target,category_id from public.story_categories where story_id=p_source;
 insert into public.story_tags(story_id,tag_id) select target,tag_id from public.story_tags where story_id=p_source;
 insert into newsroom_private.story_translation_links(source_id,target_id,source_language,target_language,draft_fingerprint,created_by) values(p_source,target,s.language,lang,p_expected,actor);
 insert into newsroom_private.story_translation_events(request_id,source_id,actor,action,source_fingerprint,revision,reason,command_hash) values(p_request,p_source,actor,'create',p_expected,1,btrim(p_reason),cmd_hash);
 return newsroom_private.read_story_translation(p_source);
end;$fn$;

-- Scheduling is deliberately not part of initial owner activation. Keep
-- existing cancellation/health operations and normal team behavior unchanged.
create or replace function newsroom_private.create_reviewed_schedule(p_story uuid,p_kind text,p_request uuid,p_fingerprint text,p_due timestamptz)
returns jsonb language plpgsql security definer set search_path=''
as $fn$
begin
 if p_kind is null or p_kind not in ('draft','revision') or p_due is null or not isfinite(p_due)
 or p_due<=clock_timestamp() or p_due>clock_timestamp()+interval '1 year' then
  raise exception 'Invalid schedule time' using errcode='22023';end if;
 perform pg_advisory_xact_lock(202611,2302);
 if exists(select 1 from newsroom_private.pcr_owner_release_settings where singleton) then
  raise exception 'Owner scheduling is not enabled' using errcode='42501';end if;
 if not coalesce(newsroom_private.schedule_manager_allowed(p_story,p_kind),false) then
  raise exception 'Schedule unavailable' using errcode='42501';end if;
 if exists(select 1 from newsroom_private.reviewed_publication_schedules where story_id=p_story and state in ('pending','blocked')) then
  raise exception 'Cancel existing schedule first' using errcode='40001';end if;
 perform newsroom_private.validate_reviewed_publication(p_story,p_kind,p_request,p_fingerprint,(select auth.uid()));
 insert into newsroom_private.reviewed_publication_schedules(story_id,kind,request_id,fingerprint,due_at,authorized_by)
 values(p_story,p_kind,p_request,p_fingerprint,p_due,(select auth.uid()));
 return newsroom_private.read_reviewed_schedule(p_story,p_kind);
end;
$fn$;

create or replace function newsroom_private.run_due_reviewed_publications(p_limit integer default 5)
returns jsonb language plpgsql security invoker set search_path='' set lock_timeout='3s'
as $fn$
declare item newsroom_private.reviewed_publication_schedules%rowtype;
 done integer:=0; blocked integer:=0; retried integer:=0; code text; retryable boolean; started timestamptz;
begin
 if current_user<>'postgres' or session_user<>'postgres' or (select auth.uid()) is not null then
  raise exception 'Scheduler unavailable' using errcode='42501';end if;
 if p_limit is null or p_limit not between 1 and 10 then raise exception 'Invalid batch size' using errcode='22023';end if;
 if not pg_try_advisory_xact_lock(202611,2302) then
  return jsonb_build_object('published',0,'blocked',0,'retried',0,'busy',true,'paused',false);end if;
 if exists(select 1 from newsroom_private.pcr_owner_release_settings where singleton)
 or not coalesce((select enabled from newsroom_private.scheduler_control where singleton),false) then
  return jsonb_build_object('published',0,'blocked',0,'retried',0,'busy',false,'paused',true);end if;
 started:=clock_timestamp();
 for item in select * from newsroom_private.reviewed_publication_schedules
 where state='pending' and due_at<=clock_timestamp()
 and (next_attempt_at is null or next_attempt_at<=clock_timestamp())
 order by due_at,id limit p_limit for update skip locked loop
  begin
   perform newsroom_private.apply_validated_publication(item.story_id,item.kind,item.request_id,item.fingerprint,item.authorized_by,item.id);
   update newsroom_private.reviewed_publication_schedules set next_attempt_at=null where id=item.id and state='published';
   done:=done+1;
  exception when others then
   -- All publication effects rolled back in this subtransaction. Never retry
   -- 40001: the shared validator intentionally uses it for stale approval.
   -- Query cancellation/transaction-wide failures still abort the whole run.
   get stacked diagnostics code=returned_sqlstate;
   retryable:=code in ('40P01','55P03');
   if retryable and item.retry_count<3 then
    update newsroom_private.reviewed_publication_schedules
     set retry_count=item.retry_count+1,last_retry_code=code,
         next_attempt_at=clock_timestamp()+make_interval(mins=>case item.retry_count when 0 then 1 when 1 then 2 else 4 end)
     where id=item.id and state='pending';
    retried:=retried+1;
   else
    update newsroom_private.reviewed_publication_schedules
     set state='blocked',ended_at=clock_timestamp(),failure_code=code,next_attempt_at=null,
         retry_count=item.retry_count+case when retryable then 1 else 0 end,
         last_retry_code=case when retryable then code else item.last_retry_code end
     where id=item.id and state='pending';
    blocked:=blocked+1;
   end if;
  end;
 end loop;
 insert into newsroom_private.scheduler_run_history(started_at,finished_at,batch_limit,published,blocked,retried)
 values(started,clock_timestamp(),p_limit,done,blocked,retried);
 return jsonb_build_object('published',done,'blocked',blocked,'retried',retried,'busy',false,'paused',false);
end;
$fn$;

-- Owner publication has its own audit trail, never a fabricated independent
-- review. Public pairs recognize both valid publication histories while
-- retaining the original current-source, language, audience and live checks.
create or replace function newsroom_private.public_story_translation_pairs(p_ids uuid[])
returns jsonb language plpgsql stable security definer set search_path='' set timezone='UTC' as $fn$
declare result jsonb;
begin
 if p_ids is null or cardinality(p_ids)>100 or array_position(p_ids,null) is not null then raise exception 'Invalid translation lookup' using errcode='22023';end if;
 with pairs as (
  select l.*,s.slug source_slug,t.slug target_slug,
   l.published_fingerprint is not null and l.published_fingerprint=newsroom_private.translation_source_fingerprint(s.id) as is_current
  from newsroom_private.story_translation_links l join public.stories s on s.id=l.source_id join public.stories t on t.id=l.target_id
  where l.retired_at is null and (l.source_id=any(p_ids) or l.target_id=any(p_ids)) and s.status='published' and t.status='published'
   and s.access_level='public' and t.access_level='public' and s.published_at<=statement_timestamp() and t.published_at<=statement_timestamp()
   and s.language=l.source_language and t.language=l.target_language
   and (exists(select 1 from newsroom_private.publication_events e where e.story_id=t.id and e.kind='draft')
     or exists(select 1 from newsroom_private.pcr_owner_publication_events e where e.story_id=t.id and e.kind='draft'))
 ), items as (
  select source_id story_id,source_id,case when is_current then jsonb_build_object('id',target_id,'slug',target_slug,'language',target_language) else null end counterpart from pairs where source_id=any(p_ids)
  union all select target_id,source_id,case when is_current then jsonb_build_object('id',source_id,'slug',source_slug,'language',source_language) else null end from pairs where target_id=any(p_ids)
 )
 select coalesce(jsonb_agg(jsonb_build_object('storyId',story_id,'sourceId',source_id,'counterpart',counterpart) order by story_id),'[]'::jsonb) into result from items;
 return result;
end;$fn$;
commit;
