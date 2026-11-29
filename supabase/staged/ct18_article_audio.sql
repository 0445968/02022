-- CT18-D9b private audio intake candidate; never promote to public media.
begin;
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values ('article-audio','article-audio',false,10485760,array['audio/mpeg','audio/wav','audio/x-wav']::text[]);
create table newsroom_private.article_audio_assets(
 id uuid primary key default gen_random_uuid(),
 uploader uuid not null references auth.users(id),
 slot smallint not null check(slot between 1 and 10),
 mime_type text not null check(mime_type in ('audio/mpeg','audio/wav','audio/x-wav')),
 storage_path text generated always as ('drafts/'||uploader::text||'/'||id::text||case when mime_type='audio/mpeg' then '.mp3' else '.wav' end) stored,
 file_name text not null check(length(file_name) between 1 and 255),
 file_bytes integer not null check(file_bytes between 1 and 10485760),
 duration_seconds numeric not null check(duration_seconds>0 and duration_seconds<=7200),
 caption text not null check(length(caption)<=600),
 credit text not null check(length(credit)<=240),
 transcript text not null check(length(btrim(transcript)) between 1 and 20000),
 state text not null default 'reserved' check(state in ('reserved','pending','approved','rejected')),
 sha256 text check(sha256 ~ '^[0-9a-f]{64}$'),
 reviewer uuid references auth.users(id),
 rights_status text check(rights_status in ('owned','staff_created','licensed','public_domain','creative_commons')),
 rights_note text check(length(rights_note) between 10 and 4000),
 license_name text check(length(license_name)<=250),
 expires_at timestamptz,
 embargo_until timestamptz,
 reviewed_at timestamptz,
 created_at timestamptz not null default clock_timestamp(),
 unique(uploader,slot),unique(storage_path),
 check(state='reserved' or sha256 is not null),
 check(state not in ('approved','rejected') or (reviewer is not null and reviewer<>uploader and reviewed_at is not null and rights_note is not null)),
 check(state<>'approved' or (rights_status is not null and (rights_status not in ('licensed','creative_commons') or (length(btrim(coalesce(license_name,'')))>0 and length(btrim(credit))>0))))
);
alter table newsroom_private.article_audio_assets enable row level security;
revoke all on newsroom_private.article_audio_assets from public,anon,authenticated,service_role;
create function newsroom_private.audio_actor() returns boolean language sql stable security invoker set search_path='' as $fn$
 select coalesce(public.staff_invite_verified_identity(auth.uid()) and newsroom_private.has_staff_permission('newsroom.access'),false)
$fn$;
create function newsroom_private.audio_reviewer() returns boolean language sql stable security invoker set search_path='' as $fn$
 select newsroom_private.audio_actor() and newsroom_private.has_staff_permission('media.approve') and newsroom_private.has_staff_permission('media.edit_all') and newsroom_private.has_staff_permission('media.view_all')
$fn$;
create function newsroom_private.audio_object_allowed(p_path text,p_write boolean)
returns boolean language sql stable security definer set search_path='' as $fn$
 select newsroom_private.audio_actor() and exists(select 1 from newsroom_private.article_audio_assets a where a.storage_path=p_path and
  case when p_write then a.state='reserved' and a.uploader=auth.uid() and newsroom_private.has_staff_permission('media.upload')
  else newsroom_private.audio_reviewer() or newsroom_private.has_staff_permission('media.view_all') or (a.uploader=auth.uid() and newsroom_private.has_staff_permission('media.upload')) end)
$fn$;
revoke all on function newsroom_private.audio_actor(),newsroom_private.audio_reviewer(),newsroom_private.audio_object_allowed(text,boolean) from public,anon,authenticated,service_role;
grant execute on function newsroom_private.audio_object_allowed(text,boolean) to authenticated;
create policy ct18_audio_object_read on storage.objects for select to authenticated using(bucket_id='article-audio' and newsroom_private.audio_object_allowed(name,false));
create policy ct18_audio_object_insert on storage.objects for insert to authenticated with check(bucket_id='article-audio' and owner_id=auth.uid()::text and storage.allow_only_operation('object.upload') and newsroom_private.audio_object_allowed(name,true));
create policy ct18_audio_no_update on storage.objects as restrictive for update to authenticated using(bucket_id<>'article-audio') with check(bucket_id<>'article-audio');
create policy ct18_audio_no_delete on storage.objects as restrictive for delete to authenticated using(bucket_id<>'article-audio');
create function newsroom_private.read_article_audio(p_id uuid)
returns jsonb language plpgsql stable security definer set search_path='' as $fn$
declare items jsonb; v_can_review boolean:=newsroom_private.audio_reviewer();
begin
 if not newsroom_private.audio_actor() or not (v_can_review or newsroom_private.has_staff_permission('media.view_all') or newsroom_private.has_staff_permission('media.upload')) then raise exception 'Audio unavailable' using errcode='42501';end if;
 select coalesce(jsonb_agg(jsonb_build_object('id',id,'name',file_name,'mime',mime_type,'bytes',file_bytes,'duration',duration_seconds,'caption',caption,'credit',credit,'transcript',transcript,'state',state,'mine',uploader=auth.uid(),'path',storage_path,'sha256',sha256,'rights',rights_status,'expiresAt',expires_at,'embargoUntil',embargo_until) order by created_at desc,id),'[]'::jsonb) into items
 from (select * from newsroom_private.article_audio_assets a where (p_id is null or a.id=p_id) and (v_can_review or newsroom_private.has_staff_permission('media.view_all') or (a.uploader=auth.uid() and newsroom_private.has_staff_permission('media.upload'))) order by created_at desc,id limit 50) q;
 return jsonb_build_object('items',items,'canReview',v_can_review,'canUpload',newsroom_private.has_staff_permission('media.upload'));
end;$fn$;
create function newsroom_private.reserve_article_audio(p_name text,p_mime text,p_bytes integer,p_duration numeric,p_caption text,p_credit text,p_transcript text)
returns jsonb language plpgsql security definer set search_path='' as $fn$
declare a newsroom_private.article_audio_assets%rowtype; i integer;
begin
 if not newsroom_private.audio_actor() or not newsroom_private.has_staff_permission('media.upload') then raise exception 'Audio unavailable' using errcode='42501';end if;
 for i in 1..10 loop
  insert into newsroom_private.article_audio_assets(uploader,slot,file_name,mime_type,file_bytes,duration_seconds,caption,credit,transcript)
  values(auth.uid(),i,btrim(p_name),p_mime,p_bytes,p_duration,btrim(p_caption),btrim(p_credit),btrim(p_transcript))
  on conflict(uploader,slot) do nothing returning * into a;
  if found then return jsonb_build_object('id',a.id,'path',a.storage_path);end if;
 end loop;
 raise exception 'Audio allowance exhausted' using errcode='P0001';
end;$fn$;
create function newsroom_private.finish_article_audio(p_id uuid,p_sha text)
returns void language plpgsql security definer set search_path='' as $fn$
declare a newsroom_private.article_audio_assets%rowtype;
begin
 if not newsroom_private.audio_actor() or not newsroom_private.has_staff_permission('media.upload') then raise exception 'Audio unavailable' using errcode='42501';end if;
 select * into a from newsroom_private.article_audio_assets where id=p_id and uploader=auth.uid() for update;
 if not found or p_sha is null or p_sha !~ '^[0-9a-f]{64}$' then raise exception 'Audio unavailable' using errcode='42501';end if;
 if a.state='pending' and a.sha256=p_sha then return;end if;
 if a.state<>'reserved' or not exists(select 1 from storage.objects o where o.bucket_id='article-audio' and o.name=a.storage_path and o.owner_id=auth.uid()::text) then raise exception 'Audio unavailable' using errcode='42501';end if;
 update newsroom_private.article_audio_assets set state='pending',sha256=p_sha where id=p_id;
end;$fn$;
create function newsroom_private.review_article_audio(p_id uuid,p_action text,p_sha text,p_rights text,p_note text,p_license text,p_expires timestamptz,p_embargo timestamptz)
returns void language plpgsql security definer set search_path='' as $fn$
declare a newsroom_private.article_audio_assets%rowtype;
begin
 if not newsroom_private.audio_reviewer() then raise exception 'Audio review unavailable' using errcode='42501';end if;
 select * into a from newsroom_private.article_audio_assets where id=p_id for update;
 if not found or a.uploader=auth.uid() or a.state<>'pending' or a.sha256 is distinct from p_sha then raise exception 'Audio review unavailable' using errcode='42501';end if;
 if p_action is null or p_action not in ('approve','reject') or length(btrim(coalesce(p_note,''))) not between 10 and 4000 then raise exception 'Invalid review' using errcode='22023';end if;
 if p_action='approve' and (p_rights is null or p_rights not in ('owned','staff_created','licensed','public_domain','creative_commons') or (p_expires is not null and p_expires<=statement_timestamp()) or (p_expires is not null and p_embargo is not null and p_expires<=p_embargo)) then raise exception 'Invalid rights' using errcode='22023';end if;
 update newsroom_private.article_audio_assets set state=case when p_action='approve' then 'approved' else 'rejected' end,reviewer=auth.uid(),reviewed_at=clock_timestamp(),rights_note=btrim(p_note),rights_status=case when p_action='approve' then p_rights end,license_name=case when p_action='approve' then p_license end,expires_at=case when p_action='approve' then p_expires end,embargo_until=case when p_action='approve' then p_embargo end where id=p_id;
end;$fn$;
create function public.staff_read_article_audio(p_id uuid) returns jsonb language sql stable security invoker set search_path='' as $fn$ select newsroom_private.read_article_audio(p_id) $fn$;
create function public.staff_reserve_article_audio(p_name text,p_mime text,p_bytes integer,p_duration numeric,p_caption text,p_credit text,p_transcript text) returns jsonb language sql security invoker set search_path='' as $fn$ select newsroom_private.reserve_article_audio(p_name,p_mime,p_bytes,p_duration,p_caption,p_credit,p_transcript) $fn$;
create function public.staff_finish_article_audio(p_id uuid,p_sha text) returns void language sql security invoker set search_path='' as $fn$ select newsroom_private.finish_article_audio(p_id,p_sha) $fn$;
create function public.staff_review_article_audio(p_id uuid,p_action text,p_sha text,p_rights text,p_note text,p_license text,p_expires timestamptz,p_embargo timestamptz) returns void language sql security invoker set search_path='' as $fn$ select newsroom_private.review_article_audio(p_id,p_action,p_sha,p_rights,p_note,p_license,p_expires,p_embargo) $fn$;
revoke all on function newsroom_private.read_article_audio(uuid),newsroom_private.reserve_article_audio(text,text,integer,numeric,text,text,text),newsroom_private.finish_article_audio(uuid,text),newsroom_private.review_article_audio(uuid,text,text,text,text,text,timestamptz,timestamptz),public.staff_read_article_audio(uuid),public.staff_reserve_article_audio(text,text,integer,numeric,text,text,text),public.staff_finish_article_audio(uuid,text),public.staff_review_article_audio(uuid,text,text,text,text,text,timestamptz,timestamptz) from public,anon,authenticated,service_role;
grant execute on function newsroom_private.read_article_audio(uuid),newsroom_private.reserve_article_audio(text,text,integer,numeric,text,text,text),newsroom_private.finish_article_audio(uuid,text),newsroom_private.review_article_audio(uuid,text,text,text,text,text,timestamptz,timestamptz),public.staff_read_article_audio(uuid),public.staff_reserve_article_audio(text,text,integer,numeric,text,text,text),public.staff_finish_article_audio(uuid,text),public.staff_review_article_audio(uuid,text,text,text,text,text,timestamptz,timestamptz) to authenticated;

-- Article audio reference is versioned as body.attrs.articleAudioId; no URL,
-- storage key or transcript is supplied by the story editor.
create function newsroom_private.article_audio_ref(p_body jsonb) returns uuid
language plpgsql immutable security invoker set search_path='' as $fn$
declare v text;
begin
 if not coalesce((p_body->'attrs')?'articleAudioId',false) then return null;end if;
 v:=p_body->'attrs'->>'articleAudioId';
 if jsonb_typeof(p_body->'attrs'->'articleAudioId') is distinct from 'string' or v !~ '^[a-fA-F0-9]{8}-[a-fA-F0-9]{4}-[a-fA-F0-9]{4}-[a-fA-F0-9]{4}-[a-fA-F0-9]{12}$' then raise exception 'Invalid audio reference' using errcode='22023';end if;
 return v::uuid;
end;$fn$;
create function newsroom_private.article_audio_current(p_id uuid) returns boolean
language sql stable security definer set search_path='' as $fn$
 select exists(select 1 from newsroom_private.article_audio_assets a
 where a.id=p_id and a.state='approved' and a.sha256 is not null and a.rights_status in ('owned','staff_created','licensed','public_domain','creative_commons')
 and (a.expires_at is null or a.expires_at>statement_timestamp()) and (a.embargo_until is null or a.embargo_until<=statement_timestamp())
 and exists(select 1 from storage.objects o where o.bucket_id='article-audio' and o.name=a.storage_path))
$fn$;
-- Trigger runs in the caller context to distinguish a restricted editor from
-- an existing reviewed publication transaction; private lookup checks rights.
create function newsroom_private.guard_story_audio() returns trigger
language plpgsql security invoker set search_path='' as $fn$
declare ref uuid; previous uuid; sid uuid; changed boolean;
begin
 ref:=newsroom_private.article_audio_ref(new.body);
 if tg_op='UPDATE' then previous:=newsroom_private.article_audio_ref(old.body);end if;
 changed:=ref is distinct from previous;
 if tg_table_name='stories' then sid:=new.id;else sid:=new.story_id;end if;
 if changed and current_user='authenticated' then
  if not coalesce(public.staff_invite_verified_identity(auth.uid()) and newsroom_private.has_staff_permission('newsroom.access') and newsroom_private.has_staff_permission('story.edit_all',sid) and newsroom_private.has_staff_permission('media.view_all'),false) then
   raise exception 'Audio attachment permission required' using errcode='42501';
  end if;
 end if;
 if ref is not null and (changed or new.status::text in ('published','scheduled')) and not newsroom_private.article_audio_current(ref) then raise exception 'Audio approval or rights unavailable' using errcode='22023';end if;
 return new;
end;$fn$;
revoke all on function newsroom_private.article_audio_ref(jsonb),newsroom_private.article_audio_current(uuid),newsroom_private.guard_story_audio() from public,anon,authenticated,service_role;
grant execute on function newsroom_private.article_audio_ref(jsonb),newsroom_private.article_audio_current(uuid) to authenticated;
create trigger ct18_audio_story_guard before insert or update on public.stories for each row execute function newsroom_private.guard_story_audio();
create trigger ct18_audio_revision_guard before insert or update on public.story_revisions for each row execute function newsroom_private.guard_story_audio();
-- Only the dedicated server credential can resolve a public playback object.
-- No authenticated/anonymous Storage policy is widened, no bearer URL returned.
create function public.article_audio_playback_manifest(p_story uuid,p_audio uuid)
returns jsonb language sql stable security invoker set search_path='' as $fn$
 select jsonb_build_object('id',a.id,'path',a.storage_path,'mime',a.mime_type,'bytes',a.file_bytes,'sha256',a.sha256,'caption',a.caption,'credit',a.credit,'transcript',a.transcript,'duration',a.duration_seconds)
 from newsroom_private.article_audio_assets a
 join public.stories s on s.id=p_story
 where a.id=p_audio and s.status='published' and s.access_level='public' and s.published_at<=statement_timestamp()
 and s.body->'attrs'->>'articleAudioId'=a.id::text
 and newsroom_private.article_audio_current(a.id)
$fn$;
revoke all on function public.article_audio_playback_manifest(uuid,uuid) from public,anon,authenticated,service_role;
-- Dedicated service role server caller must only use this narrow manifest and
-- the verified private object's download. It never exposes a key to clients.
grant select on newsroom_private.article_audio_assets to service_role;
grant execute on function newsroom_private.article_audio_current(uuid),public.article_audio_playback_manifest(uuid,uuid) to service_role;

commit;
