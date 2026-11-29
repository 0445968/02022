-- Disposable staged schema checks; no public audio grants or writes.
\set ON_ERROR_STOP on
do $fn$begin
 if not exists(select 1 from storage.buckets where id='article-audio' and not public and file_size_limit=10485760) then raise exception 'Private audio bucket missing';end if;
 if has_table_privilege('authenticated','newsroom_private.article_audio_assets','SELECT') or has_function_privilege('anon','public.staff_read_article_audio(uuid)','EXECUTE') or has_function_privilege('service_role','public.staff_reserve_article_audio(text,text,integer,numeric,text,text,text)','EXECUTE') then raise exception 'Unsafe audio grants';end if;
end;$fn$;
begin;
set local role authenticated;
set local request.jwt.claim.sub='a1500000-0000-4000-8000-000000000001';
do $fn$begin
 begin perform public.staff_read_article_audio(null);raise exception 'Unassigned audio read accepted';exception when insufficient_privilege then null;end;
 begin perform public.staff_reserve_article_audio('a.mp3','audio/mpeg',100,30,'','','Transcript');raise exception 'Unassigned reservation accepted';exception when insufficient_privilege then null;end;
end;$fn$;
rollback;

do $fn$begin
 if has_function_privilege('anon','public.article_audio_playback_manifest(uuid,uuid)','EXECUTE') or has_function_privilege('authenticated','public.article_audio_playback_manifest(uuid,uuid)','EXECUTE') then raise exception 'Playback manifest exposed';end if;
 if newsroom_private.article_audio_ref('{"type":"doc"}'::jsonb) is not null then raise exception 'Legacy body audio mismatch';end if;
 begin perform newsroom_private.article_audio_ref('{"type":"doc","attrs":{"articleAudioId":"https://invalid.example"}}'::jsonb);raise exception 'URL audio accepted';exception when invalid_parameter_value then null;end;
end;$fn$;

-- Positive synthetic workflow: immutable reservation, independent rights decision,
-- owner/read boundary, and public manifest denied for unrelated article.
begin;
insert into public.staff_memberships(id,auth_user_id,status,member_type,activated_at) values
 ('c1890000-0000-4000-8000-000000000001','a1500000-0000-4000-8000-000000000001','active','employee',now()),
 ('c1890000-0000-4000-8000-000000000002','a1500000-0000-4000-8000-000000000002','active','employee',now());
insert into public.staff_member_roles(membership_id,role_preset_id)
 select m.id,p.id from public.staff_memberships m cross join public.staff_role_presets p
 where m.id in ('c1890000-0000-4000-8000-000000000001','c1890000-0000-4000-8000-000000000002') and p.role_key='managing_editor';
insert into public.staff_role_capabilities(role_preset_id,capability_key,scope)
 select id,k::public.staff_capability_key,'all' from public.staff_role_presets
 cross join unnest(array['newsroom.access','media.upload','media.view_all','media.edit_all','media.approve']) k
 where role_key='managing_editor' on conflict do nothing;
set local role authenticated;
set local request.jwt.claim.sub='a1500000-0000-4000-8000-000000000001';
do $fn$declare r jsonb;begin
 r:=public.staff_reserve_article_audio('fixture.mp3','audio/mpeg',100,30,'Test caption','Test credit','Synthetic transcript');
 if r->>'id' is null or r->>'path' is null or r->>'path' not like 'drafts/a1500000-0000-4000-8000-000000000001/%.mp3' then raise exception 'Reservation invalid';end if;
 perform set_config('test.ct18_audio_id',r->>'id',true);perform set_config('test.ct18_audio_path',r->>'path',true);
 if public.staff_read_article_audio((r->>'id')::uuid)->'items'->0->>'state' is distinct from 'reserved' then raise exception 'Reserved state missing';end if;
 begin perform public.staff_finish_article_audio((r->>'id')::uuid,repeat('a',64));raise exception 'Finalized missing object';exception when insufficient_privilege then null;end;
end;$fn$;
reset role;
-- Metadata-only synthetic Storage row: not a real byte/signature test.
insert into storage.objects(bucket_id,name,owner_id)
 values('article-audio',current_setting('test.ct18_audio_path'),'a1500000-0000-4000-8000-000000000001');
set local role authenticated;
set local request.jwt.claim.sub='a1500000-0000-4000-8000-000000000001';
do $fn$declare aid uuid:=current_setting('test.ct18_audio_id')::uuid;begin
 perform public.staff_finish_article_audio(aid,repeat('a',64));
 perform public.staff_finish_article_audio(aid,repeat('a',64));
 if public.staff_read_article_audio(aid)->'items'->0->>'state' is distinct from 'pending' then raise exception 'Pending state missing';end if;
 begin perform public.staff_review_article_audio(aid,'approve',repeat('a',64),'owned','Synthetic rights evidence',null,null,null);raise exception 'Self approval accepted';exception when insufficient_privilege then null;end;
end;$fn$;
set local request.jwt.claim.sub='a1500000-0000-4000-8000-000000000002';
do $fn$declare aid uuid:=current_setting('test.ct18_audio_id')::uuid;begin
 begin perform public.staff_review_article_audio(aid,'approve',repeat('b',64),'owned','Synthetic rights evidence',null,null,null);raise exception 'Different digest accepted';exception when insufficient_privilege then null;end;
 begin perform public.staff_review_article_audio(aid,'approve',repeat('a',64),'owned','Synthetic rights evidence',null,now()-interval '1 day',null);raise exception 'Expired rights accepted';exception when invalid_parameter_value then null;end;
 perform public.staff_review_article_audio(aid,'approve',repeat('a',64),'owned','Synthetic rights evidence',null,now()+interval '1 day',null);
 if public.staff_read_article_audio(aid)->'items'->0->>'state' is distinct from 'approved' then raise exception 'Approved state missing';end if;
end;$fn$;
reset role;
do $fn$declare aid uuid:=current_setting('test.ct18_audio_id')::uuid;begin
 if not newsroom_private.article_audio_current(aid) then raise exception 'Valid approved recording not current';end if;
 if public.article_audio_playback_manifest('b1500000-0000-4000-8000-000000000001',aid) is not null then raise exception 'Unattached recording leaked';end if;
 update newsroom_private.article_audio_assets set expires_at=now()-interval '1 second' where id=aid;
 if newsroom_private.article_audio_current(aid) then raise exception 'Expired audio considered current';end if;
end;$fn$;
rollback;
