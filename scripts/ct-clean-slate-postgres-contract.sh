#!/usr/bin/env bash
# Synthetic-only clean-slate media migration contract. Never connects to hosted Supabase.
set -euo pipefail
[[ "${CI:-}" == true ]] || { echo 'CI-only fixture required' >&2; exit 2; }
name="ct-clean-slate-${GITHUB_RUN_ID:?}-${GITHUB_RUN_ATTEMPT:-1}"
trap 'docker rm -f "$name" >/dev/null 2>&1 || true' EXIT
docker run -d --name "$name" --network none -e POSTGRES_PASSWORD=synthetic-only postgres:17 >/dev/null
for i in $(seq 1 35); do
 docker exec "$name" pg_isready -U postgres -d postgres >/dev/null 2>&1 && break
 sleep 1
done
{
 cat <<'SQL'
CREATE ROLE anon NOLOGIN;
CREATE ROLE authenticated NOLOGIN;
CREATE ROLE service_role NOLOGIN;
CREATE SCHEMA newsroom_private;
CREATE SCHEMA storage;
REVOKE ALL ON SCHEMA newsroom_private FROM PUBLIC,anon,authenticated,service_role;
GRANT USAGE ON SCHEMA newsroom_private TO authenticated;
GRANT USAGE ON SCHEMA storage TO authenticated;
CREATE TABLE storage.buckets (id text PRIMARY KEY,name text NOT NULL,public boolean NOT NULL,file_size_limit bigint,allowed_mime_types text[]);
CREATE TABLE storage.objects (bucket_id text NOT NULL,name text NOT NULL,PRIMARY KEY(bucket_id,name));
ALTER TABLE storage.objects ENABLE ROW LEVEL SECURITY;
INSERT INTO storage.buckets(id,name,public) VALUES('media','media',false);
CREATE TABLE public.stories(id uuid PRIMARY KEY);
CREATE TABLE public.media_assets (
 id uuid PRIMARY KEY,url text NOT NULL,storage_path text NOT NULL,mime_type text NOT NULL,
 alt_text text,caption text,credit text,width integer,height integer,
 display_caption boolean DEFAULT true,display_credit boolean DEFAULT true,decorative boolean DEFAULT false,
 status text NOT NULL DEFAULT 'draft',rights_status text NOT NULL DEFAULT 'unknown',
 archived_at timestamptz,trashed_at timestamptz,is_superseded boolean NOT NULL DEFAULT false,
 restrictions text[],embargo_until timestamptz,license_expires_at timestamptz
);
ALTER TABLE public.media_assets ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.media_assets FROM PUBLIC,anon,authenticated,service_role;
CREATE VIEW public.media_public_assets WITH(security_barrier=true) AS
SELECT id,url,alt_text,caption,credit,width,height,display_caption,display_credit,decorative
FROM public.media_assets WHERE status='approved';
REVOKE ALL ON public.media_public_assets FROM PUBLIC,anon,authenticated,service_role;
GRANT SELECT ON public.media_public_assets TO anon,authenticated;
CREATE FUNCTION newsroom_private.has_staff_permission(p text)
RETURNS boolean LANGUAGE sql STABLE AS $p$ SELECT current_setting('ct.test_staff',true)='yes' $p$;
REVOKE ALL ON FUNCTION newsroom_private.has_staff_permission(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION newsroom_private.has_staff_permission(text) TO authenticated;
SQL
 # Only this disposable fixture replaces the production-specific MD5 and host.
 python3 - <<'PY'
from pathlib import Path
s=Path('supabase/staged/ct_clean_slate_media_security.sql').read_text()
fingerprint="'1cd66c034feeee850e4ba113a70d81a1'"
assert s.count(fingerprint)==1
s=s.replace(fingerprint,"md5(pg_get_viewdef('public.media_public_assets'::regclass,true))")
s=s.replace('https://yqqzohrlhiitctwacdad.supabase.co','https://synthetic-clean-room.supabase.co')
print(s)
PY
 cat <<'SQL'
INSERT INTO storage.objects VALUES('media-origin','approved/test.png');
INSERT INTO public.media_assets(id,url,storage_path,mime_type,status,rights_status,caption)
VALUES('00000000-0000-4000-8000-000000000001',
'https://synthetic-clean-room.supabase.co/storage/v1/object/public/media/approved/test.png',
'approved/test.png','image/png','approved','owned','initial');
DO $$ BEGIN
 IF (SELECT count(*) FROM public.media_public_assets)<>1 OR
    (SELECT reloptions @> ARRAY['security_invoker=true','security_barrier=true']
     FROM pg_class WHERE oid='public.media_public_assets'::regclass) IS DISTINCT FROM TRUE
 THEN RAISE EXCEPTION 'Invoker eligibility failed'; END IF;
END $$;
SET ROLE anon;
DO $$ BEGIN
 IF (SELECT count(*) FROM public.media_public_assets)<>1 THEN
  RAISE EXCEPTION 'Anonymous public media denied'; END IF;
 BEGIN
  PERFORM 1 FROM public.media_assets;
  RAISE EXCEPTION 'Anonymous raw media exposed';
 EXCEPTION WHEN insufficient_privilege THEN NULL;
 END;
END $$;
RESET ROLE;
UPDATE public.media_assets SET rights_status='restricted' WHERE id='00000000-0000-4000-8000-000000000001';
SET ROLE anon;
DO $$ BEGIN IF EXISTS(SELECT 1 FROM public.media_public_assets) THEN RAISE EXCEPTION 'Revocation failed'; END IF; END $$;
RESET ROLE;
UPDATE public.media_assets SET rights_status='owned',caption='new-caption' WHERE id='00000000-0000-4000-8000-000000000001';
SET ROLE anon;
DO $$ BEGIN IF (SELECT caption FROM public.media_public_assets) IS DISTINCT FROM 'new-caption' THEN
 RAISE EXCEPTION 'Trigger synchronization failed'; END IF; END $$;
RESET ROLE;
DELETE FROM storage.objects WHERE bucket_id='media-origin' AND name='approved/test.png';
SET ROLE anon;
DO $$ BEGIN IF EXISTS(SELECT 1 FROM public.media_public_assets) THEN RAISE EXCEPTION 'Private Storage deletion leaked'; END IF; END $$;
RESET ROLE;
SELECT 'clean_slate_private_origin_invoker_passed' AS result,current_setting('server_version') AS postgres;
SQL
} | docker exec -i "$name" psql -X -v ON_ERROR_STOP=1 -U postgres -d postgres
