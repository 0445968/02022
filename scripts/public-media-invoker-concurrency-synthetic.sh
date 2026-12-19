#!/usr/bin/env bash
# Synthetic-only concurrency check for the public-media invoker experiment.
# Runs ONLY inside the disposable PostgreSQL-17 CI container; no host ports or
# credentials, no connection to a linked or hosted Supabase project.
set -euo pipefail
name="${1:?synthetic container name required}"
[[ "$name" == ct-media-test-* ]] || { echo "Refusing non-synthetic container" >&2; exit 2; }
db=(docker exec -i "$name" psql -X -v ON_ERROR_STOP=1 -U postgres -d ct_media_projection_test)
query() { printf '%s\n' "$1" | "${db[@]}" -Atq; }
[[ "$(query "SELECT current_database()")" == ct_media_projection_test ]] || exit 2
[[ "$(query "SELECT current_setting('ct.synthetic_media_fixture',true)")" == "" ]] || true
# The public projection is already created and the original fixture assertions
# have passed. An approved synthetic row becomes visible to anon after COMMIT.
query "INSERT INTO public.media_assets(id,url,storage_path) VALUES(19,'https://fixture.invalid/media/19','19')" >/dev/null
[[ "$(query "SET ROLE anon; SELECT count(*) FROM public.media_public_assets WHERE id=19")" == 1 ]] || {
  echo "Precondition: approved synthetic media must be visible" >&2; exit 1;
}
# Transaction A updates the authoritative media record and its trigger mirror,
# then sleeps before COMMIT. Transaction B must still observe the prior
# committed public projection under READ COMMITTED, never a partial edit.
(
  printf "%s\n" "BEGIN; UPDATE public.media_assets SET rights_status='restricted',caption='not public' WHERE id=19; SELECT pg_sleep(4) /* ct_media_parallel_update */; COMMIT;" |
    "${db[@]}" -Atq >/dev/null
) &
writer=$!
cleanup(){ kill "$writer" 2>/dev/null || true; wait "$writer" 2>/dev/null || true; }
trap cleanup EXIT
seen=0
for i in {1..30}; do
  active="$(query "SELECT count(*) FROM pg_stat_activity WHERE state='active' AND query LIKE '%pg_sleep(4) /* ct_media_parallel_update */%' AND pid<>pg_backend_pid()")"
  if [[ "$active" != 0 ]]; then seen=1; break; fi
  sleep 0.1
done
[[ "$seen" == 1 ]] || { echo "Concurrent transaction did not reach barrier" >&2; exit 1; }
[[ "$(query "SET ROLE anon; SELECT count(*) FROM public.media_public_assets WHERE id=19")" == 1 ]] || {
  echo "Dirty/uncommitted media state leaked to anonymous reader" >&2; exit 1;
}
wait "$writer"
trap - EXIT
[[ "$(query "SET ROLE anon; SELECT count(*) FROM public.media_public_assets WHERE id=19")" == 0 ]] || {
  echo "Committed restriction not enforced" >&2; exit 1;
}
# One transaction restores rights and changes public caption; no stale payload
# may emerge from the trigger and validation predicate after its COMMIT.
query "UPDATE public.media_assets SET rights_status='licensed',caption='public again' WHERE id=19" >/dev/null
[[ "$(query "SET ROLE anon; SELECT count(*) FROM public.media_public_assets WHERE id=19 AND caption='public again'")" == 1 ]] || {
  echo "Authorized transaction did not publish coherent display projection" >&2; exit 1;
}
query "DELETE FROM public.media_assets WHERE id=19" >/dev/null
[[ "$(query "SET ROLE anon; SELECT count(*) FROM public.media_public_assets WHERE id=19")" == 0 ]] || {
  echo "Deleted media survived public projection" >&2; exit 1;
}
echo "synthetic_media_concurrency_contract_passed"
