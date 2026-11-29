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
