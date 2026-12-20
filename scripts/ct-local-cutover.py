"""Mac-only extension of the pinned v22 isolated rehearsal. No hosted connection."""
import hashlib
import re
import pathlib
import subprocess
import sys

PIN = '9fe92efe74f59a419418dafc8dd9890e6efe6ce3'
V22 = '362f493d24af07065c3c5a83b1361cd76fbd96653c42f6c348962b3e604abea9'
HOME = pathlib.Path.home()

def classify(stderr, statement):
    # Never echo PostgreSQL messages, DETAIL, row values or paths.
    match = re.search(r'ERROR:\s+([A-Z0-9]{5}):\s*([^\n]*)',stderr)
    code, message = match.groups() if match else ('unknown','')
    reason = next((x for x in (
        'Reset preflight denied','Reset blocked','Homepage layout preservation',
        'Unknown FK dependency','Deletion dependency cycle','Reset left rows in',
        'Reset postconditions failed','Clean-slate media preconditions',
        'Media view fingerprint mismatch','Public media projection verification') if message.startswith(x)), 'database exception')
    detail = []
    if reason == 'Public media projection verification':
        detail.extend(flag for flag in ('view_options','raw_select','schema_usage','projection_rows','bucket_privacy')
                      if flag in message.split(': ')[-1].split(','))
    for name in sorted(set(re.findall(r"'((?:public|newsroom_private)\.[a-z_]+)'::regclass",statement))):
        if 'DELETE FROM '+name+'"' in stderr or message == 'Reset left rows in '+name:
            detail.append(name)
    for line in re.findall(r'line ([0-9]{1,5}) at ',stderr)[:4]:
        detail.append('line '+line)
    return ' / '.join([code,reason]+detail)

def build(repo, original):
    if hashlib.sha256(original).hexdigest() != V22:
        raise SystemExit('Expected unchanged Downloads/clear_talks_recovery_check_v22.py')
    source = original.decode()
    def staged(name):
        return subprocess.check_output(['git','-C',str(repo),'show',
            PIN+':supabase/staged/ct_clean_slate_'+name+'.sql']).decode()
    reset, media = staged('editorial_reset'), staged('media_security')
    if hashlib.sha256(reset.encode()).hexdigest() != 'c2528381ed52a65687216bc14b19fe4831b66c510e3d832b6a2841011463535e':
        raise SystemExit('SQL checksum mismatch')
    if hashlib.sha256(media.encode()).hexdigest() != '2440982bbb5067302d6cea92ecd8c12aefd6f2ec2731d8f81bd5a8280b2d52a3':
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
        def checked_stage(statement,label):
            verify_no_network()
            proc=subprocess.run(local_psql('-q'),input=statement,cwd=work,env=env,text=True,capture_output=True)
            if proc.returncode:
                diagnostic=classify(proc.stderr,statement)
                print('Local diagnostic - '+label+' / '+diagnostic,flush=True)
                if 'Reset preflight denied' in diagnostic or 'Reset blocked' in diagnostic:
                    checks=RESET_SQL.split('DO $preflight$',1)[1].split(' IF ',1)[1].split(' THEN RAISE',1)[0].split('    OR ',12)
                    for key,check in zip(('role','approval','digest','stories','media','accounts','originals','videos','shorts','captions','bucket','objects','guards'),checks):
                        if sql(settings+'SELECT ('+check+')::text')!='false':
                            print('Preflight mismatch - '+key,flush=True)
                if 'Unknown FK dependency' in diagnostic:
                    targets=RESET_SQL.split('DECLARE pending regclass[] := ARRAY[',1)[1].split('];',1)[0]
                    predicate=RESET_SQL.split('SELECT 1 FROM pg_constraint fk',1)[1].split(') THEN RAISE EXCEPTION',1)[0]
                    # Walk outward from rejected edges. UNION terminates cycles.
                    rows=sql("WITH RECURSIVE scope AS (SELECT ARRAY["+targets+"] AS pending), edges(child,parent,action_code) AS (SELECT fk.conrelid,fk.confrelid,fk.confdeltype FROM scope,pg_constraint fk "+predicate+" UNION SELECT f.conrelid,f.confrelid,f.confdeltype FROM edges e JOIN pg_constraint f ON f.confrelid=e.child WHERE f.contype='f' AND NOT f.conrelid=ANY(ARRAY["+targets+"])) SELECT child::regclass::text||' -> '||parent::regclass::text||' action='||action_code::text FROM edges ORDER BY 1")
                    for row in rows.splitlines():
                        if safe_edge(row): print('Unexpected schema dependency - '+row,flush=True)
                raise RuntimeError(label+' failed. '+diagnostic)
        checked_stage(settings+RESET_SQL,'Isolated content reset')
        verify_no_network()
        print('Restored anonymous access before media migration (raw SELECT, private schema USAGE):',sql("select has_table_privilege('anon','public.media_assets','SELECT'),has_schema_privilege('anon','newsroom_private','USAGE')"),flush=True)
        checked_stage(MEDIA_SQL,'Isolated private media migration')
        require(owner_boundary_snapshot(sql)==owner_baseline,'Owner boundary changed during cutover')
        require(sql("select (not exists(select from public.stories) and not exists(select from public.media_assets) and (select count(*) from auth.users)=4 and (select count(*) from pg_trigger where tgname in ('ct06c_guard_live_category','ct06c_guard_live_tag') and tgenabled='O')=2)::text")=='true','Final cutover counts or guards failed')
"""
    source = source.replace(marker,marker+extra).replace("'protected_original_rows_preserved':True","'protected_original_rows_preserved_before_reset':True,'isolated_cutover_passed':True,'storage_purge_simulated':True,'cutover_source':CUTOVER_PIN")
    return compile(source,'pinned-v22-local-cutover','exec'),dict(classify=classify,safe_edge=lambda row:re.fullmatch(r"[a-z_][a-z0-9_.]{0,126} -> [a-z_][a-z0-9_.]{0,126} action=[arcnd]",row),RESET_SQL=reset,MEDIA_SQL=media,CUTOVER_PIN=PIN)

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
