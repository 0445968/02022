"""Mac-only extension of the pinned v22 isolated rehearsal. No hosted connection."""
import hashlib
import pathlib
import subprocess
import sys

PIN = '8ffdae653f9aca66df0370a734ef6486f72304c6'
V22 = '362f493d24af07065c3c5a83b1361cd76fbd96653c42f6c348962b3e604abea9'
HOME = pathlib.Path.home()

def build(repo, original):
    if hashlib.sha256(original).hexdigest() != V22:
        raise SystemExit('Expected unchanged Downloads/clear_talks_recovery_check_v22.py')
    source = original.decode()
    def staged(name):
        return subprocess.check_output(['git','-C',str(repo),'show',
            PIN+':supabase/staged/ct_clean_slate_'+name+'.sql']).decode()
    reset, media = staged('editorial_reset'), staged('media_security')
    if hashlib.sha256(reset.encode()).hexdigest() != 'cb07ab58680a9fa33caf55081cdca6c8594b6d78ac1070a5501d86315070fc93':
        raise SystemExit('SQL checksum mismatch')
    if hashlib.sha256(media.encode()).hexdigest() != '6f85c7ca78c2f9aac8635e010b6c2e377704cd5a4a5c761c09cc582c1f8b419b':
        raise SystemExit('SQL checksum mismatch')
    marker = "        print('All fourteen candidate SQL files and protected original rows passed. New flags remain disabled.',flush=True)"
    if source.count(marker) != 1:
        raise SystemExit('Unexpected rehearsal layout')
    extra = """
        verify_no_network()
        require(isolated_created and db_container==isolated_container,'Expected isolated restore')
        require(input('Type TEST LOCAL RESET to clear ONLY the disposable restored copy: ').strip()=='TEST LOCAL RESET','Cancelled before local reset.')
        verify_no_network()
        # Only metadata was restored here. Physical Storage replay is separate.
        sql("BEGIN; SET LOCAL storage.allow_delete_query='true'; UPDATE storage.buckets SET public=false WHERE id='media'; DELETE FROM storage.objects WHERE bucket_id IN ('media','media-drafts','media-origin','video-shorts','multimedia-originals','editorial-video-delivery','podcast-delivery','short-caption-delivery'); COMMIT;",'Simulated local Storage metadata purge',admin=True)
        receipt_hash=digest(backup/'checksums.json')
        verify_no_network()
        settings="SET ct.clean_slate_reset_authorized='yes'; SET ct.clean_slate_backup_sha256='"+receipt_hash+"';"
        sql(settings+RESET_SQL,'Isolated content reset')
        verify_no_network()
        sql(MEDIA_SQL,'Isolated private media migration')
        require(owner_boundary_snapshot(sql)==owner_baseline,'Owner boundary changed during cutover')
        require(sql("select (not exists(select from public.stories) and not exists(select from public.media_assets) and (select count(*) from auth.users)=4 and (select count(*) from pg_trigger where tgname in ('ct06c_guard_live_category','ct06c_guard_live_tag') and tgenabled='O')=2)::text")=='true','Final cutover counts or guards failed')
"""
    source = source.replace(marker,marker+extra).replace("'protected_original_rows_preserved':True","'protected_original_rows_preserved_before_reset':True,'isolated_cutover_passed':True,'storage_purge_simulated':True,'cutover_source':CUTOVER_PIN")
    return compile(source,'pinned-v22-local-cutover','exec'),dict(RESET_SQL=reset,MEDIA_SQL=media,CUTOVER_PIN=PIN)

if __name__=='__main__':
    repo=HOME/'clear-talks-pcr-rehearsal'
    code,scope=build(repo,(HOME/'Downloads/clear_talks_recovery_check_v22.py').read_bytes())
    if sys.argv[1:]==['--check-wrapper']:
        print('Verified recovery checksum, staged SQL sources and wrapper compilation.')
        sys.exit()
    if sys.argv[1:] not in ([],['--preflight-only']):
        sys.exit('Options: --check-wrapper or --preflight-only')
    sys.argv[1:1]=['--repo',str(repo)]
    scope['__name__']='__main__'
    exec(code,scope)
