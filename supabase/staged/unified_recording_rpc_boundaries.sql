-- Additive correction after the twelve staged unified files.
-- A quoted SQL function body resolves newsroom_private at call time and
-- fails for anonymous callers without schema USAGE even with EXECUTE.
-- Bind the exact already-authorized helper at definition time, like the
-- other public RPCs. Do not grant anonymous schema/table access or change
-- release readiness, rights, RLS, visibility, or private helper ACLs.
begin;
create or replace function public.read_public_story_video(p_story uuid)
returns jsonb language sql stable security invoker set search_path=''
return newsroom_private.read_story_video(p_story);

create or replace function public.read_public_story_recording_context(p_story uuid)
returns jsonb language sql stable security invoker set search_path=''
return newsroom_private.read_story_recording_context(p_story);

create or replace function public.staff_prepare_story_video(p_story uuid,p_rights boolean)
returns jsonb language sql security invoker set search_path=''
return newsroom_private.prepare_story_video(p_story,p_rights);

revoke all on function public.read_public_story_video(uuid),public.read_public_story_recording_context(uuid),public.staff_prepare_story_video(uuid,boolean) from public,anon,authenticated,service_role;
grant execute on function public.read_public_story_video(uuid),public.read_public_story_recording_context(uuid) to anon,authenticated;
grant execute on function public.staff_prepare_story_video(uuid,boolean) to authenticated;
commit;
