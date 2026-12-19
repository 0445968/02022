-- EXPERIMENT ONLY: isolated PostgreSQL fixture, never apply to hosted Supabase.
-- Retains the existing public display contract and live eligibility predicate.
-- The actual release migration must be separately reviewed against the real catalog.
BEGIN;
-- Deparse fixture references with schema qualification for the empty runtime search_path.
SET LOCAL search_path = '';
DO $guard$
BEGIN
  IF current_database() <> 'ct_media_projection_test'
     OR current_setting('ct.synthetic_media_fixture', true) IS DISTINCT FROM 'yes'
     OR to_regclass('newsroom_private.media_delivery_projection') IS NOT NULL
     OR NOT EXISTS (SELECT 1 FROM pg_class WHERE oid='public.media_public_assets'::regclass
                    AND relkind='v' AND reloptions @> ARRAY['security_barrier=true']) THEN
    RAISE EXCEPTION 'Synthetic media fixture required';
  END IF;
END $guard$;

-- Match source types rather than guessing production column types.
CREATE TABLE newsroom_private.media_delivery_projection AS
SELECT id,url,alt_text,caption,credit,width,height,display_caption,display_credit,decorative
FROM public.media_assets WITH NO DATA;
ALTER TABLE newsroom_private.media_delivery_projection ADD PRIMARY KEY (id);
ALTER TABLE newsroom_private.media_delivery_projection ENABLE ROW LEVEL SECURITY;
ALTER TABLE newsroom_private.media_delivery_projection FORCE ROW LEVEL SECURITY;
REVOKE ALL ON newsroom_private.media_delivery_projection FROM PUBLIC,anon,authenticated,service_role;

-- Trusted trigger mirrors only the ten display fields. Eligibility is checked
-- against the current authoritative source on every read, not at mirror time.
-- Trigger is not callable by the API roles. No changes to source-table grants.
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
  VALUES (NEW.id,NEW.url,NEW.alt_text,NEW.caption,NEW.credit,NEW.width,NEW.height,
          NEW.display_caption,NEW.display_credit,NEW.decorative)
  ON CONFLICT(id) DO UPDATE SET url=EXCLUDED.url,alt_text=EXCLUDED.alt_text,
    caption=EXCLUDED.caption,credit=EXCLUDED.credit,width=EXCLUDED.width,
    height=EXCLUDED.height,display_caption=EXCLUDED.display_caption,
    display_credit=EXCLUDED.display_credit,decorative=EXCLUDED.decorative;
  RETURN NEW;
END $sync$;
REVOKE ALL ON FUNCTION newsroom_private.sync_media_delivery_projection() FROM PUBLIC,anon,authenticated,service_role;
LOCK TABLE public.media_assets IN SHARE ROW EXCLUSIVE MODE;
CREATE TRIGGER ct_experiment_sync_media_delivery
AFTER INSERT OR UPDATE OR DELETE ON public.media_assets
FOR EACH ROW EXECUTE FUNCTION newsroom_private.sync_media_delivery_projection();
INSERT INTO newsroom_private.media_delivery_projection
SELECT id,url,alt_text,caption,credit,width,height,display_caption,display_credit,decorative
FROM public.media_assets;

-- Installation-time capture of the trusted fixture's *existing* eligibility
-- query. This is deliberately an experiment, not a generic production installer.
-- Runtime uses static SQL and a boolean only; no raw rows or dynamic SQL can be
-- returned to callers. This predicate is intentionally identity-independent:
-- all callers must see exactly the same public data, including signed-out users.
-- Exact payload comparison denies stale or mismatched projection records.
DO $build$
DECLARE predicate_sql text;
BEGIN
  predicate_sql := regexp_replace(pg_get_viewdef('public.media_public_assets'::regclass,false),';[[:space:]]*$','');
  EXECUTE format($ddl$
    CREATE FUNCTION newsroom_private.media_delivery_is_current(p newsroom_private.media_delivery_projection)
    RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $body$
      SELECT EXISTS (
        SELECT 1 FROM (%s) AS eligible
        WHERE eligible.id=(p).id
          AND ROW(eligible.url,eligible.alt_text,eligible.caption,eligible.credit,
                  eligible.width,eligible.height,eligible.display_caption,eligible.display_credit,eligible.decorative)
              IS NOT DISTINCT FROM
              ROW((p).url,(p).alt_text,(p).caption,(p).credit,(p).width,(p).height,
                  (p).display_caption,(p).display_credit,(p).decorative)
      );
    $body$;
  $ddl$,predicate_sql);
END $build$;
REVOKE ALL ON FUNCTION newsroom_private.media_delivery_is_current(newsroom_private.media_delivery_projection) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION newsroom_private.media_delivery_is_current(newsroom_private.media_delivery_projection) TO anon,authenticated;
CREATE POLICY ct_experiment_public_delivery_read ON newsroom_private.media_delivery_projection
FOR SELECT TO anon,authenticated USING (newsroom_private.media_delivery_is_current(media_delivery_projection));
GRANT SELECT ON newsroom_private.media_delivery_projection TO anon,authenticated;
-- Do NOT grant anon private-schema USAGE; the stored view references the relation by OID.
-- Explicit predicate also preserves public-only semantics for privileged view callers.
CREATE OR REPLACE VIEW public.media_public_assets WITH (security_invoker=true,security_barrier=true) AS
SELECT p.id,p.url,p.alt_text,p.caption,p.credit,p.width,p.height,p.display_caption,p.display_credit,p.decorative
FROM newsroom_private.media_delivery_projection p
WHERE newsroom_private.media_delivery_is_current(p);
REVOKE ALL ON public.media_public_assets FROM PUBLIC,anon,authenticated,service_role;
GRANT SELECT ON public.media_public_assets TO anon,authenticated;
COMMIT;
