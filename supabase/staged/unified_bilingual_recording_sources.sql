-- Candidate after unified_story_video_release. Owner-only lookup for a linked
-- target draft. Reuse existing private originals; each publication still
-- requires independently verified delivery and its own publication permission.
begin;
create function newsroom_private.read_linked_recording_sources(p_target uuid) returns jsonb
language plpgsql stable security definer set search_path='' set timezone='UTC' as $fn$
declare result jsonb;
begin
 if not coalesce(newsroom_private.story_video_owner_scope(p_target),false) then raise exception 'Owner recording permission required' using errcode='42501';end if;
 select jsonb_build_object('sourceTitle',s.headline,'sourceLanguage',r.recording_language,'format',r.format,'refs',
   jsonb_object_agg(f.role,f.source_id))
 into result
 from newsroom_private.story_translation_links l
 join public.stories t on t.id=l.target_id
 join public.stories s on s.id=l.source_id
 join newsroom_private.story_video_releases r on r.story_id=s.id and r.state='active'
 join newsroom_private.story_video_release_files f on f.release_id=r.id
 join newsroom_private.multimedia_originals m on m.id=f.source_id and m.state='stored'
 where t.id=p_target and t.status='draft' and t.published_at is null and t.language=l.target_language and t.access_level='public'
 and s.status='published' and s.access_level='public' and s.published_at<=statement_timestamp() and s.language=l.source_language
 and newsroom_private.story_video_owner_scope(s.id)
 and l.draft_fingerprint=newsroom_private.translation_source_fingerprint(s.id)
 and s.body->'attrs'->'editorial'->>'format'=r.format
 group by s.id,r.id
 having count(*) filter(where f.role='primary')=1 and count(*) filter(where f.role='cover')=1
 and count(*)=(select count(*) from newsroom_private.story_video_release_files x where x.release_id=r.id);
 return result;
end $fn$;
create function public.staff_read_linked_recording_sources(p_target uuid) returns jsonb
language sql stable security invoker set search_path='' return newsroom_private.read_linked_recording_sources(p_target);
revoke all on function newsroom_private.read_linked_recording_sources(uuid),public.staff_read_linked_recording_sources(uuid) from public,anon,authenticated,service_role;
grant execute on function newsroom_private.read_linked_recording_sources(uuid),public.staff_read_linked_recording_sources(uuid) to authenticated;
commit;
