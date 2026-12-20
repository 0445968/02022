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
-- Exercise restored ACL drift, including grants inherited through PUBLIC.
GRANT SELECT ON public.media_assets TO anon,PUBLIC;
GRANT USAGE ON SCHEMA newsroom_private TO anon,PUBLIC;
CREATE VIEW public.media_public_assets WITH(security_barrier=true) AS
SELECT id,url,alt_text,caption,credit,width,height,display_caption,display_credit,decorative
FROM public.media_assets WHERE status='approved';
REVOKE ALL ON public.media_public_assets FROM PUBLIC,anon,authenticated,service_role;
GRANT SELECT ON public.media_public_assets TO anon,authenticated;
CREATE FUNCTION newsroom_private.has_staff_permission(p text)
RETURNS boolean LANGUAGE sql STABLE AS $p$ SELECT current_setting('ct.test_staff',true)='yes' $p$;
REVOKE ALL ON FUNCTION newsroom_private.has_staff_permission(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION newsroom_private.has_staff_permission(text) TO authenticated;
-- Model the two production taxonomy DELETE guards, and exercise the REAL
-- staged reset against 59 synthetic content tables with representative FKs.
CREATE SCHEMA auth;
CREATE TABLE auth.users(id uuid PRIMARY KEY);
INSERT INTO auth.users(id)
SELECT ('00000000-0000-4000-8000-'||lpad(i::text,12,'0'))::uuid FROM generate_series(1,4) i;
CREATE TABLE public.homepage_layout_drafts(id text PRIMARY KEY,selections jsonb NOT NULL DEFAULT '[]'::jsonb);
INSERT INTO public.homepage_layout_drafts VALUES('current','[{"storyId":"10000000-0000-4000-8000-000000000001","slot":"lead","position":0}]'::jsonb);
SQL
 python3 - <<'PY'
from pathlib import Path
import re
s=Path('supabase/staged/ct_clean_slate_editorial_reset.sql').read_text()
allowlist=s.split('DECLARE pending regclass[] := ARRAY[',1)[1].split('];',1)[0]
names=re.findall(r"'((?:public|newsroom_private)\.[a-z_]+)'::regclass",allowlist)
assert len(names)==59 and len(set(names))==59,(len(names),len(set(names)))
for name in names:
 if name not in ('public.stories','public.media_assets'):
  print(f'CREATE TABLE {name} (id uuid PRIMARY KEY);')
PY
 cat <<'SQL'
CREATE TABLE newsroom_private.homepage_versions(id uuid PRIMARY KEY);
ALTER TABLE newsroom_private.homepage_versions ADD COLUMN selections jsonb NOT NULL DEFAULT '[]'::jsonb;
INSERT INTO newsroom_private.homepage_versions(id,selections)
VALUES('30000000-0000-4000-8000-000000000099',
       '[{"storyId":"10000000-0000-4000-8000-000000000001","slot":"lead","position":0}]'::jsonb);
ALTER TABLE public.story_categories ADD COLUMN story_id uuid REFERENCES public.stories(id);
ALTER TABLE public.story_tags ADD COLUMN story_id uuid REFERENCES public.stories(id);
ALTER TABLE public.media_asset_tags ADD COLUMN media_asset_id uuid REFERENCES public.media_assets(id);
CREATE FUNCTION newsroom_private.synthetic_live_taxonomy_guard()
RETURNS trigger LANGUAGE plpgsql AS $guard$
BEGIN RAISE EXCEPTION 'synthetic live publication taxonomy guard';END $guard$;
CREATE TRIGGER ct06c_guard_live_category BEFORE DELETE ON public.story_categories
FOR EACH ROW EXECUTE FUNCTION newsroom_private.synthetic_live_taxonomy_guard();
CREATE TRIGGER ct06c_guard_live_tag BEFORE DELETE ON public.story_tags
FOR EACH ROW EXECUTE FUNCTION newsroom_private.synthetic_live_taxonomy_guard();
INSERT INTO public.stories(id)
SELECT ('10000000-0000-4000-8000-'||lpad(i::text,12,'0'))::uuid FROM generate_series(1,24) i;
-- The staged multimedia schema adds nested RESTRICT edges absent from the backup.
ALTER TABLE newsroom_private.story_video_releases
 ADD COLUMN story_id uuid REFERENCES public.stories(id) ON DELETE RESTRICT,
 ADD COLUMN show_id uuid REFERENCES newsroom_private.podcast_shows(id) ON DELETE RESTRICT;
ALTER TABLE newsroom_private.recording_version_releases
 ADD COLUMN version_id uuid REFERENCES public.story_versions(id) ON DELETE RESTRICT;
INSERT INTO newsroom_private.podcast_shows SELECT id FROM public.stories ORDER BY id LIMIT 1;
INSERT INTO public.story_versions SELECT id FROM newsroom_private.podcast_shows;
INSERT INTO newsroom_private.story_video_releases SELECT id,id,id FROM newsroom_private.podcast_shows;
ALTER TABLE newsroom_private.story_video_releases ADD COLUMN base_release_id uuid
 REFERENCES newsroom_private.story_video_releases(id) ON DELETE RESTRICT;
ALTER TABLE newsroom_private.recording_version_releases ADD COLUMN release_id uuid
 REFERENCES newsroom_private.story_video_releases(id) ON DELETE RESTRICT;
INSERT INTO newsroom_private.recording_version_releases SELECT id,id,id FROM public.story_versions;
INSERT INTO newsroom_private.story_video_releases
 SELECT gen_random_uuid(),story_id,show_id,id FROM newsroom_private.story_video_releases;
ALTER TABLE newsroom_private.story_video_release_files ADD COLUMN release_id uuid
 REFERENCES newsroom_private.story_video_releases(id) ON DELETE RESTRICT;
INSERT INTO newsroom_private.story_video_release_files SELECT id,id FROM newsroom_private.story_video_releases;
ALTER TABLE newsroom_private.unified_podcast_distribution ADD COLUMN release_id uuid
 REFERENCES newsroom_private.story_video_releases(id) ON DELETE RESTRICT;
INSERT INTO newsroom_private.unified_podcast_distribution SELECT id,id FROM newsroom_private.story_video_releases;
INSERT INTO newsroom_private.multimedia_originals SELECT gen_random_uuid() FROM generate_series(1,4);
INSERT INTO newsroom_private.editorial_videos SELECT gen_random_uuid() FROM generate_series(1,1);
INSERT INTO public.video_shorts SELECT gen_random_uuid() FROM generate_series(1,8);
ALTER TABLE newsroom_private.editorial_videos ADD COLUMN source_id uuid REFERENCES newsroom_private.multimedia_originals(id) ON DELETE RESTRICT;
ALTER TABLE newsroom_private.editorial_videos ADD COLUMN caption_en_id uuid REFERENCES newsroom_private.multimedia_originals(id) ON DELETE RESTRICT;
ALTER TABLE newsroom_private.editorial_videos ADD COLUMN caption_es_id uuid REFERENCES newsroom_private.multimedia_originals(id) ON DELETE RESTRICT;
ALTER TABLE newsroom_private.podcast_episodes ADD COLUMN source_id uuid REFERENCES newsroom_private.multimedia_originals(id) ON DELETE RESTRICT;
ALTER TABLE newsroom_private.podcast_episodes ADD COLUMN caption_en_id uuid REFERENCES newsroom_private.multimedia_originals(id) ON DELETE RESTRICT;
ALTER TABLE newsroom_private.podcast_episodes ADD COLUMN caption_es_id uuid REFERENCES newsroom_private.multimedia_originals(id) ON DELETE RESTRICT;
UPDATE newsroom_private.editorial_videos SET source_id=(SELECT id FROM newsroom_private.multimedia_originals LIMIT 1);
ALTER TABLE newsroom_private.editorial_video_publications ADD COLUMN video_id uuid REFERENCES newsroom_private.editorial_videos(id) ON DELETE RESTRICT;
INSERT INTO newsroom_private.editorial_video_publications SELECT gen_random_uuid(),id FROM newsroom_private.editorial_videos;
ALTER TABLE newsroom_private.short_caption_tracks ADD COLUMN short_id uuid REFERENCES public.video_shorts(id);
ALTER TABLE newsroom_private.short_media_sources ADD COLUMN short_id uuid REFERENCES public.video_shorts(id);
INSERT INTO newsroom_private.short_media_sources SELECT gen_random_uuid(),id FROM public.video_shorts;
ALTER TABLE newsroom_private.story_video_release_files ADD COLUMN source_id uuid REFERENCES newsroom_private.multimedia_originals(id) ON DELETE RESTRICT;
UPDATE newsroom_private.story_video_release_files SET source_id=(SELECT id FROM newsroom_private.multimedia_originals LIMIT 1);
INSERT INTO public.media_assets(id,url,storage_path,mime_type)
SELECT ('20000000-0000-4000-8000-'||lpad(i::text,12,'0'))::uuid,
'https://synthetic-clean-room.supabase.co/no-longer-public/'||i,
'legacy/'||i,'image/png' FROM generate_series(1,25) i;
INSERT INTO public.story_categories(id,story_id) VALUES
('30000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001');
INSERT INTO public.story_tags(id,story_id) VALUES
('30000000-0000-4000-8000-000000000002','10000000-0000-4000-8000-000000000001');
INSERT INTO public.media_asset_tags(id,media_asset_id) VALUES
('30000000-0000-4000-8000-000000000003','20000000-0000-4000-8000-000000000001');
CREATE FUNCTION newsroom_private.synthetic_epoch() RETURNS trigger LANGUAGE plpgsql AS $fn$
BEGIN INSERT INTO newsroom_private.story_review_epochs VALUES(OLD.story_id); RETURN OLD; END $fn$;
CREATE TRIGGER bump_epoch AFTER DELETE ON public.story_tags
FOR EACH ROW EXECUTE FUNCTION newsroom_private.synthetic_epoch();
SQL
} | docker exec -i "$name" psql -X -v ON_ERROR_STOP=1 -U postgres -d postgres

# Each denial starts from the original fixture in a fresh session.
negative_reset() {
 local reason="$1" authorize="$2" digest="$3" object_count="$4" expected="${5:-Reset preflight denied}"
 local output
 if output=$(
  {
   if [[ "$authorize" != unset ]]; then printf "SET ct.clean_slate_reset_authorized='%s';\n" "$authorize"; fi
   if [[ "$digest" != unset ]]; then printf "SET ct.clean_slate_backup_sha256='%s';\n" "$digest"; fi
   cat supabase/staged/ct_clean_slate_editorial_reset.sql
  } | docker exec -i "$name" psql -X -v ON_ERROR_STOP=1 -U postgres -d postgres 2>&1
 ); then
  echo "FAIL: $reason reset unexpectedly committed" >&2; exit 1
 fi
 if ! grep -Fq "$expected" <<<"$output"; then
  echo "FAIL: $reason failed for an unexpected reason" >&2; exit 1
 fi
 docker exec -i "$name" psql -X -v ON_ERROR_STOP=1 -U postgres -d postgres <<SQL
DO \$verify\$
BEGIN
 IF (SELECT count(*) FROM public.stories)<>24
 OR (SELECT count(*) FROM public.media_assets)<>25
 OR (SELECT count(*) FROM auth.users)<>4
 OR (SELECT count(*) FROM public.homepage_layout_drafts WHERE jsonb_array_length(selections)>0)<>1
 OR (SELECT count(*) FROM newsroom_private.homepage_versions WHERE jsonb_array_length(selections)>0)<>1
 OR (SELECT count(*) FROM public.story_categories)<>1
 OR (SELECT count(*) FROM public.story_tags)<>1
 OR (SELECT count(*) FROM newsroom_private.multimedia_originals)<>4
 OR (SELECT count(*) FROM newsroom_private.editorial_videos)<>1
 OR (SELECT count(*) FROM public.video_shorts)<>8
 OR (SELECT count(*) FROM newsroom_private.short_caption_tracks)<>0
 OR (SELECT count(*) FROM newsroom_private.story_video_release_files)<>2
 OR (SELECT count(*) FROM newsroom_private.unified_podcast_distribution)<>2
 OR (SELECT count(*) FROM newsroom_private.story_video_releases)<>2
 OR (SELECT count(*) FROM newsroom_private.recording_version_releases)<>1
 OR (SELECT count(*) FROM public.media_asset_tags)<>1
 OR EXISTS(SELECT 1 FROM newsroom_private.story_review_epochs)
 OR (SELECT count(*) FROM pg_trigger WHERE tgname IN
  ('ct06c_guard_live_category','ct06c_guard_live_tag') AND tgenabled='O')<>2
 OR (SELECT count(*) FROM storage.objects WHERE bucket_id='media')<>$object_count
 THEN RAISE EXCEPTION 'Negative reset changed preserved data or trigger state'; END IF;
END \$verify\$;
SQL
 echo "clean_slate_negative_reset_${reason}_passed"
}
digest=$(printf '%064d' 0)
negative_reset missing_authorization unset "$digest" 0
negative_reset wrong_authorization no "$digest" 0
negative_reset missing_digest yes unset 0
negative_reset malformed_digest yes invalid 0
docker exec -i "$name" psql -X -v ON_ERROR_STOP=1 -U postgres -d postgres <<'SQL'
INSERT INTO storage.objects VALUES('media','must-purge-before-reset.png');
SQL
negative_reset unpurged_storage yes "$digest" 1
docker exec -i "$name" psql -X -v ON_ERROR_STOP=1 -U postgres -d postgres <<'SQL'
DELETE FROM storage.objects WHERE bucket_id='media' AND name='must-purge-before-reset.png';
CREATE FUNCTION newsroom_private.synthetic_abort() RETURNS trigger LANGUAGE plpgsql AS $fn$
BEGIN
 IF EXISTS(SELECT 1 FROM public.stories) OR EXISTS(SELECT 1 FROM public.media_assets)
 OR EXISTS(SELECT 1 FROM public.homepage_layout_drafts WHERE selections<>'[]'::jsonb)
 THEN RAISE EXCEPTION 'Rollback test ran too early'; END IF;
 RAISE EXCEPTION 'Synthetic late failure';
END $fn$;
CREATE TRIGGER force_rollback BEFORE UPDATE ON newsroom_private.homepage_versions
FOR EACH ROW EXECUTE FUNCTION newsroom_private.synthetic_abort();
SQL
negative_reset late_rollback yes "$digest" 0 'Synthetic late failure'
{
 cat <<'SQL'
DROP TRIGGER force_rollback ON newsroom_private.homepage_versions;
SET ct.clean_slate_reset_authorized='yes';
SET ct.clean_slate_backup_sha256='aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa';
SQL
 cat supabase/staged/ct_clean_slate_editorial_reset.sql
 cat <<'SQL'
DO $verify_reset$
BEGIN
 IF (SELECT count(*) FROM public.stories)<>0
 OR (SELECT count(*) FROM public.media_assets)<>0
 OR (SELECT count(*) FROM auth.users)<>4
 OR (SELECT count(*) FROM public.homepage_layout_drafts)<>1
 OR EXISTS(SELECT 1 FROM public.homepage_layout_drafts WHERE selections <> '[]'::jsonb)
 OR EXISTS(SELECT 1 FROM newsroom_private.multimedia_originals)
 OR EXISTS(SELECT 1 FROM newsroom_private.editorial_videos)
 OR EXISTS(SELECT 1 FROM public.video_shorts)
 OR EXISTS(SELECT 1 FROM newsroom_private.short_caption_tracks)
 OR EXISTS(SELECT 1 FROM newsroom_private.story_video_release_files)
 OR EXISTS(SELECT 1 FROM newsroom_private.unified_podcast_distribution)
 OR EXISTS(SELECT 1 FROM newsroom_private.story_video_releases)
 OR EXISTS(SELECT 1 FROM newsroom_private.recording_version_releases)
 OR EXISTS(SELECT 1 FROM newsroom_private.homepage_versions WHERE selections <> '[]'::jsonb)
 OR (SELECT count(*) FROM pg_trigger t WHERE t.tgname IN(
        'ct06c_guard_live_category','ct06c_guard_live_tag') AND t.tgenabled='O')<>2
 THEN RAISE EXCEPTION 'Synthetic editorial reset or trigger restoration failed'; END IF;
END $verify_reset$;
SELECT 'clean_slate_editorial_reset_passed' AS result;
SQL
 # Only this disposable fixture replaces the production-specific MD5 and host.
 python3 - <<'PY'
from pathlib import Path
s=Path('supabase/staged/ct_clean_slate_media_security.sql').read_text()
fingerprint="'932d0218692dd0dead9c8b868bd4df9a'"
assert s.count(fingerprint)==1
print("BEGIN; SET LOCAL search_path=''; SELECT set_config('ct.synthetic_view_hash',md5(pg_get_viewdef('public.media_public_assets'::regclass,true)),false); COMMIT;")
s=s.replace(fingerprint,"current_setting('ct.synthetic_view_hash')")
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
