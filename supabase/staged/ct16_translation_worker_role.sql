-- Candidate 56: isolated translation worker function role, not a provisioned login.
-- Deliberately do not grant membership to authenticator, service_role, or any login.
-- The trusted application must verify the actor from a fresh Auth session, never a client actor.
-- These four fixed private definer entry points reuse the existing scoped actor/version/budget checks.
begin;
create role ct_translation_worker nologin noinherit nosuperuser nocreatedb nocreaterole noreplication nobypassrls;
create schema ct_translation_worker_private;
revoke all on schema ct_translation_worker_private from public,anon,authenticated,service_role;
grant usage on schema ct_translation_worker_private to ct_translation_worker;
create function ct_translation_worker_private.load_full_translation_execution(p_actor uuid,p_kind text,p_source uuid,p_expected text)
returns jsonb language sql security definer set search_path='' set timezone='UTC'
return newsroom_private.load_full_translation_execution(p_actor,p_kind,p_source,p_expected);
create function ct_translation_worker_private.load_revision_translation_execution(p_actor uuid,p_source uuid,p_expected text)
returns jsonb language sql security definer set search_path='' set timezone='UTC'
return newsroom_private.load_revision_translation_execution(p_actor,p_source,p_expected);
create function ct_translation_worker_private.reserve_full_translation_execution(p_request uuid,p_actor uuid,p_kind text,p_source uuid,p_expected text,p_version text,p_characters integer)
returns jsonb language sql security definer set search_path='' set timezone='UTC'
return newsroom_private.reserve_full_translation_execution(p_request,p_actor,p_kind,p_source,p_expected,p_version,p_characters);
create function ct_translation_worker_private.store_full_translation_execution(p_request uuid,p_actor uuid,p_kind text,p_copy jsonb)
returns boolean language sql security definer set search_path='' set timezone='UTC'
return newsroom_private.store_full_translation_execution(p_request,p_actor,p_kind,p_copy);
revoke all on all functions in schema ct_translation_worker_private from public,anon,authenticated,service_role;
grant execute on function ct_translation_worker_private.load_full_translation_execution(uuid,text,uuid,text),
ct_translation_worker_private.load_revision_translation_execution(uuid,uuid,text),
ct_translation_worker_private.reserve_full_translation_execution(uuid,uuid,text,uuid,text,text,integer),
ct_translation_worker_private.store_full_translation_execution(uuid,uuid,text,jsonb) to ct_translation_worker;
commit;
