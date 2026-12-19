-- CLEAN-SLATE CANDIDATE ONLY. Apply exclusively AFTER a backed-up,
-- manually authorized, verified content+Storage reset. DO NOT auto-migrate.
-- New images remain in private 'media-origin'; the public URL stored as
-- metadata is a logical identifier, NOT a directly fetchable public object.
BEGIN;
SET LOCAL lock_timeout='5s';
SET LOCAL statement_timeout='60s';
SET LOCAL search_path='';
DO $guard$
BEGIN
 IF current_user<>'postgres' OR current_database()<>'postgres'
    OR (SELECT count(*) FROM public.stories)<>0
    OR (SELECT count(*) FROM public.media_assets)<>0
    OR (SELECT count(*) FROM public.media_public_assets)<>0
    OR NOT EXISTS(SELECT 1 FROM storage.buckets WHERE id='media' AND public=false)
    OR EXISTS(SELECT 1 FROM storage.objects WHERE bucket_id IN ('media','media-origin'))
    OR to_regclass('newsroom_private.media_delivery_projection') IS NOT NULL

 THEN RAISE EXCEPTION 'Clean-slate media preconditions are not met'; END IF;
 -- pg_get_viewdef qualifies names according to search_path. Pin the empty-path rendering.
 IF md5(pg_get_viewdef('public.media_public_assets'::regclass,true))
         IS DISTINCT FROM '932d0218692dd0dead9c8b868bd4df9a'
 THEN RAISE EXCEPTION 'Media view fingerprint mismatch'; END IF;
END $guard$;
-- Bucket configuration is intentionally inside a reviewed database migration;
-- application code must not auto-create private Storage namespaces.
INSERT INTO storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
VALUES('media-origin','media-origin',false,10485760,
       ARRAY['image/jpeg','image/png','image/webp','image/gif','image/avif']);
-- Restored schemas can inherit local default privileges. Enforce the
-- production boundary explicitly without modifying authenticated staff grants.
REVOKE SELECT ON public.media_assets FROM PUBLIC,anon;
REVOKE USAGE ON SCHEMA newsroom_private FROM PUBLIC,anon;
-- Only ten public presentation columns; source media_assets stays staff-only.
CREATE TABLE newsroom_private.media_delivery_projection AS
SELECT id,url,alt_text,caption,credit,width,height,display_caption,display_credit,decorative
FROM public.media_assets WITH NO DATA;
ALTER TABLE newsroom_private.media_delivery_projection ADD PRIMARY KEY(id);
ALTER TABLE newsroom_private.media_delivery_projection ENABLE ROW LEVEL SECURITY;
ALTER TABLE newsroom_private.media_delivery_projection FORCE ROW LEVEL SECURITY;
REVOKE ALL ON newsroom_private.media_delivery_projection FROM PUBLIC,anon,authenticated,service_role;
CREATE FUNCTION newsroom_private.sync_media_delivery_projection()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $sync$
BEGIN
 IF TG_OP='DELETE' THEN
  DELETE FROM newsroom_private.media_delivery_projection WHERE id=OLD.id;
  RETURN OLD;
 END IF;
 IF TG_OP='UPDATE' AND OLD.id IS DISTINCT FROM NEW.id THEN
  DELETE FROM newsroom_private.media_delivery_projection WHERE id=OLD.id;
 END IF;
 INSERT INTO newsroom_private.media_delivery_projection
 (id,url,alt_text,caption,credit,width,height,display_caption,display_credit,decorative)
 VALUES(NEW.id,NEW.url,NEW.alt_text,NEW.caption,NEW.credit,NEW.width,NEW.height,
        NEW.display_caption,NEW.display_credit,NEW.decorative)
 ON CONFLICT(id) DO UPDATE SET url=EXCLUDED.url,alt_text=EXCLUDED.alt_text,
 caption=EXCLUDED.caption,credit=EXCLUDED.credit,width=EXCLUDED.width,
 height=EXCLUDED.height,display_caption=EXCLUDED.display_caption,
 display_credit=EXCLUDED.display_credit,decorative=EXCLUDED.decorative;
 RETURN NEW;
END $sync$;
REVOKE ALL ON FUNCTION newsroom_private.sync_media_delivery_projection() FROM PUBLIC,anon,authenticated,service_role;
CREATE TRIGGER ct_sync_media_delivery_projection
 AFTER INSERT OR UPDATE OR DELETE ON public.media_assets
 FOR EACH ROW EXECUTE FUNCTION newsroom_private.sync_media_delivery_projection();
-- This fixed privileged predicate is intentionally in a PRIVATE schema;
-- no legacy-media UUID allowlist, dynamic SQL or raw editorial columns leak.
CREATE FUNCTION newsroom_private.media_delivery_is_current(p newsroom_private.media_delivery_projection)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $body$
 SELECT EXISTS(
  SELECT 1 FROM public.media_assets m
  WHERE m.id=(p).id
    AND m.status='approved' AND m.mime_type LIKE 'image/%'
    AND m.rights_status::text NOT IN('unknown','restricted')
    AND m.archived_at IS NULL AND m.trashed_at IS NULL
    AND NOT m.is_superseded
    AND coalesce(cardinality(m.restrictions),0)=0
    AND (m.embargo_until IS NULL OR m.embargo_until<=now())
    AND (m.license_expires_at IS NULL OR m.license_expires_at>now())
    AND m.storage_path IS NOT NULL
    AND m.url='https://yqqzohrlhiitctwacdad.supabase.co/storage/v1/object/public/media/'||m.storage_path
    AND EXISTS(SELECT 1 FROM storage.objects o
               WHERE o.bucket_id='media-origin' AND o.name=m.storage_path)
    AND ROW(m.url,m.alt_text,m.caption,m.credit,m.width,m.height,
            m.display_caption,m.display_credit,m.decorative)
      IS NOT DISTINCT FROM
        ROW((p).url,(p).alt_text,(p).caption,(p).credit,(p).width,(p).height,
            (p).display_caption,(p).display_credit,(p).decorative)
 );
$body$;
REVOKE ALL ON FUNCTION newsroom_private.media_delivery_is_current(newsroom_private.media_delivery_projection)
 FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION newsroom_private.media_delivery_is_current(newsroom_private.media_delivery_projection)
 TO anon,authenticated;
CREATE POLICY ct_public_delivery_read ON newsroom_private.media_delivery_projection
 FOR SELECT TO anon,authenticated
 USING (newsroom_private.media_delivery_is_current(media_delivery_projection));
GRANT SELECT ON newsroom_private.media_delivery_projection TO anon,authenticated;
CREATE OR REPLACE VIEW public.media_public_assets
 WITH (security_invoker=true,security_barrier=true) AS
SELECT p.id,p.url,p.alt_text,p.caption,p.credit,p.width,p.height,
       p.display_caption,p.display_credit,p.decorative
FROM newsroom_private.media_delivery_projection p
WHERE newsroom_private.media_delivery_is_current(p);
REVOKE ALL ON public.media_public_assets FROM PUBLIC,anon,authenticated,service_role;
GRANT SELECT ON public.media_public_assets TO anon,authenticated;
-- Storage client copy+download uses the signed-in, permission-checked staff JWT.
-- RLS is not bypassed for regular editors or anonymous readers.
CREATE POLICY ct_media_origin_staff_read ON storage.objects
 FOR SELECT TO authenticated
 USING (bucket_id='media-origin' AND name LIKE 'approved/%'
        AND newsroom_private.has_staff_permission('media.approve'));
CREATE POLICY ct_media_origin_staff_insert ON storage.objects
 FOR INSERT TO authenticated
 WITH CHECK(bucket_id='media-origin' AND name LIKE 'approved/%'
            AND newsroom_private.has_staff_permission('media.approve'));
DO $verify$
DECLARE failures text[] := ARRAY[]::text[];
BEGIN
 IF NOT EXISTS(SELECT 1 FROM pg_class WHERE oid='public.media_public_assets'::regclass
   AND reloptions @> ARRAY['security_invoker=true','security_barrier=true'])
 THEN failures:=array_append(failures,'view_options'); END IF;
 IF has_table_privilege('anon','public.media_assets','SELECT')
 OR has_any_column_privilege('anon','public.media_assets','SELECT')
 THEN failures:=array_append(failures,'raw_select'); END IF;
 IF has_schema_privilege('anon','newsroom_private','USAGE')
 THEN failures:=array_append(failures,'schema_usage'); END IF;
 IF EXISTS(SELECT 1 FROM public.media_public_assets)
 THEN failures:=array_append(failures,'projection_rows'); END IF;
 IF NOT EXISTS(SELECT 1 FROM storage.buckets WHERE id='media-origin' AND public=false)
 THEN failures:=array_append(failures,'bucket_privacy'); END IF;
 IF cardinality(failures)>0 THEN
   RAISE EXCEPTION 'Public media projection verification failed: %',array_to_string(failures,',');
 END IF;
END $verify$;
COMMIT;
