-- Candidate only. Do not apply until all draft, revision, translation, restore,
-- publish and public projection paths support the new editorial contract.
-- No media IDs, URLs, arbitrary fields or authorizations are accepted here.
begin;
create or replace function newsroom_private.valid_editorial_spec(p_body jsonb)
returns boolean language sql immutable security invoker set search_path='' as $$
select case
 when not coalesce((p_body->'attrs') ? 'editorial',false) then true
 when jsonb_typeof(p_body->'attrs'->'editorial') is distinct from 'object' then false
 else coalesce(p_body->>'type'='doc'
 and (select count(*)=3 from pg_catalog.jsonb_object_keys(p_body->'attrs'->'editorial'))
 and p_body->'attrs'->'editorial'->'version'='1'::jsonb
 and case p_body->'attrs'->'editorial'->>'format'
  when 'written' then p_body->'attrs'->'editorial'->>'treatment' in ('article','brief','qa','timeline','fact_check')
  when 'video' then p_body->'attrs'->'editorial'->>'treatment' in ('article','watch')
  when 'short' then p_body->'attrs'->'editorial'->>'treatment'='vertical'
  when 'audio' then p_body->'attrs'->'editorial'->>'treatment' in ('article','listen','episode')
  when 'photo' then p_body->'attrs'->'editorial'->>'treatment' in ('article','gallery')
  when 'live' then p_body->'attrs'->'editorial'->>'treatment'='live_updates'
  else false end,false)
 end
$$;
revoke all on function newsroom_private.valid_editorial_spec(jsonb) from public,anon,authenticated,service_role;
-- Invoker check functions run with writer privileges; pure validation only.
grant execute on function newsroom_private.valid_editorial_spec(jsonb) to authenticated,service_role;
alter table public.stories add constraint unified_editorial_spec_check check(newsroom_private.valid_editorial_spec(body)) not valid;
alter table public.story_revisions add constraint unified_editorial_spec_check check(newsroom_private.valid_editorial_spec(body)) not valid;
alter table public.story_versions add constraint unified_editorial_spec_check check(newsroom_private.valid_editorial_spec(body)) not valid;
-- Until all public renderers and media release checks are implemented, only
-- the existing written/article format may become public or scheduled. Applies
-- even to privileged publishing RPCs, not just editor controls.
alter table public.stories add constraint unified_editorial_draft_only_check check(status::text not in ('published','scheduled') or not coalesce((body->'attrs') ? 'editorial',false) or (body->'attrs'->'editorial'->>'format'='written' and body->'attrs'->'editorial'->>'treatment'='article')) not valid;
-- Validate constraints only after an explicit data audit.
commit;
