/**
 * Real local Supabase Auth + PostgREST + Storage + built Next app.
 * CI-only synthetic identities; never link or use hosted Supabase.
 */
import assert from 'node:assert/strict';
import {randomBytes,randomUUID} from 'node:crypto';
import {spawn,spawnSync} from 'node:child_process';
import {once} from 'node:events';
import {readFileSync,writeFileSync,mkdirSync,readdirSync} from 'node:fs';
import {resolve,basename} from 'node:path';
import {pathToFileURL} from 'node:url';
import {createClient} from '@supabase/supabase-js';
import postgres from 'postgres';
import {createWorkerQuery} from '../lib/permissions/translation-worker-query.ts';
import {createTranslationWorker,createTranslationWorkerPreview} from '../lib/permissions/translation-worker-contract.ts';
import {PROPOSED_STAFF_ROLE_GRANTS} from '../lib/permissions/role-presets.ts';

assert.equal(process.env.CI,'true');
assert.equal(process.env.CT15_REAL_LOCAL_PLATFORM,'yes');
assert.equal(process.env.DEV_AUTH_BYPASS,'false');
assert.ok(!process.env.SUPABASE_ACCESS_TOKEN&&!process.env.SUPABASE_SERVICE_ROLE_KEY&&!process.env.NEXT_PUBLIC_SUPABASE_URL);
const output=resolve('ct15-platform-evidence');
mkdirSync(output,{recursive:true});
const report={scope:'real local Supabase services; synthetic legacy schema and accounts, NOT a hosted restore',stages:[],checks:[],roleErrors:[],success:false};
const checkpoint=()=>writeFileSync(resolve(output,'results.json'),JSON.stringify(report,null,2));
const mark=(stage)=>{report.stages.push(stage);console.log('STAGE '+stage);checkpoint();};
const check=(name,ok)=>{report.checks.push({name,ok:!!ok});console.log((ok?'PASS ':'FAIL ')+name);checkpoint();assert.ok(ok,name);};
const values=Object.fromEntries(readFileSync(process.env.CT15_LOCAL_STATUS_FILE,'utf8').split(/\r?\n/).flatMap(line=>{
 const m=line.match(/^([A-Z_]+)=(?:"([^"]*)"|([^\s]+))$/);
 return m?[[m[1],m[2]??m[3]]]:[];
}));
const api=new URL(values.API_URL),db=new URL(values.DB_URL);
assert.ok(api.protocol==='http:'&&['127.0.0.1','localhost'].includes(api.hostname)&&api.port==='54321'&&api.pathname==='/');
assert.ok(['postgresql:','postgres:'].includes(db.protocol)&&['127.0.0.1','localhost'].includes(db.hostname)&&db.port==='54322'&&db.pathname==='/postgres'&&db.username==='postgres'&&!db.search&&!db.hash);
assert.ok(values.ANON_KEY&&values.SERVICE_ROLE_KEY&&values.ANON_KEY!==values.SERVICE_ROLE_KEY);
const dbEnv=Object.fromEntries(Object.entries(process.env).filter(([key])=>!key.startsWith('PG')&&!/DATABASE_URL|SUPABASE_/.test(key)));
dbEnv.PGPASSWORD=decodeURIComponent(db.password);dbEnv.PGCONNECT_TIMEOUT='5';
// NextURL normalizes loopback hostnames to localhost. Use the same canonical
// hostname for real browser navigation and Origin, not a forged Origin alias.
const apiOrigin=api.origin,appOrigin='http://localhost:3016';
const creds=[values.ANON_KEY,values.SERVICE_ROLE_KEY,values.JWT_SECRET,dbEnv.PGPASSWORD].filter(Boolean);
const redact=x=>creds.reduce((v,k)=>v.split(k).join('[redacted]'),String(x)).replace(/eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+/g,'[redacted jwt]');
let sqlSequence=0;
function sql(label,args,input){
 // Every command gets its own evidence file, including commands within the
 // same browser stage. Reject missing -c arguments before spawning psql.
 for(let i=0;i<args.length;i++)if(/^-[A-Za-z]*c$/.test(args[i]))assert.ok(typeof args[i+1]==='string'&&args[i+1].trim(),label+' missing psql command argument');
 const artifact='sql-'+String(++sqlSequence).padStart(4,'0')+'.log';
 const p=spawnSync('psql',['-X','-w','-h',db.hostname,'-p','54322','-U','postgres','-d','postgres','-v','ON_ERROR_STOP=1',...args],{env:dbEnv,encoding:'utf8',input,timeout:90000,maxBuffer:8*1024*1024});
 writeFileSync(resolve(output,artifact),redact((p.stdout??'')+(p.stderr??'')));
 if(p.status!==0&&process.env.PCR_MODERN_OWNER_ACCEPTANCE==='yes'){
  // Synthetic-only SQL failures: print only SQLSTATE/error lines from the already-redacted log.
  console.error(redact(p.stderr??'').split('\n').filter(l=>/ERROR:|FATAL:|SQLSTATE|option requires an argument|psql: hint:|psql: error:/i.test(l)).map(l=>l.slice(0,500)).slice(-5).join('\n'));
 }
 assert.equal(p.status,0,label+' failed; inspect '+artifact);
 return p.stdout.trim();
}
const apply=path=>{mark(path);sql(path,['-f',path]);};
const quote=value=>"'"+String(value).replaceAll("'","''")+"'";
const uuid=v=>{assert.match(v,/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i);return quote(v)+'::uuid';};
const service=createClient(apiOrigin,values.SERVICE_ROLE_KEY,{auth:{persistSession:false,autoRefreshToken:false}});
const client=()=>createClient(apiOrigin,values.ANON_KEY,{auth:{persistSession:false,autoRefreshToken:false}});
const password='Ct15!'+randomBytes(24).toString('hex');
creds.push(password);
const modern=process.env.PCR_MODERN_OWNER_ACCEPTANCE==='yes';
const unified=process.env.PCR_UNIFIED_HISTORICAL_ACCEPTANCE==='yes';
assert.ok(!unified||modern);
assert.ok(!modern||process.env.CT19_LEGACY_ONLY!=='yes');
const roles=['owner','editor','staff_writer','freelancer','moderator','reader','legacy'];
const users={};
let browser,app;
try{
 mark('fresh local platform guard');
 check('fresh app schema and real managed storage helper',sql('fresh guard',['-Atc',"select (to_regclass('public.profiles') is null and to_regclass('public.staff_memberships') is null and to_regprocedure('storage.allow_only_operation(text)') is not null)::text"])==='true');
 const legacy=readdirSync('supabase/migrations').filter(x=>/^20260.*\.sql$/.test(x)).sort();
 const omitted=new Set(['20260830171808_dev_auth_bypass_policies.sql','20260908_dev_editorial_profiles_update.sql']);
 assert.equal(legacy.length,23);
 for(const name of legacy){
  if(omitted.has(name))continue;
  if(name==='20260902_create_comments.sql')apply('tests/fixtures/ct15-local-legacy-profile.sql');
  if(name==='20260908_editorial_profiles_editor_update.sql')apply('tests/fixtures/ct15-local-legacy-extras.sql');
  apply('supabase/migrations/'+name);
 }
 mark('legacy baseline grants and removal of embedded dev policies');
 // Only legacy fixture grants, never re-grant privileges after forward migrations.
 const seed=readFileSync('tests/fixtures/ct15-local-legacy-seed.sql','utf8').split('insert into auth.users')[0];
 assert.ok(seed.includes('drop policy')&&!seed.includes('insert into auth.users'));
 sql('legacy grant setup',['-f','-'],seed);
 mark('real Auth admin create seven synthetic users');
 for(const role of roles){
  const email='ct15-'+role+'@example.test';
  const {data,error}=await service.auth.admin.createUser({email,password,email_confirm:true});
  assert.ok(!error&&data.user?.id,'local Auth create '+role);
  users[role]={email,id:data.user.id};
 }
 const storyIds={public:randomUUID(),registered:randomUUID(),premium:randomUUID(),assigned:randomUUID(),other:randomUUID()};
 const storyRows=Object.entries(storyIds).map(([kind,id])=>{
  const status=['assigned','other'].includes(kind)?'draft':'published';
  const access=['registered','premium'].includes(kind)?kind:'public';
  return '('+[uuid(id),quote('ct15-'+kind),quote('CT15 '+kind+' story'),quote(status),quote(access),status==='draft'?'null':"now()-interval '1 day'",uuid(users.legacy.id),uuid(users.legacy.id),quote(JSON.stringify({type:'doc',content:[{type:'paragraph',content:[{type:'text',text:'CT15 synthetic story copy'}]}]}))+'::jsonb'].join(',')+')';
 });
 mark('synthetic legacy content seed through database owner');
 sql('legacy content',['-f','-'],"update public.profiles set is_editor=true,is_author=true where id="+uuid(users.legacy.id)+";\n"+
 "update public.profiles set display_name='CT15 Reader' where id="+uuid(users.reader.id)+";\n"+
 "insert into public.stories(id,slug,headline,status,access_level,published_at,author_id,created_by,body) values "+storyRows.join(',')+";\n"+
 "insert into public.story_revisions(story_id,headline,slug,author_id,created_by) values("+uuid(storyIds.public)+",'CT15 unpublished revision','ct15-public',"+uuid(users.legacy.id)+","+uuid(users.legacy.id)+");");
 // Verify the actual legacy Auth/REST publishing path before the full
 // forward migration. The isolated candidate is installed and removed
 // only in this disposable local stack; no production identity is used.
 if(!modern){
 mark('CT19 legacy-only real Auth, public draft and revision lifecycle');
  const legacyOwner=client(),readerBefore=client(),anonBefore=client();
  for(const [role,c] of [['legacy',legacyOwner],['reader',readerBefore]]){
   const login=await c.auth.signInWithPassword({email:users[role].email,password});
   check('CT19 legacy '+role+' real login',!login.error&&login.data.user?.id===users[role].id);
  }
  const temporaryId=randomUUID(),slug='ct19-legacy-'+temporaryId;
  const homepageFunctionBefore=sql('CT19 original homepage RPC',['-Atc',"select pg_get_functiondef('public.publish_homepage_layout(jsonb,uuid)'::regprocedure)"]);
  sql('CT19 local legacy owner lock',['-f','-'],"begin;\nset local ct19.approved_owner_id="+quote(users.legacy.id)+";\n"+readFileSync('supabase/staged/ct19_legacy_owner_lock.sql','utf8')+'\n'+readFileSync('supabase/staged/ct19_legacy_homepage_guard.sql','utf8')+"\ncommit;");
  const body={type:'doc',content:[{type:'paragraph',content:[{type:'text',text:'CT19 synthetic article'}]}]};
  const draft={id:temporaryId,slug,headline:'CT19 legacy borrador',language:'es',status:'draft',access_level:'public',author_id:users.legacy.id,created_by:users.legacy.id,body};
  const created=await legacyOwner.from('stories').insert(draft).select('id,status').single();
  check('CT19 owner creates Spanish draft',!created.error&&created.data?.status==='draft');
  const hidden=await anonBefore.from('stories').select('id').eq('id',temporaryId);
  check('CT19 anonymous cannot read draft',!hidden.error&&hidden.data.length===0);
  const readerDraft=await readerBefore.from('stories').select('id').eq('id',temporaryId);
  check('CT19 reader cannot read draft',!readerDraft.error&&readerDraft.data.length===0);
  const edited=await legacyOwner.from('stories').update({headline:'CT19 legacy listo'}).eq('id',temporaryId).select('headline').single();
  check('CT19 owner saves draft',!edited.error&&edited.data?.headline==='CT19 legacy listo');
  const publishedAt=new Date().toISOString();
  const published=await legacyOwner.from('stories').update({status:'published',published_at:publishedAt}).eq('id',temporaryId).select('status').single();
  check('CT19 owner direct publish without team review',!published.error&&published.data?.status==='published');
  const before=await anonBefore.from('stories').select('headline,published_at').eq('id',temporaryId).single();
  check('CT19 Spanish public article visible',!before.error&&before.data?.headline==='CT19 legacy listo');
  const rev=await legacyOwner.from('story_revisions').insert({story_id:temporaryId,headline:'CT19 legacy actualizado',slug,language:'es',access_level:'public',author_id:users.legacy.id,created_by:users.legacy.id,body}).select('id').single();
  check('CT19 owner saves unpublished update',!rev.error&&!!rev.data?.id);
  const stillLive=await anonBefore.from('stories').select('headline').eq('id',temporaryId).single();
  check('CT19 unpublished copy leaves live article untouched',!stillLive.error&&stillLive.data?.headline==='CT19 legacy listo');
  const forbidden=await readerBefore.rpc('publish_story_revision',{p_story_id:temporaryId,p_user_id:users.legacy.id});
  check('CT19 reader cannot impersonate publisher',!!forbidden.error);
  const update=await legacyOwner.rpc('publish_story_revision',{p_story_id:temporaryId,p_user_id:users.legacy.id});
  check('CT19 owner publishes revision through real RPC',!update.error);
  const after=await anonBefore.from('stories').select('headline,published_at').eq('id',temporaryId).single();
  check('CT19 public update preserves original publication time',!after.error&&after.data?.headline==='CT19 legacy actualizado'&&after.data?.published_at===before.data?.published_at);
  const history=await legacyOwner.from('story_versions').select('headline').eq('story_id',temporaryId);
  check('CT19 previous version retained',!history.error&&history.data.some(v=>v.headline==='CT19 legacy listo'));
  const denied=await readerBefore.from('story_versions').select('id').eq('story_id',temporaryId);
  check('CT19 reader cannot read editorial history',!denied.error&&denied.data.length===0);
  // Real legacy Page Editor persistence, with exact synthetic baseline restoration.
  const homeBefore=sql('CT19 original homepage fixture',['-Atc',"select coalesce(jsonb_agg(to_jsonb(s)),'[]'::jsonb) from public.homepage_slots s"]);
  const draftBefore=sql('CT19 original homepage draft',['-Atc',"select coalesce(jsonb_agg(to_jsonb(d)),'[]'::jsonb) from public.homepage_layout_drafts d"]);
  const selection=[{slot:'lead',position:0,categoryId:null,storyId:temporaryId}];
  const savedLayout=await legacyOwner.from('homepage_layout_drafts').upsert({id:'current',selections:selection,updated_by:users.legacy.id}).select('selections').single();
  check('CT19 owner saves homepage draft',!savedLayout.error&&savedLayout.data?.selections?.[0]?.storyId===temporaryId);
  const draftDenied=await readerBefore.from('homepage_layout_drafts').select('id');
  check('CT19 reader denied homepage draft',!draftDenied.error&&draftDenied.data.length===0);
  const beforeSlots=await anonBefore.from('homepage_slots').select('story_id').eq('story_id',temporaryId);
  check('CT19 homepage draft does not affect public slots',!beforeSlots.error&&beforeSlots.data.length===0);
  const publishLayout=await legacyOwner.rpc('publish_homepage_layout',{p_selections:selection,p_user_id:users.legacy.id});
  check('CT19 owner publishes legacy homepage through RPC'+(publishLayout.error?' (SQLSTATE '+publishLayout.error.code+': '+redact(publishLayout.error.message).slice(0,180)+')':''),!publishLayout.error);
  const publicSlots=await anonBefore.from('homepage_slots').select('story_id').eq('story_id',temporaryId);
  check('CT19 anonymous sees newly published homepage selection',!publicSlots.error&&publicSlots.data.length===1);
  const forgedLayout=await legacyOwner.rpc('publish_homepage_layout',{p_selections:[],p_user_id:users.reader.id});
  check('CT19 homepage actor forgery denied',forgedLayout.error?.code==='42501');
  const ineligibleLayout=await legacyOwner.rpc('publish_homepage_layout',{p_selections:[{...selection[0],storyId:storyIds.assigned}],p_user_id:users.legacy.id});
  check('CT19 private homepage selection rejected',!!ineligibleLayout.error);
  const readerLayout=await readerBefore.rpc('publish_homepage_layout',{p_selections:[],p_user_id:users.reader.id});
  check('CT19 reader cannot publish homepage',!!readerLayout.error);
  const unchanged=await anonBefore.from('homepage_slots').select('story_id').eq('story_id',temporaryId);
  check('CT19 denied homepage command leaves public selection intact',!unchanged.error&&unchanged.data.length===1);
  const revertLayout=await legacyOwner.from('homepage_layout_drafts').upsert({id:'current',selections:[],updated_by:users.legacy.id}).select('selections').single();
  check('CT19 owner changes homepage draft without removing live selection',!revertLayout.error&&Array.isArray(revertLayout.data?.selections)&&revertLayout.data.selections.length===0&&(await anonBefore.from('homepage_slots').select('story_id').eq('story_id',temporaryId)).data?.length===1);
  sql('CT19 restore exact homepage fixture',['-f','-'],"begin; delete from public.homepage_slots where id is not null; delete from public.homepage_layout_drafts where id is not null; insert into public.homepage_slots select * from jsonb_populate_recordset(null::public.homepage_slots,"+quote(homeBefore)+"::jsonb); insert into public.homepage_layout_drafts select * from jsonb_populate_recordset(null::public.homepage_layout_drafts,"+quote(draftBefore)+"::jsonb); commit;");
  check('CT19 homepage fixture restored',sql('CT19 homepage equality',['-Atc',"select ((select coalesce(jsonb_agg(to_jsonb(s) order by s.id),'[]'::jsonb) from public.homepage_slots s)=(select coalesce(jsonb_agg(x order by x->>'id'),'[]'::jsonb) from jsonb_array_elements("+quote(homeBefore)+"::jsonb) x) and (select coalesce(jsonb_agg(to_jsonb(d) order by d.id),'[]'::jsonb) from public.homepage_layout_drafts d)=(select coalesce(jsonb_agg(x order by x->>'id'),'[]'::jsonb) from jsonb_array_elements("+quote(draftBefore)+"::jsonb) x))::text"])==='true');
  const archived=await legacyOwner.from('stories').update({status:'archived'}).eq('id',temporaryId).select('status').single();
  check('CT19 owner archives published article',!archived.error&&archived.data?.status==='archived');
  const noLongerPublic=await anonBefore.from('stories').select('id').eq('id',temporaryId);
  check('CT19 archived article no longer public',!noLongerPublic.error&&noLongerPublic.data.length===0);
  if(process.env.CT19_LEGACY_ONLY==='yes'){
   mark('CT19 owner-only browser acceptance on unmigrated local schema');
   const {runOwnerBrowser}=await import('./ct19-owner-browser.mjs');
   await runOwnerBrowser({apiOrigin,appOrigin,values,users,password,check,output,redact});
   report.success=true;
  }else{
  sql('CT19 restore original homepage RPC',['-f','-'],homepageFunctionBefore+';');
  sql('CT19 disposable cleanup',['-f','-'],"begin; delete from public.story_versions where story_id="+uuid(temporaryId)+"; delete from public.stories where id="+uuid(temporaryId)+";\n"+
   "do $ct19_cleanup$declare p record;begin for p in select schemaname,tablename,policyname from pg_policies where policyname like 'ct19_owner_%' or policyname='ct19_public_or_owner_story' loop execute format('drop policy %I on %I.%I',p.policyname,p.schemaname,p.tablename); end loop;end$ct19_cleanup$;\ncommit;");
  check('CT19 synthetic legacy cleanup preserves original fixture count',sql('CT19 baseline restored',['-Atc',"select ((select count(*) from public.stories)=5 and (select count(*) from public.story_revisions)=1 and not exists(select 1 from pg_policies where policyname like 'ct19_%'))::text"])==='true');
  }
 }
 if(process.env.CT19_LEGACY_ONLY!=='yes'){
 const manifest=readFileSync('docs/clear-talks/CT15_FORWARD_MIGRATION_MANIFEST.md','utf8');
 const forward=[...manifest.matchAll(/^\d+\. \x60(supabase\/migrations\/20(?:2611|2612)[^\x60]+\.sql)\x60(?: —.*)?$/gm)].map(m=>m[1]);
 const {assertForwardCatalog}=await import('./pcr-unified-local-schema.mjs');
 assertForwardCatalog(forward,readdirSync('supabase/migrations').filter(x=>/^20(?:2611|2612).*\.sql$/.test(x)).sort().map(x=>'supabase/migrations/'+x),unified);
 function grantSql(role){
  const grants=PROPOSED_STAFF_ROLE_GRANTS[role];
  assert.ok(grants?.length);
  return 'insert into public.staff_role_capabilities(role_preset_id,capability_key,scope) select id,g.cap::public.staff_capability_key,g.scope from public.staff_role_presets cross join (values '+grants.map(g=>'('+quote(g.capability)+','+quote(g.scope)+')').join(',')+') g(cap,scope) where role_key='+quote(role)+';';
 }
 for(const path of forward){
  // Owner template becomes immutable at CT03c. Only the LOCAL fixture
  // preloads the proposed owner template before this migration; no trigger disable.
  if(basename(path)==='20261124034804_ct03c_role_grant_editor.sql'){
   mark('local test owner template before immutable preset guard');
   check('no automatic staff enrollment or grants before fixture',sql('empty grants',['-Atc',"select ((select count(*) from public.staff_memberships)=0 and (select count(*) from public.staff_role_capabilities)=0)::text"])==='true');
   sql('local owner template',['-f','-'],grantSql('owner'));
  }
  apply(path);
 }
 assert.equal(readFileSync(forward.at(-2),'utf8'),readFileSync('supabase/staged/ct18_poll_review_tools.sql','utf8'),'CT18 adopted migration drift');
 if(modern){
  const {runModernOwnerAcceptance}=await import('./pcr-modern-owner-acceptance.mjs');
  await runModernOwnerAcceptance({sql,apply,quote,uuid,users,password,client,service,check,mark,apiOrigin,appOrigin,values,output,redact});
  report.success=true;
 }else{
 apply('supabase/staged/ct18_notification_receipts.sql');
 apply('supabase/staged/ct18_dashboard_metrics.sql');
 apply('supabase/staged/ct21_dashboard_history.sql');
 apply('supabase/staged/ct18_quick_links.sql');
 apply('supabase/staged/ct18_direct_messages.sql');
 apply('supabase/staged/ct18_article_audio.sql');
 mark('explicit disposable staff fixtures');
 const staff=roles.filter(x=>x!=='reader'&&x!=='legacy');
 const inserts=staff.map(role=>{
  const id=uuid(users[role].id);
  return "insert into public.staff_memberships(auth_user_id,status,member_type,activated_at) values("+id+",'active',"+quote(role==='freelancer'?'freelancer':'employee')+",now());\n"+
  "insert into public.staff_member_roles(membership_id,role_preset_id) select m.id,p.id from public.staff_memberships m cross join public.staff_role_presets p where m.auth_user_id="+id+" and p.role_key="+quote(role)+";";
 });
 sql('staff fixtures',['-f','-'],"begin;\nset local app.staff_reason='Disposable CT15 synthetic role fixture';\n"+staff.filter(r=>r!=='owner').map(grantSql).join('\n')+'\n'+inserts.join('\n')+'\n'+
 "insert into public.staff_story_assignments(story_id,membership_id,assignment_type) select "+uuid(storyIds.assigned)+",id,'author' from public.staff_memberships where auth_user_id="+uuid(users.freelancer.id)+";\ncommit;\nnotify pgrst,'reload schema';");
 mark('seed synthetic historical published comment for report workflow');
 const reportTargetId=randomUUID();
 sql('local published comment fixture',['-f','-'],"insert into public.comments(id,story_id,user_id,body,status) values("+uuid(reportTargetId)+","+uuid(storyIds.public)+","+uuid(users.legacy.id)+",'CT15 synthetic report target','published');");
 let submittedCommentId,submittedReportId,approvedDraft,approvedRevision,mediaDraftId,rejectedMediaDraftId,redemptionCode,privacyRequestId;
 mark('real JWT and REST boundaries');
 const anonymous=client();
 const anonStories=await anonymous.from('stories').select('slug').like('slug','ct15-%').order('slug');
 check('anon sees only public story',!anonStories.error&&JSON.stringify(anonStories.data.map(x=>x.slug))==='["ct15-public"]');
 for(const role of roles){
  const c=client(),login=await c.auth.signInWithPassword({email:users[role].email,password});
  check(role+' genuine Auth password login',!login.error&&login.data.user?.id===users[role].id);
  const current=await c.auth.getUser();
  check(role+' verified JWT user',!current.error&&current.data.user?.id===users[role].id);
  users[role].client=c;
 }
 const reader=users.reader.client,legacyUser=users.legacy.client,free=users.freelancer.client,owner=users.owner.client;
 for(const [role,c] of [['reader',reader],['legacy',legacyUser]]){
  const read=await c.from('stories').select('slug').like('slug','ct15-%').order('slug');
  check(role+' cannot see drafts or paid story',!read.error&&JSON.stringify(read.data.map(x=>x.slug))==='["ct15-public","ct15-registered"]');
 }
 const scoped=await free.from('stories').select('slug').in('slug',['ct15-assigned','ct15-other']);
 check('freelancer only sees assigned draft',!scoped.error&&JSON.stringify(scoped.data.map(x=>x.slug))==='["ct15-assigned"]');
 const all=await owner.from('stories').select('slug').in('slug',['ct15-assigned','ct15-other']);
 check('owner sees both drafts',!all.error&&all.data.length===2);
 const teamSummary=await owner.rpc('staff_read_owner_dashboard',{p_mode:'team'});
 const personalSummary=await owner.rpc('staff_read_owner_dashboard',{p_mode:'personal'});
 check('owner dashboard complete team story and assignment aggregate',!teamSummary.error&&teamSummary.data.summary.total===5&&teamSummary.data.summary.published===3&&teamSummary.data.summary.drafts===2&&teamSummary.data.summary.assignments===1);
 check('owner personal aggregate excludes other staff stories and assignments',!personalSummary.error&&personalSummary.data.summary.total===0&&personalSummary.data.summary.assignments===0);
 for(const role of ['editor','staff_writer','freelancer','moderator','reader','legacy']){
  const forbidden=await users[role].client.rpc('staff_read_owner_dashboard',{p_mode:'team'});check(role+' cannot read owner dashboard',!!forbidden.error);
 }
 const budget=await owner.rpc('staff_read_translation_budget');
 check('Owner reads disabled translation budget through real REST',!budget.error&&budget.data.enabled===false&&budget.data.reservedCharacters===0&&budget.data.monthlyLimit===1900000);
 const [teamMetrics,personalMetrics,acquisition,emptyDaily]=await Promise.all([
  owner.rpc('staff_read_dashboard_metrics',{p_mode:'team'}),
  owner.rpc('staff_read_dashboard_metrics',{p_mode:'personal'}),
  owner.rpc('staff_read_dashboard_acquisition'),
  owner.rpc('staff_read_translation_daily_usage')
 ]);
 check('CT21 owner real REST dashboard counts',!teamMetrics.error&&Number.isSafeInteger(teamMetrics.data?.weeklyStories)&&Number.isSafeInteger(teamMetrics.data?.pendingArticles)&&Number.isSafeInteger(teamMetrics.data?.users)&&teamMetrics.data?.library!==null);
 check('CT21 personal dashboard excludes organization metrics',!personalMetrics.error&&personalMetrics.data.users===null&&personalMetrics.data.subscribers===null&&personalMetrics.data.pendingComments===null&&personalMetrics.data.library===null);
 check('CT21 owner monthly acquisition matches actual dashboard totals',!acquisition.error&&acquisition.data.usersTotal===teamMetrics.data.users&&acquisition.data.subscribersTotal===teamMetrics.data.subscribers&&acquisition.data.usersNew>0&&acquisition.data.usersNew<=acquisition.data.usersTotal&&acquisition.data.subscribersNew<=acquisition.data.subscribersTotal);
 check('CT21 empty reservation ledger has fourteen genuine zero days',!emptyDaily.error&&emptyDaily.data.length===14&&emptyDaily.data.every((p,i,a)=>p.value===0&&(!i||Date.parse(p.day)-Date.parse(a[i-1].day)===86400000)));
 const dailyFixtureIds=[randomUUID(),randomUUID()];
 // Synthetic isolated database only. These are accounting rows, not provider sends.
 sql('CT21 disposable daily accounting fixture',['-f','-'],"insert into newsroom_private.translation_budget_reservations(request_id,actor,resource_kind,resource_id,source_fingerprint,characters,reserved_at) values ("+uuid(dailyFixtureIds[0])+","+uuid(users.owner.id)+",'story',"+uuid(storyIds.public)+",repeat('0',64),123,statement_timestamp()-interval '1 day'),("+uuid(dailyFixtureIds[1])+","+uuid(users.owner.id)+",'story',"+uuid(storyIds.public)+",repeat('0',64),456,statement_timestamp());");
 const daily=await owner.rpc('staff_read_translation_daily_usage');
 check('CT21 actual reservations grouped by UTC day',!daily.error&&daily.data.length===14&&daily.data.at(-2).value===123&&daily.data.at(-1).value===456&&daily.data.slice(0,-2).every(p=>p.value===0));
 sql('CT21 remove only synthetic daily accounting fixture',['-f','-'],"delete from newsroom_private.translation_budget_reservations where request_id in ("+dailyFixtureIds.map(uuid).join(',')+");");
 for(const [role,c] of [['anonymous',anonymous],...roles.filter(role=>role!=='owner').map(role=>[role,users[role].client])]){
  const [growth,history]=await Promise.all([c.rpc('staff_read_dashboard_acquisition'),c.rpc('staff_read_translation_daily_usage')]);
  check('CT21 '+role+' cannot access owner historical aggregates',!!growth.error&&!!history.error);
 }
 const caps=await owner.rpc('staff_read_translation_budget_caps');
 check('Owner reads actual cap settings',!caps.error&&caps.data.revision===0&&caps.data.monthlyLimit===1900000);
 const capCommand={p_expected:0,p_monthly:1800000,p_daily:100000,p_request:20000,p_reason:'Synthetic lower application character cap'};
 const capSaved=await owner.rpc('staff_save_translation_budget_caps',capCommand);
 check('Owner updates cap without activating budget',!capSaved.error&&capSaved.data.revision===1&&capSaved.data.requestLimit===20000&&!(await owner.rpc('staff_read_translation_budget')).data.enabled);
 check('stale cap update rejected',(await owner.rpc('staff_save_translation_budget_caps',capCommand)).error?.code==='40001');
 check('reader cannot read or change caps',!!(await reader.rpc('staff_read_translation_budget_caps')).error&&!!(await reader.rpc('staff_save_translation_budget_caps',{...capCommand,p_expected:1})).error);
 check('anonymous cannot read caps',!!(await anonymous.rpc('staff_read_translation_budget_caps')).error);
 const glossary=await owner.rpc('staff_read_translation_terminology');
 check('Owner reads initial glossary through real REST',!glossary.error&&glossary.data.revision===0&&glossary.data.entries.length===0);
 const entries=[{term:'parking lot',preferred:'parqueadero',kind:'preferred',note:'Colombian editorial usage'},{term:'CT15',preferred:'CT15',kind:'protected',note:'Synthetic editorial name'}];
 const glossarySave=await owner.rpc('staff_save_translation_terminology',{p_expected:0,p_entries:entries,p_reason:'Synthetic Colombian terminology'});
 check('Owner saves versioned glossary through real REST',!glossarySave.error&&glossarySave.data.revision===1&&glossarySave.data.entries[0].preferred==='parqueadero');
 const glossaryStale=await owner.rpc('staff_save_translation_terminology',{p_expected:0,p_entries:[],p_reason:'Synthetic stale glossary update'});
 check('stale glossary mutation denied through real REST',glossaryStale.error?.code==='40001');
 for(const role of ['editor','staff_writer','freelancer','moderator','reader','legacy']){
  const c=users[role].client;
  const [bu,gl,save]=await Promise.all([c.rpc('staff_read_translation_budget'),c.rpc('staff_read_translation_terminology'),c.rpc('staff_save_translation_terminology',{p_expected:1,p_entries:[],p_reason:'Unauthorized glossary mutation'})]);
  check(role+' denied owner translation settings through real REST',!!bu.error&&!!gl.error&&!!save.error);
 }
 const [anonBudget,anonGlossary]=await Promise.all([anonymous.rpc('staff_read_translation_budget'),anonymous.rpc('staff_read_translation_terminology')]);
 check('anonymous denied translation budget and glossary',!!anonBudget.error&&!!anonGlossary.error);
 const guidanceSource=await owner.rpc('staff_read_story_translation',{p_story:storyIds.public});
 check('owner source exists for scoped terminology guidance',!guidanceSource.error&&!!guidanceSource.data?.sourceFingerprint);
 const guideArgs={p_kind:'story',p_id:storyIds.public,p_expected:guidanceSource.data.sourceFingerprint};
 const guidance=await owner.rpc('staff_read_translation_terminology_guidance',guideArgs);
 check('only applicable saved-source terminology returned',!guidance.error&&guidance.data.revision===1&&guidance.data.entries.length===1&&guidance.data.entries[0].term==='CT15');
 const readerGuide=await reader.rpc('staff_read_translation_terminology_guidance',guideArgs);
 check('reader denied scoped terminology guidance',!!readerGuide.error);
 const staleGuide=await owner.rpc('staff_read_translation_terminology_guidance',{...guideArgs,p_expected:'0'.repeat(64)});
 check('stale terminology guidance denied',staleGuide.error?.code==='40001');
 const anonGuide=await anonymous.rpc('staff_read_translation_terminology_guidance',guideArgs);
 check('anonymous denied scoped terminology guidance',!!anonGuide.error);
 const malformedDashboard=await owner.rpc('staff_read_owner_dashboard',{p_mode:'other'});check('invalid dashboard mode denied',!!malformedDashboard.error);

 mark('standalone work real Auth and PostgREST');
 const candidates=await owner.rpc('staff_lookup_work_assignment_options',{p_kind:'member',p_query:'',p_page:0});
 check('owner can load eligible work members',!candidates.error&&candidates.data.items.length===5);
 const freeMembership=await free.from('staff_memberships').select('id').eq('auth_user_id',users.freelancer.id).single();
 check('freelancer verified membership',!freeMembership.error);
 const workDue=new Date(Date.now()+86400000).toISOString();
 const workCommand={action:'create',assignmentId:null,expectedRevision:0,requestId:randomUUID(),reason:'CT16 synthetic assignment rehearsal',details:{title:'CT16 synthetic research',activity:'research',coverage:'community',storyId:storyIds.other,assigneeIds:[freeMembership.data.id],priority:'high',dueAt:workDue,notes:'Synthetic work only'}};
 const workCreate=await owner.rpc('staff_change_work_assignment',{p_command:workCommand});
 check('owner creates independent work through actual RPC',!workCreate.error&&workCreate.data.revision===1);
 const workId=workCreate.data.id;
 const replay=await owner.rpc('staff_change_work_assignment',{p_command:workCommand});
 check('actual work mutation replay is idempotent',!replay.error&&JSON.stringify(replay.data)===JSON.stringify(workCreate.data));
 const workMine=await free.rpc('staff_read_work_assignments',{p_mode:'personal',p_page:0,p_id:workId});
 check('freelancer sees work but linked private story redacted',!workMine.error&&workMine.data.items[0].id===workId&&workMine.data.items[0].storyId===null&&workMine.data.items[0].storyHeadline===null);
 const workTeam=await free.rpc('staff_read_work_assignments',{p_mode:'team',p_page:0,p_id:null});
 check('freelancer denied team work',!!workTeam.error);
 const workOverview=await owner.rpc('staff_read_work_assignment_overview',{p_mode:'team',p_start:null,p_end:null,p_attention:true,p_page:0});
 check('exact real team work overview',!workOverview.error&&workOverview.data.counts.active===1&&workOverview.data.counts.dueSoon===1&&workOverview.data.items[0].id===workId);
 const workPersonal=await owner.rpc('staff_read_work_assignment_overview',{p_mode:'personal',p_start:null,p_end:null,p_attention:false,p_page:0});
 check('owner personal overview excludes other assignee',!workPersonal.error&&workPersonal.data.counts.total===0);
 const privateOptions=await free.rpc('staff_lookup_work_assignment_options',{p_kind:'article',p_query:'',p_page:0});
 check('freelancer denied article picker',!!privateOptions.error);
 const readerWork=await reader.rpc('staff_read_work_assignments',{p_mode:'personal',p_page:0,p_id:null});
 check('reader denied work RPC',!!readerWork.error);
 const anonWork=await anonymous.rpc('staff_read_work_assignments',{p_mode:'personal',p_page:0,p_id:null});
 check('anonymous denied work RPC',!!anonWork.error);
 const progress=await free.rpc('staff_change_work_assignment',{p_command:{action:'status',assignmentId:workId,expectedRevision:1,requestId:randomUUID(),reason:'CT16 synthetic progress update',status:'in_progress'}});
 check('freelancer progresses own standalone work',!progress.error&&progress.data.revision===2&&progress.data.status==='in_progress');
 const deny=await reader.rpc('staff_reserve_private_upload',{p_extension:'png'});
 check('reader reservation denied',!!deny.error);
 mark('real Storage API quota and object access');
 const bytes=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aW1cAAAAASUVORK5CYII=','base64');
 const reserve=await free.rpc('staff_reserve_private_upload',{p_extension:'png'});
 check('freelancer reserved private object',!reserve.error&&typeof reserve.data==='string'&&reserve.data.startsWith('drafts/'+users.freelancer.id+'/'));
 const path=reserve.data;
 const unreserved=await free.storage.from('media-drafts').upload('drafts/'+users.freelancer.id+'/unreserved.png',bytes,{contentType:'image/png',upsert:false});
 check('real Storage rejects unreserved upload',!!unreserved.error);
 const signed=await free.storage.from('media-drafts').createSignedUploadUrl(path);
 check('real Storage rejects signed upload path',!!signed.error);
 const upload=await free.storage.from('media-drafts').upload(path,bytes,{contentType:'image/png',upsert:false});
 check('real Storage accepts reserved standard upload',!upload.error);
 const own=await free.storage.from('media-drafts').download(path);
 check('freelancer reads own private bytes',!own.error&&Buffer.compare(Buffer.from(await own.data.arrayBuffer()),bytes)===0);
 const other=await reader.storage.from('media-drafts').download(path);
 check('reader denied private bytes',!!other.error);
 const publicUpload=await free.storage.from('media').upload('uploads/ct15-bypass.png',bytes,{contentType:'image/png',upsert:false});
 check('freelancer cannot evade quota via public bucket',!!publicUpload.error);
 // No provider sends, cron, payments or destructive jobs. Public poll APP flag is local-only; DB voting stays off until the final disposable poll scenario.
 const flags={
  DEV_AUTH_BYPASS:'false',CT_NEWSROOM_DASHBOARD_METRICS_ENABLED:'true',CT_TRANSLATION_USAGE_ENABLED:'true',CT_STAFF_ACCESS_V2_ENABLED:'true',CT_STORY_TYPES_ENABLED:'true',CT_WORK_ASSIGNMENTS_ENABLED:'true',CT_WORK_OVERVIEW_ENABLED:'true',CT_WORK_SEARCH_ENABLED:'true',CT_READER_ACCOUNT_ENABLED:'true',
  CT_STAFF_ONBOARDING_ENABLED:'true',CT_MEDIA_PRIVATE_DRAFTS_ENABLED:'true',
  CT_COMMENT_MODERATION_ENABLED:'true',CT_COMMENT_REPORTS_ENABLED:'true',
  CT_ASSIGNED_DRAFT_EDITOR_ENABLED:'true',CT_ASSIGNED_REVISION_EDITOR_ENABLED:'true',
  CT_WRITER_DRAFT_CREATION_ENABLED:'true',CT_STORY_REVIEW_ENABLED:'true',
  CT_STAFF_ADMIN_MUTATIONS_ENABLED:'true',CT_READER_COMMUNICATIONS_ENABLED:'true',
  CT_EDITORIAL_CALENDAR_ENABLED:'true',CT_POLLS_ENABLED:'true',CT_PUBLIC_POLLS_ENABLED:'true',CT_REVIEW_INBOX_ENABLED:'true',CT_STORY_ASSIGNMENTS_ENABLED:'true',
  CT_EDITORIAL_PRIVILEGES_ENABLED:'true',CT_HOMEPAGE_HISTORY_ENABLED:'true',CT_HOMEPAGE_VISIBILITY_ENABLED:'true',CT_POLL_PLACEMENTS_ENABLED:'true',CT_STORY_TRANSLATIONS_ENABLED:'true',CT_TRANSLATION_ALIGNMENT_ENABLED:'true',CT_TRANSLATION_PREVIEW_ENABLED:'true',CT_TRANSLATION_PROPOSAL_REVIEW_ENABLED:'true',CT_TRANSLATION_REVISION_PROPOSAL_REVIEW_ENABLED:'true',CT_POLL_TRANSLATIONS_ENABLED:'true',CT_TRANSLATION_POLL_PROPOSAL_REVIEW_ENABLED:'true',CT_READER_LANGUAGE_SYNC_ENABLED:'true',CT_READER_REPORTING_ENABLED:'true',
  CT_REVIEWED_PUBLICATION_ENABLED:'true',CT_REVIEWED_SCHEDULING_ENABLED:'true',CT_STAFF_INVITATIONS_ENABLED:'true',CT_STAFF_PRESET_MUTATIONS_ENABLED:'true',CT_STAFF_OVERRIDE_MUTATIONS_ENABLED:'true',CT_STAFF_BYLINE_REVIEW_ENABLED:'true'
 };
 const appEnv={...process.env,...flags,NEXT_PUBLIC_SUPABASE_URL:apiOrigin,NEXT_PUBLIC_SUPABASE_ANON_KEY:values.ANON_KEY,SUPABASE_SERVICE_ROLE_KEY:values.SERVICE_ROLE_KEY};
 // Remove every other feature gate and provider credential inherited from the environment.
 for(const key of Object.keys(appEnv))if((key.startsWith('CT_')&&!Object.hasOwn(flags,key))||/RESEND|CRON_SECRET|STRIPE|SMTP|VERCEL_TOKEN/.test(key))delete appEnv[key];
 mark('build with real local stack');
 const build=spawnSync(process.execPath,['node_modules/next/dist/bin/next','build','--webpack'],{env:appEnv,encoding:'utf8',timeout:300000,maxBuffer:16*1024*1024});
 writeFileSync(resolve(output,'build.log'),redact((build.stdout??'')+(build.stderr??'')));
 assert.equal(build.status,0,'local application build');
 app=spawn(process.execPath,['node_modules/next/dist/bin/next','start','--hostname','localhost','--port','3016'],{env:appEnv,stdio:['ignore','pipe','pipe']});
 const log=chunk=>{const msg=redact(chunk);if(msg.trim())console.log(msg.slice(0,1000));};app.stdout.on('data',log);app.stderr.on('data',log);
 let ready=false;
 for(let i=0;i<80;i++){try{if((await fetch(appOrigin+'/en',{signal:AbortSignal.timeout(1500)})).ok){ready=true;break;}}catch{}await new Promise(r=>setTimeout(r,500));}
 check('local built application ready',ready);
 const {chromium}=await import(pathToFileURL(resolve(process.env.CT15_PLAYWRIGHT_MODULE)).href);
 browser=await chromium.launch({headless:true});
 // Reviewer runs after contributor submission. No shared browser cookies.
 for(const role of ['owner','staff_writer','freelancer','editor','reader','moderator','legacy']){
  mark('authenticated browser '+role);
  const context=await browser.newContext({viewport:{width:1440,height:900},serviceWorkers:'block'});
  let page;
  try{
   await context.route('**/*',route=>{
    const req=route.request(),url=new URL(req.url()),method=req.method();
    if(url.origin===appOrigin&&(['GET','HEAD'].includes(method)||(method==='POST'&&['/api/newsroom/onboarding','/api/account/profile','/api/newsroom/contributor/stories'].includes(url.pathname))||(method==='PUT'&&/^\/api\/newsroom\/contributor\/stories\/[0-9a-f-]{36}$/.test(url.pathname))||(role==='reader'&&method==='DELETE'&&url.pathname==='/api/bookmarks/stories/'+storyIds.public)))return route.continue();
    if(url.origin===apiOrigin&&(method==='OPTIONS'||(['GET','HEAD'].includes(method)&&url.pathname.startsWith('/auth/v1/'))||method==='POST'&&['/auth/v1/token','/auth/v1/logout'].includes(url.pathname)))return route.continue();
    return route.abort();
   });
   page=await context.newPage();page.setDefaultTimeout(15000);
   const runtime=[];page.on('pageerror',e=>runtime.push(redact(e.message).slice(0,200)));
   // Record only safe method/path/status and actual browser Origin, never body/cookies.
   page.on('response',async r=>{if(!['POST','PUT'].includes(r.request().method())||!r.url().startsWith(appOrigin+'/api/'))return;const origin=await r.request().headerValue('origin').catch(()=>null);console.log('BROWSER '+r.request().method()+' '+new URL(r.url()).pathname+' HTTP '+r.status()+' Origin '+redact(origin??'(missing)'));});
   await page.goto(appOrigin+'/en/auth/sign-in?next=%2Faccount',{waitUntil:'domcontentloaded',timeout:20000});
   await page.locator('#email').fill(users[role].email);await page.locator('#password').fill(password);
   await page.locator('form button[type="submit"]').click();
   await page.waitForURL(url=>url.origin===appOrigin&&url.pathname==='/account',{timeout:20000});
   await page.locator('#account-main').waitFor({state:'visible'});
   check(role+' actual login and account shell',true);
   const account=await context.request.get(appOrigin+'/api/account/profile');
   check(role+' cookie-authenticated profile API (HTTP '+account.status()+')',account.status()===200&&(await account.json()).email===users[role].email);
   check(role+' account newsroom navigation matches current role',(await page.locator('a[href="/newsroom"]').count()>0)===!['reader','legacy'].includes(role));
   await page.goto(appOrigin+'/en',{waitUntil:'domcontentloaded',timeout:20000});
   check(role+' public header scoped newsroom navigation',(await page.locator('header a[href="/newsroom"]').count()>0)===!['reader','legacy'].includes(role));
   if(role==='reader'){
    const initial=await (await context.request.get(appOrigin+'/api/account/profile')).json();
    const payload={action:'profile',expectedUpdatedAt:initial.updatedAt,displayName:'CT15 Updated Reader',locale:'es',avatar:'ocean'};
    const cross=await context.request.post(appOrigin+'/api/account/profile',{headers:{Origin:'http://untrusted.example.test'},data:payload});
    check('reader cross-origin mutation denied (HTTP '+cross.status()+')',cross.status()===403);
    await page.goto(appOrigin+'/account/profile',{waitUntil:'load',timeout:20000});
    const form=page.locator('#account-main form').filter({has:page.getByLabel('Display name',{exact:true})});
    await form.locator('button[type=submit]').waitFor({state:'visible'});
    await page.locator('#account-main form[aria-busy="false"]').waitFor({state:'visible',timeout:10000});
    await form.getByLabel('Display name',{exact:true}).fill(payload.displayName);
    await form.getByLabel('Account language',{exact:true}).selectOption('es');
    await form.getByLabel('Choose avatar',{exact:true}).selectOption('ocean');
    const [change]=await Promise.all([
      page.waitForResponse(r=>r.url()===appOrigin+'/api/account/profile'&&r.request().method()==='POST'),
      form.getByRole('button',{name:'Save profile',exact:true}).click()
    ]);
    const sent=change.request().postDataJSON();
    const savedProfile=await change.json();
    const fields={nameSent:sent.displayName===payload.displayName,localeSent:sent.locale===payload.locale,avatarSent:sent.avatar===payload.avatar,revisionSent:sent.expectedUpdatedAt===payload.expectedUpdatedAt,nameSaved:savedProfile.displayName===payload.displayName,localeSaved:savedProfile.locale==='es',avatarSaved:savedProfile.image==='/avatars/reader-ocean.svg'};
    console.log('READER PROFILE FIELD MATCHES '+JSON.stringify(fields));
    check('reader actual profile form save (HTTP '+change.status()+')',change.status()===200&&Object.values(fields).every(Boolean));
    await page.getByRole('heading',{name:'Mi perfil',exact:true}).waitFor({state:'visible',timeout:15000});
    const stale=await page.evaluate(async timestamp=>{
      const r=await fetch('/api/account/profile',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'profile',expectedUpdatedAt:timestamp,displayName:'Stale overwrite',locale:'en',avatar:'initials'})});
      return r.status;
    },initial.updatedAt);
    check('reader stale profile rejected (HTTP '+stale+')',stale===409);
    const retained=await context.request.get(appOrigin+'/api/account/profile');
    const persisted=await retained.json();
    check('reader saved identity retained',retained.status()===200&&persisted.displayName===payload.displayName&&persisted.locale==='es'&&persisted.image==='/avatars/reader-ocean.svg');
    const language=await context.request.get(appOrigin+'/api/account/language');
    check('saved account language synchronization returns locale only',language.status()===200&&JSON.stringify(await language.json())===JSON.stringify({locale:'es'}));
    const localeRedirect=await context.request.get(appOrigin+'/latest',{maxRedirects:0});
    check('saved account language reaches unprefixed public route',localeRedirect.status()===307&&new URL(localeRedirect.headers().location,appOrigin).pathname==='/es/latest');

    await page.reload({waitUntil:'load'});
    await page.locator('#account-main form[aria-busy="false"]').waitFor({state:'visible',timeout:10000});
    check('reader reloaded form reflects all saved preferences',await page.getByLabel('Nombre visible',{exact:true}).inputValue()===payload.displayName&&await page.getByLabel('Idioma de la cuenta',{exact:true}).inputValue()==='es'&&await page.locator('#account-main form img[src="/avatars/reader-ocean.svg"]').count()===1);
    const post=(path,data)=>context.request.post(appOrigin+path,{headers:{Origin:appOrigin},data});
    const request=await post('/api/account/profile',{action:'request',kind:'export',confirmation:'EXPORT'});
    check('reader privacy export request recorded (HTTP '+request.status()+')',request.status()===200);
    const receipt=(await request.json()).requests.find(r=>r.kind==='export'&&r.status==='pending');
    assert.ok(receipt);
    const repeated=await post('/api/account/profile',{action:'request',kind:'export',confirmation:'EXPORT'});
    check('reader privacy request idempotent',repeated.status()===200&&(await repeated.json()).requests.filter(r=>r.kind==='export'&&r.status==='pending').length===1);
    const cancel=await post('/api/account/profile',{action:'cancel',id:receipt.id,confirmation:'CANCEL'});
    check('reader privacy request cancelled',cancel.status()===200&&(await cancel.json()).requests.some(r=>r.id===receipt.id&&r.status==='cancelled'));
    const exported=await context.request.get(appOrigin+'/api/account/export');
    check('reader export own bounded snapshot (HTTP '+exported.status()+')',exported.status()===200);
    const snapshot=await exported.json();
    check('reader export excludes other identities',snapshot.scope==='reader_snapshot_v1'&&snapshot.account.email===users.reader.email&&!JSON.stringify(snapshot).includes(users.owner.email));
    const privacy=await context.request.get(appOrigin+'/api/newsroom/privacy');
    check('reader cannot access staff privacy queue',privacy.status()===403);
    const notices=await context.request.get(appOrigin+'/api/account/notifications');
    check('reader notifications available (HTTP '+notices.status()+')',notices.status()===200);
    const prefs=(await notices.json()).preferences;
    const changes={action:'preferences',expectedRevision:prefs.revision,stories:true,replies:true,privacy:true,page:0};
    const updated=await post('/api/account/notifications',changes);
    check('reader notification preferences persisted',updated.status()===200&&(await updated.json()).preferences.stories===changes.stories);
    const outdated=await post('/api/account/notifications',changes);
    check('reader stale preference write rejected',outdated.status()===409);
    const deletion=await post('/api/account/profile',{action:'request',kind:'delete',confirmation:'DELETE'});
    check('reader submits deletion request without deleting account',deletion.status()===200);
    privacyRequestId=(await deletion.json()).requests.find(r=>r.kind==='delete'&&r.status==='pending')?.id;
    check('deletion request receipt is pending',typeof privacyRequestId==='string');
    const stillSignedIn=await context.request.get(appOrigin+'/api/account/profile');
    check('request does not revoke reader session',stillSignedIn.status()===200);
    const premature=await post('/api/polls/'+randomUUID()+'/vote',{choice:0});
    check('database poll activation remains off',premature.status()===403);
    check('reader denied staff invitation directory',(await context.request.get(appOrigin+'/api/newsroom/team/invitations')).status()===403);
    check('unrelated verified reader cannot redeem invitation',(await context.request.post(appOrigin+'/api/newsroom/team/invitations',{headers:{Origin:appOrigin},data:{action:'redeem',token:redemptionCode}})).status()===403);
    check('reader denied private byline queue',(await context.request.get(appOrigin+'/api/newsroom/team/bylines')).status()===403);
    check('reader denied homepage versioned editor',(await context.request.get(appOrigin+'/api/front-page/history')).status()===403);
    check('reader denied private media list',(await context.request.get(appOrigin+'/api/media/drafts')).status()===403);
    check('reader denied private media preview',(await context.request.get(appOrigin+'/api/media/drafts/'+mediaDraftId+'/preview')).status()===403);
    const bookmarkPath='/api/bookmarks/stories/'+storyIds.public,bookmark=appOrigin+bookmarkPath;
    const beforeBookmark=await context.request.get(bookmark);
    check('reader bookmark initially absent',beforeBookmark.status()===200&&(await beforeBookmark.json()).bookmarked===false);
    const hostileBookmark=await context.request.post(bookmark,{headers:{Origin:'https://untrusted.example.test'},data:{}});
    check('cross-origin bookmark write rejected',hostileBookmark.status()===403);
    const savedBookmark=await post(bookmarkPath,{});
    check('reader saves public story (HTTP '+savedBookmark.status()+')',savedBookmark.status()===201&&(await savedBookmark.json()).bookmarked===true);
    check('repeat bookmark succeeds',(await post(bookmarkPath,{})).status()===201);
    check('reader cannot bookmark inaccessible premium story',(await post('/api/bookmarks/stories/'+storyIds.premium,{})).status()===404);
    check('reader cannot bookmark private draft',(await post('/api/bookmarks/stories/'+storyIds.assigned,{})).status()===404);
    const savedRows=await reader.from('bookmarks').select('story_id').eq('story_id',storyIds.public);
    const unrelatedRows=await legacyUser.from('bookmarks').select('story_id').eq('story_id',storyIds.public);
    check('bookmark replay creates exactly one own row, invisible to other reader',!savedRows.error&&savedRows.data.length===1&&!unrelatedRows.error&&unrelatedRows.data.length===0);
    await page.goto(appOrigin+'/account/saved',{waitUntil:'load',timeout:20000});
    const savedArticle=page.locator('#account-main article').filter({has:page.getByRole('heading',{name:'CT15 public story',exact:true})});
    await savedArticle.waitFor({state:'visible'});
    check('saved story appears in real account page',await savedArticle.count()===1);
    await page.screenshot({path:resolve(output,'reader-saved-story.png'),fullPage:true,timeout:10000,animations:'disabled'});
    const hostileDelete=await context.request.delete(bookmark,{headers:{Origin:'https://untrusted.example.test'}});
    check('cross-origin bookmark removal rejected',hostileDelete.status()===403);
    const [removed]=await Promise.all([page.waitForResponse(r=>r.url()===bookmark&&r.request().method()==='DELETE'),savedArticle.locator('button[aria-pressed="true"]').click()]);
    check('saved page actual remove button succeeds',removed.status()===200&&(await removed.json()).bookmarked===false);
    await savedArticle.waitFor({state:'detached'});
    const afterBookmark=await context.request.get(bookmark);
    check('bookmark removed after actual UI action',afterBookmark.status()===200&&(await afterBookmark.json()).bookmarked===false);
    const commentPath='/api/stories/'+storyIds.public+'/comments';
    check('reader cannot comment on private draft',(await post('/api/stories/'+storyIds.assigned+'/comments',{body:'CT15 denied draft comment'})).status()===404);
    const hostileComment=await context.request.post(appOrigin+commentPath,{headers:{Origin:'https://untrusted.example.test'},data:{body:'CT15 denied hostile comment'}});
    check('cross-origin comment creation rejected',hostileComment.status()===403);
    const wrongType=await context.request.post(appOrigin+commentPath,{headers:{Origin:appOrigin,'Content-Type':'text/plain'},data:'{"body":"CT15 denied content type"}'});
    check('comment creation rejects non-JSON content type',wrongType.status()===415);
    check('comment creation rejects non-object JSON',(await context.request.post(appOrigin+commentPath,{headers:{Origin:appOrigin,'Content-Type':'application/json'},data:'null'})).status()===400);
    check('comment creation rejects forged ownership field',(await post(commentPath,{body:'CT15 forged comment',userId:users.legacy.id})).status()===422);
    const newComment=await post(commentPath,{body:'CT15 pending reader comment'});
    check('reader submits pending comment (HTTP '+newComment.status()+')',newComment.status()===201);
    const pendingComment=(await newComment.json()).comment;
    check('comment owner and pending state derived by server',pendingComment.userId===users.reader.id&&pendingComment.status==='pending');
    submittedCommentId=pendingComment.id;
    const ownComment=appOrigin+'/api/account/comments/'+submittedCommentId;
    const hostileEdit=await context.request.patch(ownComment,{headers:{Origin:'https://untrusted.example.test'},data:{body:'CT15 hostile edit'}});
    check('cross-origin comment edit rejected',hostileEdit.status()===403);
    check('cross-origin comment removal rejected',(await context.request.delete(ownComment,{headers:{Origin:'https://untrusted.example.test'}})).status()===403);
    const edited=await context.request.patch(ownComment,{headers:{Origin:appOrigin},data:{body:'CT15 updated pending reader comment'}});
    check('same-origin reader edit remains pending',edited.status()===200&&(await edited.json()).comment.body==='CT15 updated pending reader comment');
    const disposable=await post(commentPath,{body:'CT15 disposable comment for removal'});
    check('reader creates separate removable comment',disposable.status()===201);
    const disposableId=(await disposable.json()).comment.id;
    const removedComment=await context.request.delete(appOrigin+'/api/account/comments/'+disposableId,{headers:{Origin:appOrigin}});
    check('same-origin reader removal succeeds',removedComment.status()===200&&(await removedComment.json()).deleted===true);
    const thread=await context.request.get(appOrigin+commentPath);
    check('public thread read succeeds',thread.status()===200);
    const publicComments=(await thread.json()).comments;
    check('public thread excludes even own pending comment',!publicComments.some(c=>c.id===submittedCommentId));
    const target=publicComments.find(c=>c.id===reportTargetId);
    check('published synthetic report target appears in public thread',!!target);
    const reportPath='/api/stories/'+storyIds.public+'/reports';
    const reportCommand={commentId:reportTargetId,updatedAt:target.updatedAt,reason:'CT15 synthetic community guideline concern'};
    check('stale public comment report denied',(await post(reportPath,{...reportCommand,updatedAt:'2000-01-01T00:00:00.000Z'})).status()===409);
    const reported=await post(reportPath,reportCommand);
    check('reader submits report (HTTP '+reported.status()+')',reported.status()===200);
    const receiptReport=await reported.json();
    submittedReportId=receiptReport.report.id;
    check('new report private receipt',receiptReport.alreadyReported===false&&receiptReport.report.status==='open'&&!('reporterId' in receiptReport.report));
    const retryReport=await post(reportPath,reportCommand);
    const retried=await retryReport.json();
    check('report retry returns same receipt',retryReport.status()===200&&retried.alreadyReported===true&&retried.report.id===submittedReportId);
    const ownReports=await context.request.get(appOrigin+'/api/account/reports');
    check('reader sees own open report history',ownReports.status()===200&&(await ownReports.json()).items.some(r=>r.id===submittedReportId&&r.status==='open'));
    check('reader denied moderation detail',(await context.request.get(appOrigin+'/api/newsroom/comments?commentId='+submittedCommentId)).status()===403);
    check('reader denied staff report detail',(await context.request.get(appOrigin+'/api/newsroom/comments/reports?reportId='+submittedReportId)).status()===403);
    const newsletters=await context.request.get(appOrigin+'/api/account/newsletters');
    check('reader newsletter topics visible without delivery',newsletters.status()===200&&(await newsletters.json()).deliveryEnabled===false);
    const subscribe=await post('/api/account/newsletters',{action:'subscribe',topic:'latest'});
    check('newsletter send stays disabled (HTTP '+subscribe.status()+')',subscribe.status()===503);
    const optOut=await post('/api/account/newsletters',{action:'unsubscribe',topic:'latest'});
    check('reader can unsubscribe even with delivery disabled',optOut.status()===200&&(await optOut.json()).topics.some(t=>t.topic==='latest'&&t.status==='unsubscribed'));
    check('unsupported newsletter topic rejected',(await post('/api/account/newsletters',{action:'unsubscribe',topic:'forged'})).status()===422);
   }
   const workResponse=await context.request.get(appOrigin+'/api/newsroom/assignments?mode='+(role==='owner'||role==='editor'?'team':'personal'));
   check(role+' assignment API access',workResponse.status()===(['reader','legacy'].includes(role)?403:200));
   if(role==='owner'||role==='freelancer'){
    const workMode=role==='owner'?'team':'personal';
    await page.setViewportSize({width:390,height:844});
    await page.goto(appOrigin+'/newsroom/assignments?mode='+workMode+'&id='+workId,{waitUntil:'load',timeout:20000});
    await page.getByRole('heading',{name:'CT16 synthetic research',exact:true}).waitFor({state:'visible'});
    check(role+' actual assignment detail and private scope',await page.getByRole('heading',{name:'CT16 synthetic research',exact:true}).count()===1);
    check(role+' responsive assignment workspace',await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+1));
    if(role==='owner'){
      await page.getByRole('button',{name:'New assignment',exact:true}).click();
      await page.getByLabel('Linked article (optional)',{exact:true}).fill('CT15');
      await page.getByLabel('Linked article (optional)',{exact:true}).locator('..').waitFor();
      await page.getByText('CT15 assigned story',{exact:true}).last().waitFor({state:'visible'});
      check('actual article lookup picker',true);
      await page.getByRole('button',{name:'Cancel',exact:true}).click();
    }
    await page.setViewportSize({width:1440,height:900});
   }
   const team=await context.request.get(appOrigin+'/api/newsroom/team');
   check(role+' team route authorization (HTTP '+team.status()+')',team.status()===(role==='owner'?200:404));
   if(role==='owner'){
    const directory=await team.json();
    check('owner sees exactly five synthetic members and own row',directory.totalMembers===5&&directory.members.filter(m=>m.isSelf).length===1);
    check('owner local role, override and preset mutation flags',directory.mutationsEnabled===true&&directory.overrideMutationsEnabled===true&&directory.presetMutationsEnabled===true);
    check('owner directory excludes raw Auth emails and invitation secrets',!JSON.stringify(directory).includes('@example.test')&&!JSON.stringify(directory).includes('token_hash'));
    const editorMember=directory.members.find(m=>m.roles.some(r=>r.roleKey==='editor'));
    const self=directory.members.find(m=>m.isSelf);
    assert.ok(editorMember&&self);
    const endpoint=appOrigin+'/api/newsroom/team/role-change';
    const mutate=(data,origin=appOrigin)=>context.request.post(endpoint,{headers:{Origin:origin},data});
    const grant={targetMembershipId:editorMember.id,operation:'grant_role',roleKey:'moderator',reason:'CT15 disposable role grant and revoke test'};
    check('owner hostile origin role mutation rejected',(await mutate(grant,'https://untrusted.example.test')).status()===403);
    check('owner cannot demote self',(await mutate({targetMembershipId:self.id,operation:'revoke_role',roleKey:'owner',reason:'CT15 synthetic self demotion rejection'})).status()===409);
    const granted=await mutate(grant);
    check('owner actual role grant API (HTTP '+granted.status()+')',granted.status()===200);
    const afterGrant=await (await context.request.get(appOrigin+'/api/newsroom/team')).json();
    check('granted role appears in team directory',afterGrant.members.find(m=>m.id===editorMember.id)?.roles.some(r=>r.roleKey==='moderator'));
    const revoked=await mutate({...grant,operation:'revoke_role'});
    check('owner actual role revoke API (HTTP '+revoked.status()+')',revoked.status()===200);
    const afterRevoke=await (await context.request.get(appOrigin+'/api/newsroom/team')).json();
    check('role revoked without affecting editor role',afterRevoke.members.find(m=>m.id===editorMember.id)?.roles.map(r=>r.roleKey).join(',')==='editor');
    const audit=await service.from('staff_access_audit').select('actor_auth_user_id,action_key,request_id').in('request_id',[(await granted.json()).requestId,(await revoked.json()).requestId]);
    check('owner role change audit attribution',!audit.error&&audit.data.length===2&&audit.data.every(a=>a.actor_auth_user_id===users.owner.id));
    const invitations=appOrigin+'/api/newsroom/team/invitations';
    const preset=directory.presets.find(p=>p.key==='moderator');
    check('synthetic moderator template initially has grants but no reviewed revision',preset?.grantRevision===0&&preset.configuredGrants.length>1);
    const presetUrl=appOrigin+'/api/newsroom/team/preset-change';
    const presetPost=data=>context.request.post(presetUrl,{headers:{Origin:appOrigin},data});
    const presetCommand={roleKey:'moderator',expectedRevision:preset.grantRevision,grants:preset.configuredGrants.filter(g=>g.capability!=='comment.manage_reports'),reason:'CT15 explicitly review disposable moderator matrix',confirmed:true};
    const savedPreset=await presetPost(presetCommand);
    check('owner saves actual versioned moderator preset (HTTP '+savedPreset.status()+')',savedPreset.status()===200&&(await savedPreset.json()).revision===1);
    check('stale role preset save rejected',(await presetPost(presetCommand)).status()===409);
    const restoredPreset=await presetPost({...presetCommand,expectedRevision:1,grants:preset.configuredGrants});
    check('owner restores original moderator grants with reviewed revision',restoredPreset.status()===200&&(await restoredPreset.json()).revision===2);
    const currentDirectory=await (await context.request.get(appOrigin+'/api/newsroom/team')).json();
    const reviewedPreset=currentDirectory.presets.find(p=>p.key==='moderator');
    check('configured moderator preset available for invitation',reviewedPreset?.grantRevision===2&&reviewedPreset.configuredGrants.length===preset.configuredGrants.length);
    const overrideUrl=appOrigin+'/api/newsroom/team/override-change';
    const effectiveUrl=appOrigin+'/api/newsroom/team/'+editorMember.id+'/effective';
    const overridePost=data=>context.request.post(overrideUrl,{headers:{Origin:appOrigin},data});
    const beforeOverride=await context.request.get(effectiveUrl);
    check('owner reads editor effective access',beforeOverride.status()===200&&(await beforeOverride.json()).permissions.some(p=>p.capability==='story.publish'&&p.state==='allowed'));
    const override={targetMembershipId:editorMember.id,operation:'set',capability:'story.publish',scope:'all',effect:'deny',expiresAt:null,reason:'CT15 temporary deny of editor publication'};
    const deniedOverride=await overridePost(override);
    check('owner sets actual explicit permission deny',deniedOverride.status()===200);
    const denyEffective=await context.request.get(effectiveUrl);
    check('effective preview reflects explicit deny',denyEffective.status()===200&&(await denyEffective.json()).permissions.some(p=>p.capability==='story.publish'&&p.state==='denied'&&p.explanation==='explicit_deny'));
    const removedOverride=await overridePost({...override,operation:'remove',effect:null,expiresAt:null});
    check('owner removes temporary permission deny',removedOverride.status()===200);
    const restoredEffective=await context.request.get(effectiveUrl);
    check('removal restores editor publication permission',restoredEffective.status()===200&&(await restoredEffective.json()).permissions.some(p=>p.capability==='story.publish'&&p.state==='allowed'));
    const invitation={action:'issue',input:{email:'ct15-invited@example.test',roleKey:'moderator',memberType:'employee',expectedPresetRevision:reviewedPreset.grantRevision,expiresAt:new Date(Date.now()+86400000).toISOString(),membershipExpiresAt:null,reason:'CT15 disposable invitation review',confirmed:true}};
    const issue=await context.request.post(invitations,{headers:{Origin:appOrigin},data:invitation});
    check('owner creates manual invitation without delivery (HTTP '+issue.status()+')',issue.status()===200);
    const issued=await issue.json();
    check('invitation code only returned to issuer',issued.ok===true&&issued.delivery==='manual'&&typeof issued.code==='string'&&issued.code.length===43);
    creds.push(issued.code);
    const list=await context.request.get(invitations);
    const listData=await list.json();
    check('invitation list masks identity and excludes code',list.status()===200&&listData.items.some(r=>r.invitationId===issued.invitationId&&r.status==='pending')&&!JSON.stringify(listData).includes(issued.code)&&!JSON.stringify(listData).includes(invitation.input.email));
    const cancel=await context.request.post(invitations,{headers:{Origin:appOrigin},data:{action:'cancel',id:issued.invitationId,reason:'CT15 cancel disposable invitation',confirmed:true}});
    check('owner cancels unused invitation',cancel.status()===200&&(await cancel.json()).ok===true);
    const afterCancel=await context.request.get(invitations);
    check('cancelled invitation history retained',afterCancel.status()===200&&(await afterCancel.json()).items.some(r=>r.invitationId===issued.invitationId&&r.status==='canceled'));
    const newInvite=await context.request.post(invitations,{headers:{Origin:appOrigin},data:{...invitation,input:{...invitation.input,email:'ct15-redeem@example.test'}}});
    check('owner issues separate redemption invitation',newInvite.status()===200);
    const newInviteJson=await newInvite.json();redemptionCode=newInviteJson.code;assert.equal(typeof redemptionCode,'string');creds.push(redemptionCode);
    const homepage=appOrigin+'/api/front-page/history';
    const initialHome=await context.request.get(homepage);
    check('owner loads versioned homepage layout',initialHome.status()===200);
    const home=await initialHome.json();
    check('synthetic homepage is editable',home.legacyBlocked===false);
    const selection=[{slot:'lead',position:0,storyId:storyIds.public,categoryId:null}];
    const homePost=(data)=>context.request.post(homepage,{headers:{Origin:appOrigin},data});
    const save={action:'save',expectedRevision:home.revision,selections:selection,restoreRevision:null};
    const draftHome=await homePost(save);
    check('homepage draft saves without changing public placements',draftHome.status()===200);
    const savedHome=await draftHome.json();
    check('homepage draft isolated from public layout',JSON.stringify(savedHome.published)===JSON.stringify(home.published)&&savedHome.selections.some(r=>r.storyId===storyIds.public));
    check('stale homepage save denied',(await homePost(save)).status()===409);
    const publishedHome=await homePost({...save,action:'publish',expectedRevision:savedHome.revision});
    check('owner publishes homepage selection',publishedHome.status()===200);
    const publicHome=await publishedHome.json();
    check('homepage publishes exact selection and version history',publicHome.published.some(r=>r.storyId===storyIds.public)&&publicHome.history.some(r=>r.revision===publicHome.revision));
    const restored=await homePost({action:'restore',expectedRevision:publicHome.revision,selections:null,restoreRevision:home.history[0]?.revision??0});
    check('homepage historical restore creates draft only',restored.status()===200);
    const restoreState=await restored.json();
    check('homepage restore does not change live selection',JSON.stringify(restoreState.published)===JSON.stringify(publicHome.published));
    const revert=await homePost({action:'revert',expectedRevision:restoreState.revision,selections:null,restoreRevision:null});
    check('homepage revert returns draft to current public layout',revert.status()===200&&(await revert.json()).selections.some(r=>r.storyId===storyIds.public));
    const reset=await homePost({action:'publish',expectedRevision:restoreState.revision+1,selections:home.published,restoreRevision:null});
    check('synthetic homepage original selection restored',reset.status()===200&&JSON.stringify((await reset.json()).published)===JSON.stringify(home.published));
    const assignments=appOrigin+'/api/newsroom/stories/'+storyIds.public+'/assignments';
    const listing=await context.request.get(assignments);
    check('owner actual assignment candidate API',listing.status()===200);
    const freelancerMember=directory.members.find(m=>m.roles.some(r=>r.roleKey==='freelancer'));
    const candidate=(await listing.json()).candidates.find(c=>c.id===freelancerMember.id);
    check('freelancer eligible for author assignment',candidate?.types.includes('author'));
    const typedUrl=appOrigin+'/api/stories/'+storyIds.assigned;
    const invalidType=await context.request.put(typedUrl,{headers:{Origin:appOrigin},data:{storyType:'not_a_type'}});
    check('story type API rejects unknown classification',invalidType.status()===422);
    const typeSave=await context.request.put(typedUrl,{headers:{Origin:appOrigin},data:{storyType:'analysis'}});
    check('full editor API saves story type (HTTP '+typeSave.status()+')',typeSave.status()===200);
    const typedDraft=await users.owner.client.from('stories').select('story_type').eq('id',storyIds.assigned).single();
    check('owner sets non-default draft story type',!typedDraft.error&&typedDraft.data.story_type==='analysis');
    const typedRevision=await users.owner.client.from('story_revisions').update({story_type:'interview'}).eq('story_id',storyIds.public).select('story_type').single();
    check('owner sets private revision story type',!typedRevision.error&&typedRevision.data.story_type==='interview');
    const assign=(data)=>context.request.post(assignments,{headers:{Origin:appOrigin},data});
    const dueAt=new Date(Date.now()+2*86400000).toISOString();
    const command={membershipId:freelancerMember.id,type:'author',action:'create',expectedRevision:0,dueAt,reason:'CT15 assign published story revision',requestId:randomUUID()};
    const assigned=await assign(command);
    check('owner creates real author assignment (HTTP '+assigned.status()+')',assigned.status()===200);
    const created=await assigned.json();
    check('assignment starts active revision one',created.status==='active'&&created.revision===1);
    const stale=await assign({...command,requestId:randomUUID()});
    check('duplicate assignment rejected',stale.status()===409);
    const movedDue=new Date(Date.now()+3*86400000).toISOString();
    const moved=await assign({...command,action:'reschedule',expectedRevision:created.revision,dueAt:movedDue,requestId:randomUUID()});
    check('assignment deadline rescheduled',moved.status()===200&&(await moved.json()).revision===2);
    const outdated=await assign({...command,action:'reschedule',expectedRevision:1,requestId:randomUUID()});
    check('stale assignment revision rejected',outdated.status()===409);
    const completed=await assign({...command,action:'complete',expectedRevision:2,dueAt:null,requestId:randomUUID()});
    check('assignment completion recorded',completed.status()===200&&(await completed.json()).status==='completed');
    const reopened=await assign({...command,action:'reopen',expectedRevision:3,dueAt:movedDue,requestId:randomUUID()});
    check('assignment reopened with current revision',reopened.status()===200&&(await reopened.json()).revision===4);
    const afterAssign=await context.request.get(assignments);
    const assignedState=await afterAssign.json();
    check('assignment history and deadline persisted',afterAssign.status()===200&&assignedState.assignments.some(a=>a.id===created.id&&a.status==='active'&&Date.parse(a.dueAt)===Date.parse(movedDue))&&assignedState.history.length>=4);
    const calendar=appOrigin+'/api/newsroom/calendar?'+new URLSearchParams({start:new Date(Date.now()-86400000).toISOString(),end:new Date(Date.now()+7*86400000).toISOString(),filter:'assignments'});
    const calendarResponse=await context.request.get(calendar);
    check('team calendar reflects reopened assignment',calendarResponse.status()===200&&(await calendarResponse.json()).items.some(a=>a.id===created.id&&a.kind==='assignment'));

   }
   await page.goto(appOrigin+'/newsroom',{waitUntil:'domcontentloaded',timeout:20000});
   if(role==='reader'||role==='legacy'){
    await page.waitForURL(url=>url.pathname==='/newsroom/denied',{timeout:15000});
    check(role+' newsroom denied despite valid login',true);
   }else{
    await page.waitForURL(url=>url.pathname==='/newsroom/onboarding',{timeout:15000});
    const onboarding=await context.request.get(appOrigin+'/api/newsroom/onboarding');
    check(role+' real onboarding state',onboarding.status()===200&&(await onboarding.json()).profile===null);
    const payload={expectedRevision:0,displayName:'CT15 '+role,locale:'en',bylineRequested:false,acknowledgedVersion:1};
    const cross=await context.request.post(appOrigin+'/api/newsroom/onboarding',{headers:{Origin:'http://untrusted.example.test'},data:{...payload,confirmed:true}});
    check(role+' cross-origin onboarding denied (HTTP '+cross.status()+')',cross.status()===403);
    const missingConfirmation=await page.evaluate(async payload=>{
      const r=await fetch('/api/newsroom/onboarding',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)});
      return r.status;
    },payload);
    check(role+' missing onboarding confirmation rejected (HTTP '+missingConfirmation+')',missingConfirmation===422);
    const form=page.locator('main form');
    await form.getByRole('textbox').fill(payload.displayName);
    await form.locator('select').selectOption('en');
    const submit=form.getByRole('button',{name:'Complete onboarding',exact:true});
    check(role+' form requires confirmation',!(await submit.isEnabled()));
    await form.getByLabel('I understand that access is limited', {exact:false}).check();
    const [saved]=await Promise.all([
      page.waitForResponse(r=>r.url()===appOrigin+'/api/newsroom/onboarding'&&r.request().method()==='POST'),
      submit.click()
    ]);
    check(role+' real form onboarding save (HTTP '+saved.status()+')',saved.status()===200&&(await saved.json()).profile?.revision===1);
    await form.getByRole('status').waitFor({state:'visible'});
    const stale=await page.evaluate(async payload=>{
      const r=await fetch('/api/newsroom/onboarding',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...payload,confirmed:true})});
      return r.status;
    },payload);
    check(role+' stale onboarding revision denied (HTTP '+stale+')',stale===409);
    await page.goto(appOrigin+'/newsroom',{waitUntil:'domcontentloaded',timeout:20000});
    const landing=['owner','editor'].includes(role)?'/newsroom':'/newsroom/contributor';
    await page.waitForURL(url=>url.pathname===landing,{timeout:15000});
    await page.locator('#newsroom-main').waitFor({state:'visible'});
    check(role+' scoped workspace landing',true);
    if(role==='freelancer'){
     await page.getByText('CT15 assigned story',{exact:true}).first().waitFor({state:'visible'});
     check('assigned story shown, unrelated draft absent',await page.getByText('CT15 other story',{exact:true}).count()===0);
    }
   }
   await page.screenshot({path:resolve(output,role+'-workspace.png'),fullPage:true,timeout:10000,animations:'disabled'});
   if(role==='owner'||role==='editor'){
    await page.goto(appOrigin+'/newsroom/stories',{waitUntil:'domcontentloaded',timeout:20000});
    await page.locator('#newsroom-main').waitFor({state:'visible'});
    check(role+' story list available',new URL(page.url()).pathname==='/newsroom/stories');
    await page.getByText('CT15 public story',{exact:true}).first().waitFor({state:'visible'});
    await page.screenshot({path:resolve(output,role+'-stories.png'),fullPage:true,timeout:10000,animations:'disabled'});
   }
   if(role==='freelancer'||role==='staff_writer'||role==='moderator'){
    await page.goto(appOrigin+'/newsroom/stories',{waitUntil:'domcontentloaded',timeout:20000});
    await page.waitForURL(url=>url.pathname==='/newsroom/denied',{timeout:15000});
    check(role+' full story list denied',true);
   }
   if(role==='staff_writer'){
    // Prove the authenticated HTTP write and idempotency independently of UI.
    const endpoint=appOrigin+'/api/newsroom/contributor/stories';
    const payload={requestId:randomUUID(),headline:'CT15 API writer draft',language:'en'};
    const create=()=>context.request.post(endpoint,{headers:{Origin:appOrigin},data:payload});
    const first=await create();
    check('writer authenticated API creation (HTTP '+first.status()+')',first.status()===201);
    const apiId=(await first.json()).id;
    const replay=await create();
    check('writer same request returns original draft',replay.status()===201&&(await replay.json()).id===apiId);
    const collision=await context.request.post(endpoint,{headers:{Origin:appOrigin},data:{...payload,headline:'Different headline'}});
    check('writer request reuse with changed payload rejected',collision.status()===409);
    const assigned=await context.request.get(endpoint+'/'+apiId);
    check('writer API draft self-assigned and editable',assigned.status()===200&&(await assigned.json()).headline===payload.headline);
    await page.goto(appOrigin+'/newsroom/contributor',{waitUntil:'load',timeout:20000});
    const writerLink=page.locator('aside nav a[href="/newsroom/contributor/new"]');
    check('writer sidebar offers restricted draft form, not full editor',await writerLink.count()===1&&await page.locator('aside nav a[href="/newsroom/stories/new"]').count()===0);
    await writerLink.click();
    await page.waitForURL(url=>url.pathname==='/newsroom/contributor/new');
    check('writer new draft active nav only',await page.locator('aside nav [aria-current=page]').count()===1&&await writerLink.getAttribute('aria-current')==='page');
    const form=page.locator('#newsroom-main form');
    const headline=form.getByLabel('Headline',{exact:true});
    const submit=form.getByRole('button',{name:'Create draft',exact:true});
    // Hydration can replace initial DOM inputs. Retry input only, never a
    // mutation. A disabled submit must become enabled through normal typing.
    for(let attempt=0;attempt<3;attempt++){
      await headline.fill('');await headline.fill('CT15 writer-created draft');
      try{await page.waitForFunction(()=>{const b=document.querySelector('#newsroom-main form button[type=submit]');return b&&!b.disabled;},{},{timeout:3000});break;}catch{if(attempt===2)throw Error('Writer form did not enable submit after typing');}
    }
    check('writer form enabled by typed headline',await submit.isEnabled());
    const [result]=await Promise.all([
      page.waitForResponse(r=>r.url()===endpoint&&r.request().method()==='POST'),
      submit.click()
    ]);
    check('writer real form draft creation (HTTP '+result.status()+')',result.status()===201);
    const id=(await result.json()).id;
    assert.match(id,/^[0-9a-f-]{36}$/);
    await page.waitForURL(url=>url.pathname==='/newsroom/contributor/stories/'+id,{timeout:15000});
    await page.getByLabel('Headline',{exact:true}).waitFor({state:'visible'});
    const ownDraft=await context.request.get(appOrigin+'/api/newsroom/contributor/stories/'+id);
    check('writer created draft is immediately editable',ownDraft.status()===200&&(await ownDraft.json()).headline==='CT15 writer-created draft');
    const hidden=await reader.from('stories').select('id').eq('id',id);
    check('writer-created draft remains private',!hidden.error&&hidden.data.length===0);
    await page.screenshot({path:resolve(output,'writer-draft-editor.png'),fullPage:true,timeout:10000,animations:'disabled'});
   }
   if(role==='freelancer'){
    const endpoint='/api/newsroom/contributor/stories/'+storyIds.assigned;
    const initial=await context.request.get(appOrigin+endpoint);
    check('freelancer assigned draft API (HTTP '+initial.status()+')',initial.status()===200);
    const state=await initial.json();
    const unauthorized=await context.request.get(appOrigin+'/api/newsroom/contributor/stories/'+storyIds.other);
    check('freelancer unrelated draft API denied',unauthorized.status()===404);
    const cannotCreate=await context.request.post(appOrigin+'/api/newsroom/contributor/stories',{headers:{Origin:appOrigin},data:{requestId:randomUUID(),headline:'CT15 unauthorized draft',language:'en'}});
    check('freelancer unassigned draft creation denied (HTTP '+cannotCreate.status()+')',cannotCreate.status()===403);
    await page.goto(appOrigin+'/newsroom/contributor/stories/'+storyIds.assigned,{waitUntil:'load',timeout:20000});
    await page.getByLabel('Headline',{exact:true}).fill('CT15 assigned story edited');
    const [result]=await Promise.all([
      page.waitForResponse(r=>r.url()===appOrigin+endpoint&&r.request().method()==='PUT'),
      page.getByRole('button',{name:'Save',exact:true}).click()
    ]);
    check('freelancer actual editor copy save (HTTP '+result.status()+')',result.status()===200&&(await result.json()).headline==='CT15 assigned story edited');
    const stale=await page.evaluate(async ({endpoint,state})=>{
      const r=await fetch(endpoint,{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'save',expectedUpdatedAt:state.updatedAt,copy:{headline:state.headline,subheadline:state.subheadline,summary:state.summary,body:state.body}})});
      return r.status;
    },{endpoint,state});
    check('freelancer stale draft write rejected (HTTP '+stale+')',stale===409);
    const retained=await context.request.get(appOrigin+endpoint);
    check('freelancer saved copy persisted',retained.status()===200&&(await retained.json()).headline==='CT15 assigned story edited');
    await page.screenshot({path:resolve(output,'freelancer-draft-editor.png'),fullPage:true,timeout:10000,animations:'disabled'});
    const review=appOrigin+'/api/newsroom/stories/'+storyIds.assigned+'/review';
    const source=await context.request.get(review+'?kind=draft');
    check('freelancer review state available (HTTP '+source.status()+')',source.status()===200);
    const snapshot=await source.json();
    check('freelancer can request but not decide',snapshot.canRequest===true&&snapshot.canDecide===false);
    const request={kind:'draft',action:'request',fingerprint:snapshot.fingerprint,requestId:null,note:'CT15 saved copy ready for independent review',commandId:randomUUID()};
    const submitted=await context.request.post(review,{headers:{Origin:appOrigin},data:request});
    check('freelancer atomic review request (HTTP '+submitted.status()+')',submitted.status()===200);
    const active=await submitted.json();
    check('review attached to submitted snapshot',active.status==='in_review'&&active.current===true&&!!active.requestId);
    const selfDecision=await context.request.post(review,{headers:{Origin:appOrigin},data:{...request,action:'approve',requestId:active.requestId,fingerprint:active.fingerprint,commandId:randomUUID()}});
    check('freelancer cannot approve own review',selfDecision.status()===404||selfDecision.status()===403);
    const requestByline=await context.request.post(appOrigin+'/api/newsroom/onboarding',{headers:{Origin:appOrigin},data:{expectedRevision:1,displayName:'CT15 freelancer',locale:'en',bylineRequested:true,acknowledgedVersion:1,confirmed:true}});
    check('freelancer submits actual private byline request',requestByline.status()===200&&(await requestByline.json()).profile.bylineRequested===true);
    const privateMedia=appOrigin+'/api/media/drafts';
    const uploadPrivate=async name=>context.request.post(privateMedia,{headers:{Origin:appOrigin},multipart:{file:{name,mimeType:'image/png',buffer:bytes}}});
    const uploadOne=await uploadPrivate('ct15-approved.png');
    check('freelancer uploads private media through actual HTTP route (HTTP '+uploadOne.status()+')',uploadOne.status()===201);
    mediaDraftId=(await uploadOne.json()).draft.id;
    const uploadTwo=await uploadPrivate('ct15-rejected.png');
    check('freelancer uploads second private review fixture',uploadTwo.status()===201);
    rejectedMediaDraftId=(await uploadTwo.json()).draft.id;
    const ownMedia=await context.request.get(privateMedia);
    check('freelancer list contains own pending media without private paths',ownMedia.status()===200);
    const ownMediaJson=await ownMedia.json();
    check('private media list is sanitized',ownMediaJson.drafts.some(r=>r.id===mediaDraftId&&r.state==='pending')&&!JSON.stringify(ownMediaJson).includes('storage_path')&&!JSON.stringify(ownMediaJson).includes('signedUrl'));
    const preview=await context.request.get(privateMedia+'/'+mediaDraftId+'/preview');
    check('freelancer receives short-lived own private preview',preview.status()===200&&(await preview.json()).expiresInSeconds===60);
    const cannotApprove=await context.request.post(privateMedia+'/'+mediaDraftId+'/approve',{headers:{Origin:appOrigin},data:{confirmRights:true,rightsStatus:'owned',rightsNotes:'CT15 synthetic fixture only'}});
    check('freelancer cannot approve own media',cannotApprove.status()===403);
    const revisionUrl=appOrigin+'/api/newsroom/contributor/stories/'+storyIds.public+'/revision';
    const revisionRead=await context.request.get(revisionUrl);
    check('assigned freelancer reads unpublished revision',revisionRead.status()===200);
    const rev=await revisionRead.json();
    check('revision source differs from live headline',rev.revisionId!==null&&rev.headline==='CT15 unpublished revision');
    const revisionCommand={action:'save',expectedUpdatedAt:rev.updatedAt,liveUpdatedAt:rev.liveUpdatedAt,revisionId:rev.revisionId,copy:{headline:'CT15 reviewed public revision',subheadline:rev.subheadline,summary:rev.summary,body:rev.body}};
    const revised=await context.request.put(revisionUrl,{headers:{Origin:appOrigin},data:revisionCommand});
    check('freelancer saves assigned revision (HTTP '+revised.status()+')',revised.status()===200&&(await revised.json()).headline===revisionCommand.copy.headline);
    const outdated=await context.request.put(revisionUrl,{headers:{Origin:appOrigin},data:revisionCommand});
    check('stale revision update rejected',outdated.status()===409);
    const unchanged=await anonymous.from('stories').select('headline').eq('id',storyIds.public).single();
    check('revision save leaves public article unchanged',!unchanged.error&&unchanged.data.headline==='CT15 public story');
    const revisionReview=appOrigin+'/api/newsroom/stories/'+storyIds.public+'/review';
    const revisionSnapshot=await context.request.get(revisionReview+'?kind=revision');
    check('assigned revision review state available',revisionSnapshot.status()===200);
    const revisionToken=await revisionSnapshot.json();
    const submittedRevision=await context.request.post(revisionReview,{headers:{Origin:appOrigin},data:{kind:'revision',action:'request',fingerprint:revisionToken.fingerprint,requestId:null,note:'CT15 saved revision ready for review',commandId:randomUUID()}});
    check('freelancer submits revised copy for independent review',submittedRevision.status()===200&&(await submittedRevision.json()).status==='in_review');
    const deniedPublish=await context.request.post(appOrigin+'/api/newsroom/stories/'+storyIds.assigned+'/publish-reviewed',{headers:{Origin:appOrigin},data:{kind:'draft',requestId:active.requestId,fingerprint:active.fingerprint}});
    check('freelancer cannot publish reviewed copy',deniedPublish.status()===403);

   }
   if(role==='editor'){
    const review=appOrigin+'/api/newsroom/stories/'+storyIds.assigned+'/review';
    const read=await context.request.get(review+'?kind=draft');
    check('editor can read submitted review (HTTP '+read.status()+')',read.status()===200);
    const current=await read.json();
    check('editor independent decision available',current.canDecide===true&&current.current===true&&current.status==='in_review');
    const decision={kind:'draft',action:'approve',fingerprint:current.fingerprint,requestId:current.requestId,note:'CT15 independent reviewer approved saved copy',commandId:randomUUID()};
    const result=await context.request.post(review,{headers:{Origin:appOrigin},data:decision});
    check('editor independent approval (HTTP '+result.status()+')',result.status()===200&&(await result.json()).decision==='approved');
    const duplicate=await context.request.post(review,{headers:{Origin:appOrigin},data:{...decision,commandId:randomUUID()}});
    check('second decision denied (HTTP '+duplicate.status()+')',duplicate.status()===409);
    const publicRead=await anonymous.from('stories').select('id').eq('id',storyIds.assigned);
    check('approval does not publish draft',!publicRead.error&&publicRead.data.length===0);
    approvedDraft=await (await context.request.get(review+'?kind=draft')).json();
    check('approved draft has current review token',approvedDraft.current&&approvedDraft.decision==='approved');
    const revisionReview=appOrigin+'/api/newsroom/stories/'+storyIds.public+'/review';
    const revisionRead=await context.request.get(revisionReview+'?kind=revision');
    check('editor can read submitted revision review',revisionRead.status()===200);
    const revisionState=await revisionRead.json();
    check('independent revision review is actionable',revisionState.current&&revisionState.canDecide);
    const revisionApproval=await context.request.post(revisionReview,{headers:{Origin:appOrigin},data:{kind:'revision',action:'approve',fingerprint:revisionState.fingerprint,requestId:revisionState.requestId,note:'CT15 independently approved revised copy',commandId:randomUUID()}});
    check('editor approves revision independently',revisionApproval.status()===200&&(await revisionApproval.json()).decision==='approved');
    approvedRevision=await (await context.request.get(revisionReview+'?kind=revision')).json();
    assert.ok(mediaDraftId&&rejectedMediaDraftId);
    const media=appOrigin+'/api/media/drafts';
    const mediaPost=(path,data,origin=appOrigin)=>context.request.post(media+'/'+path,{headers:{Origin:origin},data});
    const rights={confirmRights:true,rightsStatus:'owned',rightsNotes:'CT15 disposable image created for integration',altText:'Synthetic test image'};
    check('media approval denies hostile origin',(await mediaPost(mediaDraftId+'/approve',rights,'https://untrusted.example.test')).status()===403);
    check('media rejection denies hostile origin',(await mediaPost(rejectedMediaDraftId+'/reject',{reason:'CT15 synthetic rejection'},'https://untrusted.example.test')).status()===403);
    const approveMedia=await mediaPost(mediaDraftId+'/approve',rights);
    check('editor approves private media via actual API (HTTP '+approveMedia.status()+')',approveMedia.status()===200);
    const approvedMedia=await approveMedia.json();
    check('approved media promotion records catalog identity',approvedMedia.state==='published'&&typeof approvedMedia.mediaId==='string');
    const publicAsset=await service.from('media_assets').select('id,status,storage_path,rights_status').eq('id',approvedMedia.mediaId).single();
    check('approved catalog has reviewed rights',!publicAsset.error&&publicAsset.data.status==='approved'&&publicAsset.data.rights_status==='owned');
    const publicBytes=await anonymous.storage.from('media').download(publicAsset.data.storage_path);
    check('promoted public bytes exactly match source',!publicBytes.error&&Buffer.compare(Buffer.from(await publicBytes.data.arrayBuffer()),bytes)===0);
    const replayMedia=await mediaPost(mediaDraftId+'/approve',rights);
    check('media promotion retry returns same catalog identity',replayMedia.status()===200&&(await replayMedia.json()).mediaId===approvedMedia.mediaId);
    const rejectMedia=await mediaPost(rejectedMediaDraftId+'/reject',{reason:'CT15 synthetic review rejection'});
    check('editor rejects second private media item',rejectMedia.status()===200&&(await rejectMedia.json()).state==='rejected');
    check('rejected media cannot be approved',(await mediaPost(rejectedMediaDraftId+'/approve',rights)).status()===409);

    const scheduleUrl=appOrigin+'/api/newsroom/stories/'+storyIds.assigned+'/schedule-reviewed';
    const pubUrl=appOrigin+'/api/newsroom/stories/'+storyIds.assigned+'/publish-reviewed';
    const postEditorial=(url,data)=>context.request.post(url,{headers:{Origin:appOrigin},data});
    const publishToken={kind:'draft',requestId:approvedDraft.requestId,fingerprint:approvedDraft.fingerprint};
    const schedule={...publishToken,action:'schedule',dueAt:new Date(Date.now()+3600000).toISOString()};
    check('past reviewed schedule rejected',(await postEditorial(scheduleUrl,{...schedule,dueAt:new Date(Date.now()-3600000).toISOString()})).status()===422);
    const queued=await postEditorial(scheduleUrl,schedule);
    check('editor schedules approved draft (HTTP '+queued.status()+')',queued.status()===200);
    const queueState=await queued.json();
    check('reviewed schedule pending and current',queueState.state==='pending'&&queueState.current===true);
    check('active schedule prevents immediate publish',(await postEditorial(pubUrl,publishToken)).status()===409);
    check('duplicate schedule rejected',(await postEditorial(scheduleUrl,schedule)).status()===409);
    const queueRead=await context.request.get(scheduleUrl+'?kind=draft');
    check('schedule remains visible after reload',queueRead.status()===200&&(await queueRead.json()).id===queueState.id);
    const calendar=appOrigin+'/api/newsroom/calendar?'+new URLSearchParams({start:new Date(Date.now()-86400000).toISOString(),end:new Date(Date.now()+86400000).toISOString(),filter:'publications'});
    const calendarResponse=await context.request.get(calendar);
    check('calendar reflects actual scheduled publication',calendarResponse.status()===200&&(await calendarResponse.json()).items.some(a=>a.id===queueState.id&&a.kind==='publication'&&a.snapshotCurrent));
    const cancelled=await postEditorial(scheduleUrl,{action:'cancel',kind:'draft',scheduleId:queueState.id});
    check('editor cancels reviewed schedule',cancelled.status()===200&&(await cancelled.json()).state==='cancelled');
    const cleared=await context.request.get(scheduleUrl+'?kind=draft');
    check('cancelled schedule no longer active',cleared.status()===200&&(await cleared.json())===null);

   }
   if(role==='moderator'){
    await page.goto(appOrigin+'/newsroom/comments',{waitUntil:'domcontentloaded',timeout:20000});
    await page.getByRole('heading',{name:'Comments',exact:true}).waitFor({state:'visible'});
    check('moderator comment workspace available',true);
    await page.goto(appOrigin+'/newsroom/reports',{waitUntil:'domcontentloaded',timeout:20000});
    await page.getByRole('heading',{name:'Reports',exact:true}).waitFor({state:'visible'});
    check('moderator reports workspace available',true);
    const moderation=appOrigin+'/api/newsroom/comments',reports=moderation+'/reports';
    assert.ok(submittedCommentId&&submittedReportId,'reader scenario must have created comment and report');
    const grouped=await users.moderator.client.rpc('staff_read_comment_article_groups',{p_status:'all',p_search:'',p_page:0,p_story:null});
    check('moderator article groups include actual pending comment',!grouped.error&&grouped.data.items.some(a=>a.storyId===storyIds.public&&a.pending>=1&&a.total>=a.pending));
    const blockedGroups=await reader.rpc('staff_read_comment_article_groups',{p_status:'all',p_search:'',p_page:0,p_story:null});
    check('reader cannot query staff comment article groups',!!blockedGroups.error);
    await page.goto(appOrigin+'/newsroom/comments',{waitUntil:'domcontentloaded',timeout:20000});
    await page.getByRole('region',{name:'Articles with comments',exact:true}).waitFor({state:'visible'});
    const articleLink=page.locator('a[href*="storyId='+storyIds.public+'"][href*="view=article"]').first();
    await articleLink.click();await page.waitForURL(url=>url.searchParams.get('storyId')===storyIds.public);
    await page.getByRole('region',{name:'Published article preview',exact:true}).getByRole('heading',{name:'CT15 public story',exact:true}).waitFor({state:'visible'});
    check('article preview excludes unpublished revision',await page.getByRole('region',{name:'Published article preview',exact:true}).getByText('CT15 unpublished revision',{exact:true}).count()===0);
    check('article grouped navigation opens selected article comments',true);

    const modPost=(url,data)=>context.request.post(url,{headers:{Origin:appOrigin},data});
    const queue=await context.request.get(moderation+'?status=pending&storyId='+storyIds.public);
    check('moderator queue includes submitted pending comment',queue.status()===200&&(await queue.json()).items.some(c=>c.id===submittedCommentId&&c.canModerate));
    const detail=await context.request.get(moderation+'?commentId='+submittedCommentId);
    check('moderator actual comment detail',detail.status()===200);
    const pending=(await detail.json()).comment;
    const approve={commentId:submittedCommentId,revision:pending.revision,action:'approve',reason:'CT15 independent moderator approval',commandId:randomUUID()};
    const approved=await modPost(moderation,approve);
    check('moderator approves reader comment (HTTP '+approved.status()+')',approved.status()===200);
    const approvedDetail=await approved.json();
    check('approval records attributed audit event',approvedDetail.comment.status==='published'&&approvedDetail.history.some(e=>e.action==='approve'&&e.byMe===true));
    const publicComments=appOrigin+'/api/stories/'+storyIds.public+'/comments';
    const thread=await context.request.get(publicComments);
    check('approved reader comment appears in public thread',thread.status()===200&&(await thread.json()).comments.some(c=>c.id===submittedCommentId));
    const reportQueue=await context.request.get(reports+'?status=open&storyId='+storyIds.public);
    check('moderator queue includes reader report',reportQueue.status()===200&&(await reportQueue.json()).items.some(r=>r.id===submittedReportId&&r.canResolve));
    const reportDetail=await context.request.get(reports+'?reportId='+submittedReportId);
    check('moderator actual report detail',reportDetail.status()===200);
    const open=(await reportDetail.json()).report;
    check('staff report projection excludes reporter identity',!('reporterId' in open)&&!('reviewedBy' in open));
    const reviewed=await modPost(reports,{reportId:submittedReportId,revision:open.revision,commentRevision:open.commentRevision,target:'reviewed',reason:'CT15 moderator investigating report',actionEventId:null,commandId:randomUUID()});
    check('moderator reviews report (HTTP '+reviewed.status()+')',reviewed.status()===200);
    const reviewState=(await reviewed.json()).report;
    check('report enters reviewed state',reviewState.status==='reviewed');
    const hidden=await modPost(moderation,{commentId:reportTargetId,revision:reviewState.commentRevision,action:'hide',reason:'CT15 audited hide of reported comment',commandId:randomUUID()});
    check('moderator hides reported comment (HTTP '+hidden.status()+')',hidden.status()===200);
    const hiddenDetail=await hidden.json();
    const event=hiddenDetail.history.find(e=>e.action==='hide'&&e.byMe===true);
    check('hide creates attributed moderation audit',hiddenDetail.comment.status==='hidden'&&!!event);
    const command={reportId:submittedReportId,revision:reviewState.revision,commentRevision:hiddenDetail.comment.revision,target:'actioned',reason:'CT15 report resolved by verified hide',actionEventId:event.id,commandId:randomUUID()};
    check('stale report resolution denied',(await modPost(reports,{...command,commentRevision:reviewState.commentRevision,commandId:randomUUID()})).status()===409);
    const resolvedReport=await modPost(reports,command);
    check('moderator resolves report with audited action (HTTP '+resolvedReport.status()+')',resolvedReport.status()===200);
    const resolution=await resolvedReport.json();
    check('resolution links exact hide event',resolution.report.status==='actioned'&&resolution.report.actionEventId===event.id&&resolution.history.some(e=>e.actionEventId===event.id&&e.byMe));
    const finalThread=await context.request.get(publicComments);
    const finalComments=(await finalThread.json()).comments;
    check('hidden target removed from public thread without removing approved comment',finalThread.status()===200&&!finalComments.some(c=>c.id===reportTargetId)&&finalComments.some(c=>c.id===submittedCommentId));
    const finalOwn=await reader.rpc('reader_list_own_reports',{p_page:0});
    check('reporter real JWT sees final actioned status',!finalOwn.error&&finalOwn.data.items.some(r=>r.id===submittedReportId&&r.status==='actioned'));
    const otherOwn=await legacyUser.rpc('reader_list_own_reports',{p_page:0});
    check('other reader cannot see report receipt',!otherOwn.error&&!otherOwn.data.items.some(r=>r.id===submittedReportId));
   }
   if(role==='reader'){
    await page.goto(appOrigin+'/account/profile',{waitUntil:'domcontentloaded',timeout:20000});
    await page.locator('#account-main').waitFor({state:'visible'});
    check('reader profile page accessible',new URL(page.url()).pathname==='/account/profile');
    await page.setViewportSize({width:390,height:844});
    await page.screenshot({path:resolve(output,'reader-profile-mobile.png'),fullPage:true,timeout:10000,animations:'disabled'});
   }
   if(!['reader','legacy'].includes(role)){
    const landing=['owner','editor'].includes(role)?'/newsroom/stories':'/newsroom/contributor';
    for(const width of [390,768]){
     await page.setViewportSize({width,height:844});
     await page.goto(appOrigin+landing,{waitUntil:'load',timeout:20000});
     await page.locator('#newsroom-main').waitFor({state:'visible'});
     const metrics=await page.evaluate(()=>{
       const main=document.getElementById('newsroom-main'),nav=document.querySelector('aside nav');
       return {width:window.innerWidth,root:document.documentElement.scrollWidth,mainWidth:main?.clientWidth,mainScroll:main?.scrollWidth,navWidth:nav?.clientWidth,navScroll:nav?.scrollWidth,active:nav?.querySelectorAll('[aria-current=page]').length};
     });
     check(role+' '+width+'px responsive shell and scoped nav',metrics.root<=width+1&&metrics.mainWidth>=width-2&&metrics.mainScroll<=metrics.mainWidth+1&&metrics.navWidth<=width&&metrics.active===1);
     await page.locator('a[href="#newsroom-main"]').focus();
     await page.keyboard.press('Enter');
     check(role+' '+width+'px keyboard skip link focuses content',await page.locator('#newsroom-main').evaluate(el=>document.activeElement===el));
     await page.screenshot({path:resolve(output,role+'-'+width+'-responsive.png'),fullPage:true,timeout:10000,animations:'disabled'});
     if(role==='owner'&&width===390){
      const sort=page.getByRole('combobox',{name:'Sort by',exact:true});
      check('story sort options have visible labels',await sort.locator('option').evaluateAll(options=>options.length===4&&options.every(o=>!!o.textContent?.trim())));
      await sort.selectOption('headline_asc');
      await page.waitForURL(url=>url.searchParams.get('sort')==='headline_asc');
      await page.locator('tbody tr').first().getByRole('link',{name:'CT15 assigned story',exact:true}).waitFor({state:'visible'});
      check('mobile story sort changes actual ordering',true);
      await page.getByRole('combobox',{name:'Status',exact:true}).selectOption('published');
      await page.waitForURL(url=>url.searchParams.get('status')==='published');
      await page.locator('tbody tr').first().getByRole('link',{name:'CT15 premium story',exact:true}).waitFor({state:'visible'});
      check('mobile status filter returns published stories only',await page.locator('tbody tr').count()===3);
      await page.getByRole('button',{name:'Clear filters',exact:true}).click();
      await page.waitForURL(url=>url.pathname==='/newsroom/stories'&&!url.search);
      await page.getByRole('link',{name:'CT15 assigned story',exact:true}).waitFor({state:'visible'});
      check('mobile clear filters restores full list',await page.locator('tbody tr').count()===5);
      const views=page.getByRole('navigation',{name:'Story views'});
      await views.getByRole('link',{name:'Cards',exact:true}).click();
      await page.waitForURL(url=>url.searchParams.get('view')==='cards');
      const cards=page.locator('[data-story-cards]');
      await cards.locator('article').first().waitFor({state:'visible'});
      check('CT45 cards show the same five authorized stories',await cards.locator('article').count()===5);
      await page.getByRole('combobox',{name:'Status',exact:true}).selectOption('published');
      await page.waitForURL(url=>url.searchParams.get('view')==='cards'&&url.searchParams.get('status')==='published');
      await page.waitForFunction(()=>document.querySelectorAll('[data-story-cards] article').length===3);
      check('CT45 card view keeps server status filter',true);
      await page.getByRole('button',{name:'Clear filters',exact:true}).click();
      await page.waitForURL(url=>url.searchParams.get('view')==='cards'&&!url.searchParams.has('status'));
      await page.waitForFunction(()=>document.querySelectorAll('[data-story-cards] article').length===5);
      check('CT45 clear filters keeps cards view',true);
      await views.getByRole('link',{name:'List',exact:true}).click();
      await page.waitForURL(url=>!url.searchParams.has('view'));
      await page.locator('tbody tr').first().waitFor({state:'visible'});
      const filterPanel=page.locator('#story-advanced-filters');
      if(await filterPanel.isHidden())await page.getByRole('button',{name:'Filters',exact:true}).click();
      await filterPanel.waitFor({state:'visible'});
      const typeFilter=page.getByRole('combobox',{name:'Story type',exact:true});
      check('story type filter exposes 28 choices plus all',await typeFilter.locator('option').count()===29);
      await typeFilter.selectOption('analysis');await page.waitForURL(url=>url.searchParams.get('storyType')==='analysis');
      await page.getByRole('link',{name:'CT15 assigned story',exact:true}).waitFor({state:'visible'});
      await page.waitForFunction(()=>document.querySelectorAll('tbody tr').length===1);
      check('story type filter returns actual matching row',await page.locator('tbody tr').count()===1&&await page.locator('tbody tr').getByText('Analysis',{exact:true}).count()===1);
      await page.getByRole('button',{name:'Clear filters',exact:true}).click();await page.waitForURL(url=>url.pathname==='/newsroom/stories'&&!url.search);
      await page.goto(appOrigin+'/newsroom/team',{waitUntil:'load',timeout:20000});
      const nav=page.locator('aside nav');
      await page.waitForFunction(()=>{const n=document.querySelector('aside nav'),a=n?.querySelector('[aria-current=page]');if(!n||!a)return false;const b=n.getBoundingClientRect(),r=a.getBoundingClientRect();return r.left>=b.left-1&&r.right<=b.right+1;});
      check('mobile active team tab scrolls into view',await nav.locator('[aria-current=page]').count()===1);
      await page.screenshot({path:resolve(output,'owner-390-team-active.png'),fullPage:true,timeout:10000,animations:'disabled'});
     }
    }
    await page.setViewportSize({width:1440,height:900});
   }
   // Page-level audit is independent of individual route failures, but all
   // failed assertions remain release-visible. No mutation through audited pages.
   const audits=role==='owner'?['/newsroom','/newsroom/team','/newsroom/media','/newsroom/authors','/newsroom/page-editor','/newsroom/comments','/newsroom/reports','/newsroom/reviews','/newsroom/schedule','/newsroom/polls','/newsroom/profile','/newsroom/privacy']:
     role==='reader'?['/account','/account/saved','/account/comments','/account/reports','/account/notifications','/account/newsletters','/account/subscription','/account/profile','/account/security']:[];
   for(const path of audits)for(const width of [390,1440]){
    const key=path.split('/').filter(Boolean).join('-')+'-'+width;
    try{
     await page.setViewportSize({width,height:900});
     const errors=[];const onError=e=>errors.push(redact(e.message).slice(0,200));page.on('pageerror',onError);
     let metrics;
     try{
      const response=await page.goto(appOrigin+path,{waitUntil:'load',timeout:25000});
      const main=page.locator(role==='owner'?'#newsroom-main':'#account-main');
      await main.waitFor({state:'visible',timeout:10000});
      if(path==='/newsroom/team'){
       await page.locator('#ct-team-directory[aria-busy="false"]').waitFor({timeout:15000});
       await page.getByRole('region',{name:'Team members',exact:true}).waitFor({state:'visible',timeout:5000});
       check('owner settled team directory '+width+'px',await page.locator('#ct-team-directory section[aria-label="Team members"] li button').count()===5);
      }
      if(path==='/newsroom/media'){
       await page.locator('#ct-media-library[aria-busy="false"]').waitFor({timeout:15000});
       check('owner settled media library '+width+'px',await page.locator('#ct-media-library [role=alert]').count()===0);
      }
      await page.waitForFunction(()=>document.documentElement.lang===document.querySelector('[lang]:not(html)')?.getAttribute('lang'),{},{timeout:5000}).catch(()=>{});
      metrics=await page.evaluate(()=>{
       const m=document.querySelector('main');
       const visible=el=>!!(el.offsetWidth||el.offsetHeight||el.getClientRects().length);
       return {root:document.documentElement.scrollWidth,viewport:innerWidth,main:m?.clientWidth,scroll:m?.scrollWidth,mains:document.querySelectorAll('main').length,headings:[...document.querySelectorAll('h1')].filter(visible).length,mainHeadings:[...(m?.querySelectorAll('h1')??[])].filter(visible).length,lang:document.documentElement.lang,alerts:[...(m?.querySelectorAll('[role=alert]')??[])].filter(visible).map(a=>a.textContent?.slice(0,160))};
      });
      const ok=response?.status()===200&&new URL(page.url()).pathname===path&&metrics.root<=width+1&&metrics.scroll<=metrics.main+1&&metrics.mains===1&&metrics.headings===1&&metrics.mainHeadings===1&&metrics.lang===(role==='reader'?'es':'en')&&errors.length===0&&metrics.alerts.length===0;
      report.pageAudits??=[];report.pageAudits.push({role,path,width,status:response?.status(),metrics,errors,ok});checkpoint();
      await page.screenshot({path:resolve(output,key+'-audit.png'),fullPage:true,timeout:10000,animations:'disabled'});
      if(!ok) console.log('PAGE AUDIT METRICS',JSON.stringify({role,path,width,status:response?.status(),root:metrics.root,scroll:metrics.scroll,main:metrics.main,mains:metrics.mains,headings:metrics.headings,mainHeadings:metrics.mainHeadings,lang:metrics.lang,alertCount:metrics.alerts.length,errorCount:errors.length}));
      check(role+' page audit '+path+' '+width+'px',ok);
      if(role==='owner'&&path==='/newsroom'){
       const gridLayout=await page.evaluate(()=>['counter','widget'].map(kind=>{
        const el=document.querySelector('[data-dashboard-'+kind+'-grid]');
        if(!el)return null;
        const box=el.getBoundingClientRect(),style=getComputedStyle(el),gap=parseFloat(style.columnGap),minimum=kind==='counter'?145:290,maximum=kind==='counter'?4:3;
        const expected=Math.min(maximum,Math.max(1,Math.floor((box.width+gap+0.5)/(minimum+gap))));
        const children=[...el.children].map(child=>child.getBoundingClientRect());
        return {kind,width:box.width,columns:style.gridTemplateColumns.trim().split(/\s+/).length,expected,count:children.length,contained:children.every(r=>r.left>=box.left-1&&r.right<=box.right+1),separated:children.every((r,i)=>children.slice(i+1).every(s=>r.right<=s.left+1||s.right<=r.left+1||r.bottom<=s.top+1||s.bottom<=r.top+1))};
       }));
       for(const [i,result] of gridLayout.entries()){
        const ok=!!result&&result.columns===result.expected&&result.count===(i===0?8:6)&&result.contained&&result.separated;
        if(!ok)console.log('CT21-F grid geometry',JSON.stringify(result));
        check('CT21-F '+(i===0?'counter':'widget')+' columns fit content without overlap at '+width+'px',ok);
       }
      }
      if(path==='/newsroom'&&width===1440){
       const main=page.locator('#newsroom-main'),nav=page.locator('.ct-newsroom-nav'),rail=page.locator('.ct-newsroom-utility');
       await page.setViewportSize({width:1440,height:560});
       const boxes=await page.evaluate(()=>{const shell=document.querySelector('.ct-newsroom-shell'),body=document.querySelector('.ct-newsroom-body'),nav=document.querySelector('.ct-newsroom-nav'),rail=document.querySelector('.ct-newsroom-utility'),account=nav?.lastElementChild;return {shellHeight:shell?.getBoundingClientRect().height,bodyBottom:body?.getBoundingClientRect().bottom,navBottom:nav?.getBoundingClientRect().bottom,railBottom:rail?.getBoundingClientRect().bottom,accountBottom:account?.getBoundingClientRect().bottom,railOverflow:getComputedStyle(rail).overflowY};});
       check('CT21 fixed viewport and full-height sidebars',Math.abs(boxes.shellHeight-560)<=2&&Math.abs(boxes.navBottom-boxes.bodyBottom)<=2&&Math.abs(boxes.railBottom-boxes.bodyBottom)<=2&&Math.abs(boxes.accountBottom-boxes.bodyBottom)<=2&&boxes.railOverflow==='hidden');
       await main.hover({position:{x:Math.floor((await main.boundingBox()).width/2),y:100}});await page.mouse.wheel(0,480);
       await page.waitForFunction(()=>document.getElementById('newsroom-main').scrollTop>0);
       const after=await main.evaluate(el=>el.scrollTop);
       await rail.hover({position:{x:20,y:100}});await page.mouse.wheel(0,480);
       await page.waitForTimeout(200);
       check('CT21 wheel over dashboard scrolls content only; utility rail stays fixed',await main.evaluate(el=>el.scrollTop)===after&&await rail.evaluate(el=>el.scrollTop)===0&&await nav.evaluate(el=>el.getBoundingClientRect().bottom)===boxes.navBottom&&await page.evaluate(()=>window.scrollY)===0);
       await page.setViewportSize({width:1440,height:900});
       const layout=await page.evaluate(()=>{const content=document.querySelector('.ct-newsroom-content'),main=content?.querySelector('main'),nav=document.querySelector('.ct-newsroom-nav'),utility=document.querySelector('.ct-newsroom-utility'),navigation=nav?.querySelector('nav'),group=navigation?.querySelector('[data-nav-group="navigate"]'),admin=navigation?.querySelector('[data-nav-group="admin"]'),more=navigation?.querySelector('[data-nav-group="more"]');const rect=e=>e?.getBoundingClientRect();const profile=nav?.querySelector('[data-sidebar-profile] button');return {contentLeft:rect(content)?.left,mainLeft:rect(main)?.left,mainBottom:rect(main)?.bottom,hasFooter:!!content?.querySelector(':scope > footer'),navLeft:rect(nav)?.left,navRight:rect(nav)?.right,navBottom:rect(nav)?.bottom,railBottom:rect(utility)?.bottom,groupTop:rect(group)?.top,navTop:rect(navigation)?.top,adminTop:rect(admin)?.top,navigateBottom:rect(group)?.bottom,moreBottom:rect(more)?.bottom,navListBottom:rect(navigation)?.bottom,morePadding:parseFloat(getComputedStyle(more).paddingTop),profileLeft:rect(profile)?.left,profileRight:rect(profile)?.right,profileBottom:rect(profile)?.bottom,profileRadius:parseFloat(getComputedStyle(profile).borderRadius),hasChevron:!!profile?.querySelector('[data-solar-icon="alt-arrow-down-linear"]'),hasHamburger:!!profile?.querySelector('[data-solar-icon="hamburger-menu-linear"], .lucide-menu'),hasChat:!!utility?.querySelector('a[href="/newsroom/messages"] img[src^="data:image/png;base64,"]'),hasActivity:!!utility?.querySelector('a[href="/newsroom/notifications"] img[src="/icons/activity-inbox.png"]'),hasMessagesLink:!!utility?.querySelector('a[href="/newsroom/messages"]')};});
       check('CT21-D main fills content to bottom with no info footer',!layout.hasFooter&&Math.abs(layout.mainLeft-layout.contentLeft)<=2&&Math.abs(layout.contentLeft-layout.navRight)<=2&&Math.abs(layout.mainBottom-layout.navBottom)<=2&&Math.abs(layout.mainBottom-layout.railBottom)<=2);
       const floatingProfile=layout.profileLeft-layout.navLeft>=8&&layout.navRight-layout.profileRight>=8&&layout.navBottom-layout.profileBottom>=8&&layout.profileRadius>=8&&layout.hasChevron&&!layout.hasHamburger;
       if(!floatingProfile)console.log('CT21-D profile geometry',JSON.stringify({leftInset:layout.profileLeft-layout.navLeft,rightInset:layout.navRight-layout.profileRight,bottomInset:layout.navBottom-layout.profileBottom,radius:layout.profileRadius,chevron:layout.hasChevron,hamburger:layout.hasHamburger}));
       check('CT21-D inset floating profile card with chevron and no hamburger',floatingProfile);
       const iconInk=await page.evaluate(()=>Array.from(document.querySelectorAll('.ct-newsroom-nav nav a svg[data-solar-icon]')).map(svg=>{const stroke=svg.querySelector('[stroke-width]');return {name:svg.getAttribute('data-solar-icon'),width:svg.getBoundingClientRect().width,weight:stroke?parseFloat(getComputedStyle(stroke).strokeWidth):0,dash:stroke?getComputedStyle(stroke).strokeDasharray:null};}));
       check('CT38 sidebar Solar Linear icons have solid medium-weight strokes',iconInk.length>0&&iconInk.every(i=>i.width>=15&&i.weight===2.25&&i.dash==='none'));
       check('CT21-D extra padding above More navigation group',layout.morePadding>=12);
       check('CT21-B navigate at top and lower groups pinned above account',layout.groupTop-layout.navTop<=10&&layout.adminTop>=layout.navigateBottom&&Math.abs(layout.navListBottom-layout.moreBottom)<=12);
       check('CT42 utility rail displays the correct artwork for the active inbox route',layout.hasMessagesLink?layout.hasChat:layout.hasActivity);
       check('CT23 dashboard has no visible header or mode switcher',await page.getByRole('navigation',{name:'Dashboard mode'}).count()===0&&await page.locator('#newsroom-main h1').evaluate(el=>el.classList.contains('sr-only')));
       check('CT23 dashboard has no extra details disclosure',await page.getByText('More dashboard details',{exact:true}).count()===0);
       const settings=page.getByRole('button',{name:'Profile settings',exact:true});
       await settings.click();check('CT21 settings opens mini menu without navigation',await page.getByRole('link',{name:'Profile and preferences',exact:true}).isVisible()&&new URL(page.url()).pathname==='/newsroom');
       const pop=page.locator('[data-newsroom-utility-menu]');await pop.waitFor({state:'visible'});
       const menuBounds=await settings.evaluate(trigger=>{const anchor=trigger.getBoundingClientRect(),menu=document.querySelector('[data-newsroom-utility-menu]').getBoundingClientRect();return {bottom:anchor.bottom,top:menu.top,right:menu.right,left:menu.left,anchorRight:anchor.right,width:window.innerWidth};});
       check('CT34 utility menu anchors to its own trigger with bounded gap and viewport fit',menuBounds.top>=menuBounds.bottom-2&&menuBounds.top<=menuBounds.bottom+12&&Math.abs(menuBounds.right-menuBounds.anchorRight)<=12&&menuBounds.left>=0&&menuBounds.right<=menuBounds.width);
       await page.keyboard.press('Escape');await pop.waitFor({state:'hidden'});
       const bell=page.getByRole('button',{name:'Notifications',exact:true});
       const [settingsRect,bellRect]=await Promise.all([settings.boundingBox(),bell.boundingBox()]);
       const adjacent=!!settingsRect&&!!bellRect&&Math.abs(settingsRect.y-bellRect.y)<=2&&bellRect.x>=settingsRect.x+settingsRect.width-1&&bellRect.x-settingsRect.x-settingsRect.width<=12;
       check('CT21-B settings and notifications adjacent',adjacent);
       await main.evaluate(el=>el.scrollTop=0);
       const usersCard=page.locator('[data-dashboard-counter="users"]');
       check('CT21 owner dashboard renders genuine verified-user count and monthly acquisition',await usersCard.locator('[data-counter-value]').innerText()!=='—'&&/new this month/.test(await usersCard.innerText()));
       const azure=page.getByRole('region',{name:'Azure usage',exact:true});
       const donut=azure.locator('[data-azure-donut]');await donut.waitFor({state:'visible'});const budget=await donut.evaluate(el=>{const label=el.getAttribute('aria-label')??'',arc=el.querySelector('[data-azure-donut-progress]');return {percent:Number(label.split('%')[0]),arc:!!arc,rounded:arc?.getAttribute('stroke-linecap')==='round'};});
       check('CT30 Azure budget donut correctly represents zero or positive usage',Number.isFinite(budget.percent)&&budget.percent>=0&&(budget.percent===0?!budget.arc||budget.rounded:budget.arc&&budget.rounded));
       await azure.getByRole('button',{name:'Weekly',exact:true}).click();
       check('CT30 Azure weekly chart uses authorized ledger history',await azure.getByRole('img',{name:/^Usage history\./}).count()===1);
       await azure.getByRole('button',{name:'Previous week',exact:true}).click();
       check('CT33 prior week navigation enables return arrow',await azure.getByRole('button',{name:'Next week',exact:true}).isEnabled());
       await azure.getByRole('button',{name:'Next week',exact:true}).click();
       await azure.getByRole('button',{name:'Monthly',exact:true}).click();
       check('CT30 Azure monthly chart uses authorized ledger history',await azure.getByRole('img',{name:/^Usage history\./}).count()===1);
       await azure.getByRole('button',{name:'Budget',exact:true}).click();
       check('CT30 dashboard includes My Stories and calendar',await page.locator('[data-my-stories]').isVisible()&&await page.locator('[data-dashboard-calendar]').isVisible());
       const artwork=page.locator('[data-counter-artwork="default"]');
       await artwork.evaluateAll(els=>Promise.all(els.map(el=>el.decode())));
       check('CT21-D eight supplied counter illustrations load',await artwork.count()===8&&await artwork.evaluateAll(els=>els.every(el=>el.complete&&el.naturalWidth===80&&el.naturalHeight===80)));
       const counterLayout=await page.locator('[data-dashboard-counter="weeklyStories"]').evaluate(el=>{const title=el.querySelector('[data-counter-label]').getBoundingClientRect(),comparison=el.querySelector('[data-counter-comparison]').getBoundingClientRect(),value=el.querySelector('[data-counter-value]').getBoundingClientRect(),image=el.querySelector('[data-counter-artwork]').getBoundingClientRect();const card=el.getBoundingClientRect(),style=getComputedStyle(el);return title.top<comparison.top&&comparison.top<value.top&&Math.abs(image.right-card.right-2)<=2&&Math.abs(image.bottom-card.bottom-2)<=2&&image.width<=60&&card.height<116&&style.overflow==='hidden'&&parseInt(getComputedStyle(el.querySelector('[data-counter-value]').parentElement).zIndex,10)>0;});
       check('CT23 counter uses shorter card with foreground number and clipped lower-right artwork',counterLayout);
       const upload=page.getByRole('button',{name:/^Upload PNG for /}).first(),card=upload.locator('../..');
       const png=await page.evaluate(()=>{const c=document.createElement('canvas');c.width=16;c.height=16;const ctx=c.getContext('2d');ctx.fillStyle='#15975c';ctx.fillRect(0,0,16,16);return c.toDataURL('image/png').split(',')[1];});
       await card.locator('input[type=file]').setInputFiles({name:'test-counter.png',mimeType:'image/png',buffer:Buffer.from(png,'base64')});
       await card.locator('[data-counter-artwork="custom"]').waitFor({state:'visible'});
       await page.reload({waitUntil:'load'});await card.locator('[data-counter-artwork="custom"]').waitFor({state:'visible'});
       check('CT21 custom counter PNG survives same-browser refresh',true);
       await card.getByRole('button',{name:/^Reset icon for /}).click();
       await card.locator('[data-counter-artwork="custom"]').waitFor({state:'hidden'});
       check('CT21-D reset restores supplied illustration',await card.locator('[data-counter-artwork="default"]').isVisible());
      }
      if(role==='owner'&&path==='/newsroom/stories'&&width===1440){
       const scope=page.getByRole('navigation',{name:'Stories workspace'});
       const team=scope.getByRole('button',{name:'Team',exact:true}),personal=scope.getByRole('button',{name:'Personal',exact:true});
       check('CT23 Stories team view selected by default',await team.getAttribute('aria-pressed')==='true');
       await personal.click();await page.waitForURL(url=>url.searchParams.get('mode')==='personal');
       await page.waitForFunction(()=>document.querySelector('[aria-label="Stories workspace"] button[aria-label="Personal"]')?.getAttribute('aria-pressed')==='true');
       check('CT23 Stories personal scope selectable',await personal.getAttribute('aria-pressed')==='true');
       await team.click();await page.waitForURL(url=>!url.searchParams.has('mode'));
       await page.waitForFunction(()=>document.querySelector('[aria-label="Stories workspace"] button[aria-label="Team"]')?.getAttribute('aria-pressed')==='true');
       check('CT23 Stories team scope restored',await team.getAttribute('aria-pressed')==='true');
      }
      if(path==='/newsroom/team'&&width===390){
       const tabs=page.locator('[data-team-tab]');
       check('team starts in members tab',await page.locator('[data-team-tab="members"]').getAttribute('aria-pressed')==='true'&&await page.locator('#ct-team-members').isVisible());
       check('all five owner team sections reachable',await tabs.count()===5);
       for(const key of ['invitations','bylines','presets','audit','members']){
        const tab=page.locator('[data-team-tab="'+key+'"]');await tab.focus();await page.keyboard.press('Enter');
        check('team tab '+key+' opens by keyboard',await tab.getAttribute('aria-pressed')==='true'&&await page.locator('#ct-team-'+key).isVisible());
        check('team tab '+key+' exclusive panel',await page.locator('[id^="ct-team-"]').evaluateAll((els,k)=>els.filter(e=>['ct-team-members','ct-team-invitations','ct-team-bylines','ct-team-presets','ct-team-audit'].includes(e.id)&&!e.hidden).map(e=>e.id).join(',')==='ct-team-'+k,key));
       }
      }
      if(path==='/newsroom/page-editor'&&width===390){
       const sections=page.locator('details[data-front-page-section]');
       check('all six homepage sections initially compact',await sections.count()===6&&await sections.evaluateAll(els=>els.every(el=>!el.open)));
       const main=page.locator('#newsroom-main');
       const compactHeight=await main.evaluate(el=>el.scrollHeight);
       check('collapsed page editor is under 2500 CSS pixels',compactHeight<2500);
       const section=sections.first(),summary=section.locator('summary');
       await summary.focus();await page.keyboard.press('Enter');
       check('homepage section opens with keyboard',await section.evaluate(el=>el.open));
       check('opening section exposes actual placement controls',await section.getByRole('button',{name:/assign story/i}).first().isVisible());
       await summary.focus();await page.keyboard.press('Space');
       check('homepage section collapses and preserves compact layout',!(await section.evaluate(el=>el.open))&&await main.evaluate(el=>el.scrollHeight)<=compactHeight+2);
       const actions=page.getByRole('button',{name:'Actions',exact:true});
       await actions.click();await page.keyboard.press('Escape');
       check('page editor actions Escape restores focus',await actions.getAttribute('aria-expanded')==='false'&&await actions.evaluate(el=>document.activeElement===el));
       await actions.click();await page.getByRole('button',{name:'Layout History',exact:true}).click();
       const dialog=page.getByRole('dialog',{name:'Layout History'});
       await dialog.waitFor({state:'visible'});
       check('history uses accessible modal and focuses inside',await dialog.evaluate(el=>el.contains(document.activeElement)));
       await page.keyboard.press('Escape');await dialog.waitFor({state:'hidden'});
       // Radix FocusScope schedules unmount autofocus on the next task.
       // Wait for actual restored focus, not merely hidden dialog.
       await page.waitForFunction(()=>document.activeElement?.id==='page-editor-actions',undefined,{timeout:3000});
       check('history Escape returns focus to Actions',await actions.evaluate(el=>document.activeElement===el));
       await actions.click();await page.getByRole('button',{name:'Layout History',exact:true}).click();
       await dialog.waitFor({state:'visible'});
       await page.keyboard.press('Tab');
       check('history traps forward keyboard focus',await dialog.evaluate(el=>el.contains(document.activeElement)));
       await page.keyboard.press('Shift+Tab');
       check('history traps reverse keyboard focus',await dialog.evaluate(el=>el.contains(document.activeElement)));
       await dialog.getByRole('button',{name:'Close',exact:true}).click();
       await dialog.waitFor({state:'hidden'});
       await page.waitForFunction(()=>document.activeElement?.id==='page-editor-actions',undefined,{timeout:3000});
       check('history Close restores trigger focus',true);
       await page.screenshot({path:resolve(output,'newsroom-page-editor-390-compact.png'),fullPage:true,timeout:10000,animations:'disabled'});
      }
      if(path==='/newsroom/schedule'&&width===390){
       const month=page.getByRole('region',{name:'Monthly calendar',exact:true});
       await month.focus();check('monthly calendar scroll region keyboard focusable',await month.evaluate(el=>document.activeElement===el));
       const controls=page.getByRole('form',{name:'Calendar controls',exact:true});
       const original=new URL(page.url());
       await controls.getByRole('combobox',{name:'View',exact:true}).selectOption('agenda');
       await Promise.all([page.waitForURL(url=>url.searchParams.get('view')==='agenda'),controls.getByRole('button',{name:'Apply',exact:true}).click()]);
       const current=new URL(page.url());
       check('agenda submission preserves calendar scope and month', ['month','zone','mode','filter'].every(k=>current.searchParams.has(k)&&(!original.searchParams.has(k)||current.searchParams.get(k)===original.searchParams.get(k))));
       check('mobile calendar agenda switch keeps same calendar route',new URL(page.url()).pathname===path&&await month.count()===0);
       await page.screenshot({path:resolve(output,'newsroom-schedule-390-agenda.png'),fullPage:true,timeout:10000,animations:'disabled'});
      }
     }finally{page.off('pageerror',onError);}
    }catch(e){
     const error=redact(e instanceof Error?e.message:String(e)).slice(0,500);
     report.roleErrors.push({role,path,width,error});console.log('PAGE AUDIT FAILURE '+key+' '+error);checkpoint();
    }
   }
   await page.setViewportSize({width:1440,height:900});
   if(role==='reader'){
    await page.goto(appOrigin+'/es',{waitUntil:'load',timeout:20000});
    const account=page.locator('header').getByRole('button',{name:/cuenta/i}).first();
    await account.click();
    check('reader account menu reports expanded state',await account.getAttribute('aria-expanded')==='true');
    await page.keyboard.press('Escape');
    check('reader account menu Escape restores focus',await account.getAttribute('aria-expanded')==='false'&&await account.evaluate(el=>document.activeElement===el));
    await account.press('Enter');
    check('reader keyboard opens account disclosure',await account.getAttribute('aria-expanded')==='true');
    const signOut=page.locator('header').getByRole('button',{name:/cerrar sesi[oó]n/i}).first();
    const [logout]=await Promise.all([
      page.waitForResponse(r=>new URL(r.url()).origin===apiOrigin&&new URL(r.url()).pathname==='/auth/v1/logout'&&r.request().method()==='POST',{timeout:15000}),
      signOut.click()
    ]);
    check('reader public menu real Auth logout succeeds',logout.ok());
    await page.waitForURL(url=>url.pathname==='/es',{timeout:15000});
    const after=await context.request.get(appOrigin+'/api/account/profile');
    check('reader public logout clears session',after.status()===403);
   }
   if(role==='owner'){
    await page.goto(appOrigin+'/newsroom',{waitUntil:'load',timeout:20000});
    await page.getByRole('button',{name:/account menu/i}).click();
    const signOut=page.locator('aside').getByRole('button',{name:/sign out|log out/i}).first();
    const [logout]=await Promise.all([
      page.waitForResponse(r=>new URL(r.url()).origin===apiOrigin&&new URL(r.url()).pathname==='/auth/v1/logout'&&r.request().method()==='POST',{timeout:15000}),
      signOut.click()
    ]);
    check('owner real Auth logout request successful (HTTP '+logout.status()+')',logout.ok());
    await page.waitForURL(url=>['/','/en','/es'].includes(url.pathname),{timeout:15000});
    const after=await context.request.get(appOrigin+'/api/account/profile');
    check('owner cookie profile API denied after logout (HTTP '+after.status()+')',after.status()===403);
    await page.goto(appOrigin+'/account',{waitUntil:'domcontentloaded',timeout:20000});
    await page.waitForURL(url=>url.pathname.endsWith('/auth/sign-in'),{timeout:15000});
    check('owner actual sign-out invalidates browser session',true);
   }
   check(role+' no uncaught browser errors',runtime.length===0);
  }catch(e){
   const error=redact(e instanceof Error?e.message:String(e)).slice(0,700);
   report.roleErrors.push({role,error});console.log('ROLE FAILURE '+role+' '+error);checkpoint();
   // Synthetic page only; avoid login screenshots (password fields), traces,
   // cookies, request bodies or session credentials.
   if(page&&!page.isClosed()&&new URL(page.url()).origin===appOrigin&&!new URL(page.url()).pathname.includes('/auth/')){
    await page.screenshot({path:resolve(output,role+'-failure.png'),fullPage:true,timeout:5000,animations:'disabled'}).catch(()=>{});
    const diagnostic=await page.locator('main').evaluate(el=>({heading:el.querySelector('h1')?.textContent??null,alerts:[...el.querySelectorAll('[role=alert]')].map(a=>a.textContent),buttons:[...el.querySelectorAll('button[type=submit]')].map(b=>({label:b.textContent,disabled:b.disabled}))})).catch(()=>null);
    if(diagnostic)console.log('ROLE DIAGNOSTIC '+role+' '+redact(JSON.stringify(diagnostic)).slice(0,1000));
   }
   // Keep independent roles running; the overall workflow still fails.
  }finally{await context.close();}
 }
 assert.equal(report.roleErrors.length,0,'One or more authenticated role scenarios failed; inspect roleErrors');
 // Publish only after all earlier reader/draft isolation assertions finish.
 // No cron, provider dispatch or hosted write; a fresh real editor session.
 mark('isolated final editorial publication');
 const publicationContext=await browser.newContext({viewport:{width:1440,height:900},serviceWorkers:'block'});
 try{
  await publicationContext.route('**/*',route=>{
   const req=route.request(),url=new URL(req.url()),method=req.method();
   if(url.origin===appOrigin&&['GET','HEAD'].includes(method))return route.continue();
   if(url.origin===apiOrigin&&(method==='OPTIONS'||(['GET','HEAD'].includes(method)&&url.pathname.startsWith('/auth/v1/'))||method==='POST'&&url.pathname==='/auth/v1/token'))return route.continue();
   return route.abort();
  });
  const publicationPage=await publicationContext.newPage();
  await publicationPage.goto(appOrigin+'/en/auth/sign-in?next=%2Faccount',{waitUntil:'load',timeout:20000});
  await publicationPage.locator('#email').fill(users.editor.email);await publicationPage.locator('#password').fill(password);
  await publicationPage.locator('form button[type="submit"]').click();
  await publicationPage.waitForURL(url=>url.pathname==='/account',{timeout:20000});
  check('fresh editor cookie session for publication',true);
  const post=(id,data)=>publicationContext.request.post(appOrigin+'/api/newsroom/stories/'+id+'/publish-reviewed',{headers:{Origin:appOrigin},data});
  const before=await anonymous.from('stories').select('headline,published_at').eq('id',storyIds.public).single();
  check('original public headline preserved until publication',!before.error&&before.data.headline==='CT15 public story');
  const draftToken={kind:'draft',requestId:approvedDraft.requestId,fingerprint:approvedDraft.fingerprint};
  const revisionToken={kind:'revision',requestId:approvedRevision.requestId,fingerprint:approvedRevision.fingerprint};
  check('incorrect publication fingerprint rejected',(await post(storyIds.assigned,{...draftToken,fingerprint:'0'.repeat(64)})).status()===409);
  const published=await post(storyIds.assigned,draftToken);
  check('approved draft actually publishes (HTTP '+published.status()+')',published.status()===200&&(await published.json()).status==='published');
  const visible=await anonymous.from('stories').select('headline,status,story_type').eq('id',storyIds.assigned).single();
  check('published draft now visible to public REST',!visible.error&&visible.data.status==='published'&&visible.data.headline==='CT15 assigned story edited'&&visible.data.story_type==='analysis');
  const repeated=await post(storyIds.assigned,draftToken);
  check('repeat publication cannot publish twice',repeated.status()===409);
  const revisionPublished=await post(storyIds.public,revisionToken);
  check('approved revision actually publishes (HTTP '+revisionPublished.status()+')',revisionPublished.status()===200&&(await revisionPublished.json()).status==='published');
  const after=await anonymous.from('stories').select('headline,published_at,story_type').eq('id',storyIds.public).single();
  check('published revision updates headline but preserves original publication timestamp',!after.error&&after.data.headline==='CT15 reviewed public revision'&&after.data.published_at===before.data.published_at&&after.data.story_type==='interview');
  const history=await service.from('story_versions').select('story_id,headline,story_type').in('story_id',[storyIds.public,storyIds.assigned]);
  check('publication versions retain prior live copy and initial draft',!history.error&&history.data.some(v=>v.story_id===storyIds.public&&v.headline==='CT15 public story'&&v.story_type==='news_report')&&history.data.some(v=>v.story_id===storyIds.assigned&&v.headline==='CT15 assigned story edited'&&v.story_type==='analysis'));
  check('published revision consumed and exact publication audit recorded',sql('publication audit',['-At','-f','-'],"select ((select count(*) from newsroom_private.publication_events where story_id in ("+uuid(storyIds.public)+","+uuid(storyIds.assigned)+"))=2 and not exists(select 1 from public.story_revisions where story_id="+uuid(storyIds.public)+") and not exists(select 1 from newsroom_private.publication_permits))::text")==='true');
  await publicationPage.goto(appOrigin+'/en/article/ct15-public',{waitUntil:'load',timeout:20000});
  await publicationPage.getByRole('heading',{name:'CT15 reviewed public revision',exact:true}).waitFor({state:'visible'});
  check('real public article displays reviewed headline',true);
  await publicationPage.screenshot({path:resolve(output,'published-revision-article.png'),fullPage:true,timeout:10000,animations:'disabled'});
 }finally{await publicationContext.close();}
 // Fresh owner session and new verified invitee after all original role checks.
 // No real address, external mail, or persistent credentials in artifacts.
 async function adminTestContext(email){
  const ctx=await browser.newContext({viewport:{width:1440,height:900},serviceWorkers:'block'});
  try{
   await ctx.route('**/*',route=>{
    const req=route.request(),url=new URL(req.url()),method=req.method();
    if(url.origin===appOrigin&&['GET','HEAD'].includes(method))return route.continue();
    if(url.origin===apiOrigin&&(method==='OPTIONS'||(['GET','HEAD'].includes(method)&&url.pathname.startsWith('/auth/v1/'))||method==='POST'&&url.pathname==='/auth/v1/token'))return route.continue();
    return route.abort();
   });
   const pg=await ctx.newPage();
   await pg.goto(appOrigin+'/en/auth/sign-in?next=%2Faccount',{waitUntil:'load',timeout:20000});
   await pg.locator('#email').fill(email);await pg.locator('#password').fill(password);
   await pg.locator('form button[type="submit"]').click();
   await pg.waitForURL(url=>url.pathname==='/account',{timeout:20000});
   return ctx;
  }catch(e){await ctx.close();throw e;}
 }
 mark('isolated invitation redemption and byline review');
 // Linked article translation uses fresh cookie sessions and independent reviewers.
 mark('CT16 real linked article translation lifecycle');
 let translatedArticleId;
 const translationOwner=await adminTestContext(users.owner.email);
 const translationEditor=await adminTestContext(users.editor.email);
 const translationReader=await adminTestContext(users.reader.email);
 try{
  const url=appOrigin+'/api/newsroom/stories/'+storyIds.public+'/translation';
  const initial=await translationOwner.request.get(url);
  check('owner reads linked translation setup (HTTP '+initial.status()+')',initial.status()===200);
  const state=await initial.json();
  check('original eligible for manual translation',state.linked===false&&state.canCreate===true);
  check('reader cannot access editorial translation state',(await translationReader.request.get(url)).status()===403);
  const command={action:'create',sourceId:storyIds.public,sourceFingerprint:state.sourceFingerprint,headline:'CT16 traducción sintética',requestId:randomUUID(),reason:'Create isolated Spanish translation draft'};
  const created=await translationOwner.request.post(url,{headers:{Origin:appOrigin},data:command});
  check('real owner creates independent translation draft (HTTP '+created.status()+')',created.status()===200);
  const pair=await created.json(),id=pair.targetId;
  translatedArticleId=id;
  check('linked opposite-language draft created',pair.linked===true&&pair.targetLanguage==='es'&&pair.targetStatus==='draft');
  const privatePair=await anonymous.rpc('public_story_translation_pairs',{p_ids:[storyIds.public,id]});
  check('anonymous cannot discover translation draft',!privatePair.error&&privatePair.data.length===0);
  const page=translationOwner.pages()[0];
  await page.goto(appOrigin+'/newsroom/stories/'+storyIds.public+'/translation',{waitUntil:'domcontentloaded',timeout:20000});
  await page.getByRole('heading',{name:/Linked translations|Traducciones vinculadas/}).waitFor({state:'visible'});
  check('owner browser renders linked translation manager',await page.getByText('CT16 traducción sintética',{exact:true}).count()>0);
  const saved=await owner.from('stories').update({body:{type:'doc',content:[{type:'paragraph',content:[{type:'text',text:'Contenido sintético traducido.'}]}]},updated_by:users.owner.id}).eq('id',id).select('id').single();
  check('owner saves actual translated draft body'+(saved.error?' (SQLSTATE '+saved.error.code+')':''),!saved.error&&saved.data.id===id);
  const reviewUrl=appOrigin+'/api/newsroom/stories/'+id+'/review';
  const draftReview=await translationOwner.request.get(reviewUrl+'?kind=draft');
  check('translation has independent review state',draftReview.status()===200);
  const review=await draftReview.json();
  const submitted=await translationOwner.request.post(reviewUrl,{headers:{Origin:appOrigin},data:{kind:'draft',action:'request',fingerprint:review.fingerprint,requestId:null,note:'Submit independent Spanish translation review',commandId:randomUUID()}});
  check('translation submitted for independent review (HTTP '+submitted.status()+')',submitted.status()===200);
  const pending=await submitted.json();
  const approval=await translationEditor.request.post(reviewUrl,{headers:{Origin:appOrigin},data:{kind:'draft',action:'approve',fingerprint:pending.fingerprint,requestId:pending.requestId,note:'Review synthetic Spanish translation independently',commandId:randomUUID()}});
  check('editor independently approves translated article (HTTP '+approval.status()+')',approval.status()===200);
  const token=await approval.json();
  const published=await translationOwner.request.post(appOrigin+'/api/newsroom/stories/'+id+'/publish-reviewed',{headers:{Origin:appOrigin},data:{kind:'draft',requestId:token.requestId,fingerprint:token.fingerprint}});
  check('reviewed translated story publishes (HTTP '+published.status()+')',published.status()===200);
  const publicPair=await anonymous.rpc('public_story_translation_pairs',{p_ids:[storyIds.public,id]});
  check('approved translation pair visible through public projection',!publicPair.error&&publicPair.data.length===2&&publicPair.data.some(x=>x.storyId===storyIds.public&&x.counterpart?.id===id));
  const current=(await owner.rpc('staff_read_story_translation',{p_story:storyIds.public})).data;
  const candidateArgs={p_source:storyIds.public,p_expected:current.sourceFingerprint};
  const deniedCandidate=await owner.rpc('staff_read_alignment_candidates',candidateArgs);
  check('publisher cannot approve its own alignment',deniedCandidate.error?.code==='42501');
  const editorClient=users.editor.client;
  const candidates=await editorClient.rpc('staff_read_alignment_candidates',candidateArgs);
  check('independent reviewer reads actual alignment candidates',!candidates.error&&candidates.data.rows.some(r=>r.blockId==='headline'&&!r.approved));
  const reviewerPage=translationEditor.pages()[0],alignEndpoint=url+'/alignment';
  await reviewerPage.route(alignEndpoint,route=>{
   const req=route.request();if(req.url()===alignEndpoint&&req.method()==='POST'&&req.resourceType()==='fetch')return route.continue();return route.fallback();
  });
  await reviewerPage.goto(appOrigin+'/newsroom/stories/'+storyIds.public+'/translation',{waitUntil:'domcontentloaded',timeout:20000});
  await reviewerPage.getByRole('heading',{name:/Approve sentence alignment|Aprobar alineación de oraciones/}).waitFor({state:'visible',timeout:15000});
  const alignCheck=reviewerPage.getByRole('checkbox',{name:/I verified every sentence pair|Verifiqué cada par de oraciones/});
  await alignCheck.check({timeout:15000});
  const alignButton=reviewerPage.getByRole('button',{name:/^Approve alignment$|^Aprobar alineación$/});
  const [alignmentResponse]=await Promise.all([reviewerPage.waitForResponse(r=>r.url()===alignEndpoint&&r.request().method()==='POST',{timeout:15000}),alignButton.click()]);
  check('reviewer browser approves saved sentence alignment (HTTP '+alignmentResponse.status()+')',alignmentResponse.status()===200&&(await alignmentResponse.json()).approved===true);
  const memory=await owner.rpc('staff_read_translation_memory_preview',candidateArgs);
  check('approved alignment visible in scoped actual memory',!memory.error&&memory.data.rows.some(r=>r.blockId==='headline'&&r.pairs.every(p=>p.manuallyEdited===true)));
  const deniedMemory=await reader.rpc('staff_read_translation_memory_preview',candidateArgs);
  check('reader denied historical translation memory',!!deniedMemory.error);
  const readerPage=translationReader.pages()[0];
  await readerPage.goto(appOrigin+'/es/article/ct15-public',{waitUntil:'domcontentloaded',timeout:20000});
  await readerPage.getByRole('heading',{name:'CT16 traducción sintética',exact:true}).waitFor({state:'visible',timeout:15000});
  check('public Spanish URL resolves to approved translated article',new URL(readerPage.url()).pathname==='/es/article/translation-'+id);
 }finally{await translationOwner.close();await translationEditor.close();await translationReader.close();}

 const inviteeEmail='ct15-redeem@example.test';
 const invitee=await service.auth.admin.createUser({email:inviteeEmail,password,email_confirm:true});
 check('new disposable verified invitee created',!invitee.error&&!!invitee.data.user?.id);
 const inviteeContext=await adminTestContext(inviteeEmail);
 try{
  const endpoint=appOrigin+'/api/newsroom/team/invitations';
  const redeem=()=>inviteeContext.request.post(endpoint,{headers:{Origin:appOrigin},data:{action:'redeem',token:redemptionCode}});
  const accepted=await redeem();
  check('verified matching account redeems invitation (HTTP '+accepted.status()+')',accepted.status()===200&&(await accepted.json()).ok===true);
  check('invitation cannot be redeemed twice',(await redeem()).status()===403);
  const access=await inviteeContext.request.get(appOrigin+'/api/newsroom/onboarding');
  check('new member receives moderator onboarding only',access.status()===200&&(await access.json()).roles.some(r=>r.key==='moderator'));
  check('new moderator denied team management',(await inviteeContext.request.get(appOrigin+'/api/newsroom/team')).status()===404);
 }finally{await inviteeContext.close();}
 const ownerContext=await adminTestContext(users.owner.email);
 let pollState;
 try{
  const byline=appOrigin+'/api/newsroom/team/bylines';
  const pending=await ownerContext.request.get(byline);
  check('owner loads private byline review queue',pending.status()===200);
  const target=(await pending.json()).items.find(r=>r.display_name==='CT15 freelancer'&&r.requested);
  check('freelancer request appears in owner review queue',target?.review_status==='pending'&&target.eligible===true);
  const command={membershipId:target.membership_id,profileRevision:target.profile_revision,reviewRevision:target.review_revision,action:'reject',bylineId:null,reason:'CT15 synthetic byline request requires correction',confirmed:true};
  const rejected=await ownerContext.request.post(byline,{headers:{Origin:appOrigin},data:command});
  check('owner records reviewed byline rejection',rejected.status()===200&&(await rejected.json()).revision===target.review_revision+1);
  check('stale byline review rejected',(await ownerContext.request.post(byline,{headers:{Origin:appOrigin},data:command})).status()===409);
  const updated=await ownerContext.request.get(byline);
  check('byline decision appears in queue',updated.status()===200&&(await updated.json()).items.some(r=>r.membership_id===target.membership_id&&r.review_status==='rejected'));
  // Fixture editorial identities only; the review API must not rewrite
  // public author records or historical story attribution.
  const availableByline=randomUUID(),historicalByline=randomUUID();
  sql('synthetic editorial identities',['-f','-'],"insert into public.editorial_profiles(id,account_id,byline_name,slug,byline_status) values("+uuid(availableByline)+",null,'CT15 available byline','ct15-available-byline','hidden'),("+uuid(historicalByline)+","+uuid(users.legacy.id)+",'CT15 historical author','ct15-historical-author','active');");
  const contributor=await adminTestContext(users.freelancer.email);
  try{
   const renewed=await contributor.request.post(appOrigin+'/api/newsroom/onboarding',{headers:{Origin:appOrigin},data:{expectedRevision:target.profile_revision,displayName:'CT15 freelancer',locale:'en',bylineRequested:true,acknowledgedVersion:1,confirmed:true}});
   check('contributor renews rejected byline request',renewed.status()===200&&(await renewed.json()).profile.revision===target.profile_revision+1);
   const newRequest=await ownerContext.request.get(byline);
   const renewedTarget=(await newRequest.json()).items.find(r=>r.membership_id===target.membership_id);
   check('renewed byline returns to pending',newRequest.status()===200&&renewedTarget.review_status==='pending');
   const candidates=await ownerContext.request.get(byline+'?member='+target.membership_id);
   const candidateRows=(await candidates.json()).items;
   check('byline candidates include eligible identity but exclude historical author',candidates.status()===200&&candidateRows.some(r=>r.id===availableByline)&&!candidateRows.some(r=>r.id===historicalByline));
   const approve={...command,profileRevision:renewedTarget.profile_revision,reviewRevision:renewedTarget.review_revision,action:'approve',bylineId:availableByline,reason:'CT15 reviewed synthetic editorial association'};
   const forbidden=await ownerContext.request.post(byline,{headers:{Origin:appOrigin},data:{...approve,bylineId:historicalByline}});
   check('historical byline cannot be claimed by another account',forbidden.status()===409);
   const accepted=await ownerContext.request.post(byline,{headers:{Origin:appOrigin},data:approve});
   check('owner approves renewed private byline association',accepted.status()===200&&(await accepted.json()).revision===approve.reviewRevision+1);
   const contributorPage=contributor.pages()[0];
   await contributorPage.goto(appOrigin+'/newsroom/profile',{waitUntil:'load',timeout:20000});
   await contributorPage.getByText('Approved association',{exact:true}).waitFor({state:'visible'});
   check('contributor profile shows approved private byline name',await contributorPage.getByText('CT15 available byline',{exact:true}).isVisible());
   await contributorPage.screenshot({path:resolve(output,'freelancer-byline-approved.png'),fullPage:true,timeout:10000,animations:'disabled'});
   const unlink=await ownerContext.request.post(byline,{headers:{Origin:appOrigin},data:{...approve,action:'unlink',bylineId:null,reviewRevision:approve.reviewRevision+1,reason:'CT15 remove synthetic private association'}});
   check('owner unlinks private association',unlink.status()===200&&(await unlink.json()).revision===approve.reviewRevision+2);
   await contributorPage.reload({waitUntil:'load',timeout:20000});
   await contributorPage.getByText('Association removed',{exact:true}).waitFor({state:'visible'});
   check('contributor profile confirms unlink without exposing former name',await contributorPage.getByText('CT15 available byline',{exact:true}).count()===0);
   check('public authorship and historical article attribution unchanged',sql('private association integrity',['-At','-f','-'],"select (exists(select 1 from public.editorial_profiles where id="+uuid(availableByline)+" and account_id is null and byline_status='hidden') and exists(select 1 from public.editorial_profiles where id="+uuid(historicalByline)+" and account_id="+uuid(users.legacy.id)+") and exists(select 1 from public.stories where id="+uuid(storyIds.public)+" and author_id="+uuid(users.legacy.id)+"))::text;")==='true');
  }finally{await contributor.close();}
  const privacy=appOrigin+'/api/newsroom/privacy';
  const queue=await ownerContext.request.get(privacy);
  check('owner privacy queue contains reader deletion request',queue.status()===200);
  const entry=(await queue.json()).items.find(r=>r.id===privacyRequestId);
  check('owner sees exact independently reviewable receipt',entry?.status==='pending'&&entry.canReview===true&&entry.email===users.reader.email);
  const privacyPost=data=>ownerContext.request.post(privacy,{headers:{Origin:appOrigin},data});
  const review={id:entry.id,expectedUpdatedAt:entry.updatedAt,action:'review',resolution:null};
  check('owner moves privacy request to review',(await privacyPost(review)).status()===200);
  check('stale privacy review denied',(await privacyPost(review)).status()===409);
  const current=(await (await ownerContext.request.get(privacy)).json()).items.find(r=>r.id===entry.id);
  check('reviewing receipt persists',current?.status==='reviewing');
  check('owner records non-destructive privacy decline',(await privacyPost({...review,expectedUpdatedAt:current.updatedAt,action:'decline',resolution:'retention_required'})).status()===200);
  const closed=await ownerContext.request.get(privacy);
  check('closed privacy request no longer in open queue',closed.status()===200&&!(await closed.json()).items.some(r=>r.id===entry.id));
  const team=await (await ownerContext.request.get(appOrigin+'/api/newsroom/team')).json();
  const editor=team.members.find(m=>m.roles.some(r=>r.roleKey==='editor'));
  assert.ok(editor);
  const overrideUrl=appOrigin+'/api/newsroom/team/override-change';
  const overridePost=data=>ownerContext.request.post(overrideUrl,{headers:{Origin:appOrigin},data});
  for(const capability of ['poll.view_manage','poll.publish']){
   const grant=await overridePost({targetMembershipId:editor.id,operation:'set',capability,scope:'all',effect:'allow',expiresAt:new Date(Date.now()+7200000).toISOString(),reason:'CT15 disposable independent poll reviewer'});
   check('temporary isolated editor grant '+capability,grant.status()===200);
  }
  const polls=appOrigin+'/api/newsroom/polls';
  const pollPost=data=>ownerContext.request.post(polls,{headers:{Origin:appOrigin},data});
  const copy={language:'en',question:'CT15 synthetic poll question?',options:['Option A','Option B'],opensAt:new Date(Date.now()-3600000).toISOString(),closesAt:new Date(Date.now()+86400000).toISOString(),cap:5};
  const created=await pollPost({action:'create',id:null,version:null,copy});
  check('owner creates poll via actual authenticated API (HTTP '+created.status()+')',created.status()===200);
  const draft=await created.json();
  check('new poll is draft version one',draft.status==='draft'&&draft.version===1);
  const submitted=await pollPost({action:'submit',id:draft.id,version:draft.version,copy:null});
  check('owner submits poll for review',submitted.status()===200);
  pollState=await submitted.json();
  check('poll cannot be approved by creator',(await pollPost({action:'approve',id:draft.id,version:pollState.version,copy:null})).status()===403);
  check('unapproved poll cannot publish',(await pollPost({action:'publish',id:draft.id,version:pollState.version,copy:null})).status()===409);
  check('stale poll edit rejected',(await pollPost({action:'save',id:draft.id,version:draft.version,copy})).status()===409);
 }finally{await ownerContext.close();}
 mark('isolated public poll lifecycle and reader communications');
 const pollEditor=await adminTestContext(users.editor.email);
 try{
  const pollPost=data=>pollEditor.request.post(appOrigin+'/api/newsroom/polls',{headers:{Origin:appOrigin},data});
  const approved=await pollPost({action:'approve',id:pollState.id,version:pollState.version,copy:null});
  check('independent editor approves poll',approved.status()===200);
  pollState=await approved.json();
  const published=await pollPost({action:'publish',id:pollState.id,version:pollState.version,copy:null});
  check('independently approved poll publishes',published.status()===200);
  pollState=await published.json();
  const placements=[{kind:'homepage',target:'',startsAt:null,endsAt:null},{kind:'article',target:storyIds.public,startsAt:null,endsAt:null}];
  const stagedPlacement=await owner.rpc('staff_change_poll_placements',{p_id:pollState.id,p_expected:0,p_action:'save',p_copy:placements,p_reason:'CT16 synthetic locations for approved poll'});
  check('real owner saves private placement draft'+(stagedPlacement.error?' (SQLSTATE '+stagedPlacement.error.code+': '+stagedPlacement.error.message.slice(0,180)+')':''),!stagedPlacement.error&&stagedPlacement.data.revision===1&&stagedPlacement.data.published.length===0);
  const publishPlacement=await owner.rpc('staff_change_poll_placements',{p_id:pollState.id,p_expected:1,p_action:'publish',p_copy:null,p_reason:'CT16 publish independently reviewed poll placements'});
  check('real owner publishes saved locations'+(publishPlacement.error?' (SQLSTATE '+publishPlacement.error.code+': '+publishPlacement.error.message.slice(0,180)+')':''),!publishPlacement.error&&publishPlacement.data.revision===2&&publishPlacement.data.published.length===2);
  const deniedPlacement=await free.rpc('staff_read_poll_placements',{p_id:pollState.id});
  check('freelancer denied placement manager',!!deniedPlacement.error);
  const hiddenPlaced=await anonymous.rpc('public_placed_polls',{p_language:'en',p_kind:'homepage',p_target:''});
  check('placement cannot bypass poll activation',!hiddenPlaced.error&&hiddenPlaced.data.enabled===false);
  const hidden=await anonymous.rpc('public_list_polls',{p_language:'en',p_page:0});
  check('published poll remains hidden until database activation',!hidden.error&&hidden.data.enabled===false&&hidden.data.items.length===0);
  const readTranslation=await owner.rpc('staff_read_poll_translation',{p_id:pollState.id});
  check('real owner reads poll translation setup',!readTranslation.error&&readTranslation.data.revision===0);
  const fp=readTranslation.data.sourceFingerprint;
  const action=(client,revision,action,copy,reason)=>client.rpc('staff_change_poll_translation',{p_id:pollState.id,p_expected:revision,p_fingerprint:fp,p_action:action,p_copy:copy,p_reason:reason});
  // Actual isolated PostgreSQL login and parameterized adapter, synthetic provider only.
  // This fixture is disposable, never provisioned in hosted environments.
  const pollRequest=randomUUID(),pollId=pollState.id,proposed={question:'CT16 pregunta sintética',options:['Opción A','Opción B']};
  const workerPassword=randomBytes(32).toString('hex');creds.push(workerPassword);
  mark('isolated translation driver preview and synthetic execution');
  sql('local restricted login',['-f','-'],"create role ct_translation_worker_login login inherit nosuperuser nocreatedb nocreaterole noreplication nobypassrls password "+quote(workerPassword)+"; grant ct_translation_worker to ct_translation_worker_login; update newsroom_private.translation_budget_settings set enabled=true where singleton;");
  const workerDb=postgres({host:db.hostname,port:54322,database:'postgres',user:'ct_translation_worker_login',password:workerPassword,ssl:false,max:1,prepare:false,fetch_types:false,connect_timeout:5,idle_timeout:5,onnotice:()=>{},debug:false});
  try{
   const rawWorkerQuery=createWorkerQuery(workerDb);
   const workerQuery=async(statement,parameters)=>{try{return await rawWorkerQuery(statement,parameters);}catch(e){if(statement.includes('store_full')&&typeof e?.code==='string'&&/^[0-9A-Z]{5}$/.test(e.code))console.log('Restricted proposal storage SQLSTATE '+e.code);throw e;}};
   const preview=createTranslationWorkerPreview(workerQuery,20000),input={resourceId:pollId,sourceFingerprint:fp,target:'poll',mode:'full'};
   const quoteResult=await preview(users.owner.id,input);
   const expected=[readTranslation.data.sourceQuestion,...readTranslation.data.sourceOptions].reduce((n,v)=>n+v.length,0);
   check('restricted driver returns exact saved poll quote',quoteResult.status==='ready'&&quoteResult.expectedCharacters===expected);
   check('restricted driver denies reader source access',(await preview(users.reader.id,input)).status==='unavailable');
   await assert.rejects(workerDb`select * from newsroom_private.translation_budget_reservations limit 1`);
   await assert.rejects(workerQuery('select * from auth.users',[]));
   check('restricted driver cannot query private tables or arbitrary SQL',true);
   let sends=0;
   const run=createTranslationWorker(workerQuery,{approved:true,resourceName:'ct-test-resource',region:'eastus',key:'synthetic_not_a_real_secret_1234',timeoutMs:1000},async(_url,init)=>{
    sends++;assert.deepEqual(JSON.parse(init.body),[readTranslation.data.sourceQuestion,...readTranslation.data.sourceOptions].map(Text=>({Text})));
    return new Response(JSON.stringify([proposed.question,...proposed.options].map(text=>({translations:[{text,to:'es'}]}))),{headers:{'content-type':'application/json'}});
   },20000);
   const command={...input,requestId:pollRequest,targetVersion:quoteResult.targetVersion,expectedCharacters:quoteResult.expectedCharacters,confirmed:true};
   check('real worker rejects changed estimate without sending',(await run(users.owner.id,{...command,expectedCharacters:expected+1})).status==='estimate_changed'&&sends===0);
   const result=await run(users.owner.id,command);
   check('real restricted worker reserves and stores separate proposal (status '+result.status+')',result.status==='stored'&&result.reservedCharacters===expected&&sends===1);
   check('real worker replay cannot send again',(await run(users.owner.id,command)).status==='duplicate'&&sends===1);
   check('stored copy is JSON object, not doubly encoded string',sql('poll proposal JSON shape',['-At','-f','-'],"select (jsonb_typeof(proposed_copy)='object' and proposed_copy="+quote(JSON.stringify(proposed))+"::jsonb)::text from newsroom_private.translation_poll_proposals where request_id="+uuid(pollRequest)+";")==='true');
  }finally{
   await workerDb.end({timeout:2});
   sql('disable local worker and remove login',['-f','-'],"update newsroom_private.translation_budget_settings set enabled=false where singleton; revoke ct_translation_worker from ct_translation_worker_login; drop role ct_translation_worker_login;");
  }
  const privatePollProposal=await owner.rpc('staff_read_poll_proposal',{p_id:pollId});
  check('actual poll proposal bound to empty target draft',!privatePollProposal.error&&privatePollProposal.data?.requestId===pollRequest&&privatePollProposal.data.revision===0);
  const otherPollProposal=await users.editor.client.rpc('staff_read_poll_proposal',{p_id:pollId});
  check('other editor cannot see poll proposal',!!otherPollProposal.error||otherPollProposal.data===null);
  const pollContexts=[];
  try{
   const oc=await adminTestContext(users.owner.email);pollContexts.push(oc);
   const rc=await adminTestContext(users.reader.email);pollContexts.push(rc);
   const pg=oc.pages()[0],endpoint=appOrigin+'/api/newsroom/polls/'+pollId+'/translation/proposal',command={requestId:pollRequest,reason:'Approve synthetic poll proposal labels',confirmed:true};
   check('worker execution route default-off for owner',(await oc.request.post(appOrigin+'/api/newsroom/polls/'+pollId+'/translation/worker/execute',{headers:{Origin:appOrigin},data:command})).status()===404);
   check('worker preview route default-off for reader',(await rc.request.post(appOrigin+'/api/newsroom/polls/'+pollId+'/translation/worker/preview',{headers:{Origin:appOrigin},data:command})).status()===404);
   check('reader cannot apply poll proposal',(await rc.request.post(endpoint,{headers:{Origin:appOrigin},data:command})).status()===403);
   check('cross-origin poll proposal rejected',(await oc.request.post(endpoint,{headers:{Origin:'https://invalid.example'},data:command})).status()===403);
   check('unconfirmed poll proposal rejected',(await oc.request.post(endpoint,{headers:{Origin:appOrigin},data:{...command,confirmed:false}})).status()===422);
   await pg.route(endpoint,route=>{const req=route.request();return req.url()===endpoint&&req.method()==='POST'&&req.resourceType()==='fetch'?route.continue():route.fallback();});
   await pg.goto(appOrigin+'/newsroom/polls/'+pollId+'/translation',{waitUntil:'domcontentloaded',timeout:20000});
   const panel=pg.locator('section').filter({has:pg.getByRole('heading',{name:/^Compare poll translation proposal$|^Comparar propuesta de traducción de encuesta$/})}).last();
   const apply=panel.getByRole('button',{name:/^Apply proposal to draft$|^Aplicar propuesta al borrador$/});
   await apply.waitFor({state:'visible',timeout:15000});
   const question=pg.getByLabel(/Translated question|Pregunta traducida/);
   await question.fill('Temporary manual edit');
   await pg.getByLabel(/Audit reason|Motivo de auditoría/).fill(command.reason);
   check('unsaved manual poll draft blocks proposal application',await apply.isDisabled()&&await panel.getByRole('checkbox').isDisabled());
   await question.fill('');
   check('poll proposal requires explicit confirmation',await apply.isDisabled());
   await panel.getByRole('checkbox').check({timeout:15000});
   const [response]=await Promise.all([pg.waitForResponse(r=>r.url()===endpoint&&r.request().method()==='POST',{timeout:15000}),apply.click()]);
   check('real browser applies poll proposal (HTTP '+response.status()+')',response.status()===200);
   const saved=await response.json();
   check('proposal creates only bilingual draft with stable labels',saved.revision===1&&saved.status==='draft'&&saved.published===false&&JSON.stringify(saved.options)===JSON.stringify(proposed.options)&&saved.question===proposed.question);
   check('poll proposal replay rejected',(await oc.request.post(endpoint,{headers:{Origin:appOrigin},data:command})).status()===409);
   check('poll proposal application audited and budget disabled',sql('poll proposal application audit',['-At','-f','-'],"select (exists(select 1 from newsroom_private.translation_poll_proposal_applications where request_id="+uuid(pollRequest)+" and actor="+uuid(users.owner.id)+" and revision=1) and not exists(select 1 from newsroom_private.translation_budget_settings where enabled))::text;")==='true');
  }finally{for(const ctx of pollContexts)await ctx.close();}
  const submitted=await action(owner,1,'submit',null,'Submit synthetic labels for review');
  check('real poll translation submitted',!submitted.error&&submitted.data.status==='in_review');
  check('real creator cannot approve own translation',(await action(owner,2,'approve',null,'Attempt self approval for translation')).error?.code==='42501');
  const review=await pollEditor.request.post(appOrigin+'/api/newsroom/polls/'+pollState.id+'/translation',{headers:{Origin:appOrigin},data:{action:'approve',expectedRevision:2,sourceFingerprint:fp,copy:null,reason:'Independent bilingual poll review'}});
  check('real independent poll translation approval API (HTTP '+review.status()+')',review.status()===200);
  const publication=await action(owner,3,'publish',null,'Publish independently approved translated labels');
  check('real bilingual poll translation publishes',!publication.error&&publication.data.published===true);
  const editorPage=pollEditor.pages()[0];
  await editorPage.goto(appOrigin+'/newsroom/polls/'+pollState.id+'/translation',{waitUntil:'domcontentloaded',timeout:20000});
  await editorPage.getByRole('heading',{name:/Poll translation|Traducción de encuesta/}).waitFor({state:'visible'});
  check('real browser poll translation manager shows fixed option count',await editorPage.getByText('CT16 pregunta sintética',{exact:true}).count()>0);

 }finally{await pollEditor.close();}
 // These guards check CI/local loopback at startup. This database-owner write
 // is an explicit test fixture, never a migration, provider or hosted action.
 mark('activate disposable local poll gate only');
 sql('local poll gate',['-f','-'],'update newsroom_private.poll_settings set public_enabled=true where singleton;');
 const readerContext=await adminTestContext(users.reader.email);
 try{
  const post=(path,data)=>readerContext.request.post(appOrigin+path,{headers:{Origin:appOrigin},data});
  const publicPolls=await anonymous.rpc('public_list_polls',{p_language:'en',p_page:0});
  const publicPoll=publicPolls.data?.items.find(p=>p.id===pollState.id);
  check('anonymous poll projection excludes identity and open counts',!publicPolls.error&&publicPoll?.open===true&&publicPoll.ownChoice===null&&publicPoll.counts===null);
  const homePolls=await anonymous.rpc('public_placed_polls',{p_language:'en',p_kind:'homepage',p_target:''});
  const articlePolls=await anonymous.rpc('public_placed_polls',{p_language:'en',p_kind:'article',p_target:storyIds.public});
  const wrongLangPolls=await anonymous.rpc('public_placed_polls',{p_language:'es',p_kind:'homepage',p_target:''});
  check('same poll visible on homepage and article with locale isolation',!homePolls.error&&!articlePolls.error&&!wrongLangPolls.error&&homePolls.data.items.some(p=>p.id===pollState.id)&&articlePolls.data.items.some(p=>p.id===pollState.id)&&wrongLangPolls.data.items.length===0);
  sql('activate disposable bilingual poll gate',['-f','-'],'update newsroom_private.poll_translation_settings set public_enabled=true where singleton;');
  const spanish=await anonymous.rpc('public_placed_polls',{p_language:'es',p_kind:'homepage',p_target:''});
  check('published bilingual poll uses same ID and translated labels',!spanish.error&&spanish.data.items.some(p=>p.id===pollState.id&&p.question==='CT16 pregunta sintética'&&p.options[0]==='Opción A'));
  const linkedPlaced=await anonymous.rpc('public_placed_polls',{p_language:'es',p_kind:'article',p_target:translatedArticleId});
  check('approved Spanish article inherits one placed poll from English original',!linkedPlaced.error&&linkedPlaced.data.items.filter(p=>p.id===pollState.id).length===1&&linkedPlaced.data.items.find(p=>p.id===pollState.id)?.question==='CT16 pregunta sintética');

  const votePath='/api/polls/'+pollState.id+'/vote';
  const anonymousContext=await browser.newContext();
  try{
   check('anonymous cannot cast poll vote',(await anonymousContext.request.post(appOrigin+votePath,{headers:{Origin:appOrigin},data:{choice:0}})).status()===401);
  }finally{await anonymousContext.close();}
  check('invalid poll choice rejected',(await post(votePath,{choice:7})).status()===422);
  const first=await post(votePath,{choice:0});
  check('verified reader casts actual poll vote',first.status()===200&&(await first.json()).alreadyVoted===false);
  const replay=await post(votePath,{choice:0});
  check('same poll vote is idempotent',replay.status()===200&&(await replay.json()).alreadyVoted===true);
  check('changing recorded vote denied',(await post(votePath,{choice:1})).status()===409);
  const own=await users.reader.client.rpc('public_list_polls',{p_language:'en',p_page:0});
  const ownPoll=own.data?.items.find(p=>p.id===pollState.id);
  const placedOwn=await users.reader.client.rpc('public_placed_polls',{p_language:'en',p_kind:'article',p_target:storyIds.public});
  check('placed poll shares the original vote pool',!placedOwn.error&&placedOwn.data.items.find(p=>p.id===pollState.id)?.ownChoice===0);
  const spanishOwn=await users.reader.client.rpc('public_list_polls',{p_language:'es',p_page:0});
  check('Spanish poll shares the English vote',!spanishOwn.error&&spanishOwn.data.items.find(p=>p.id===pollState.id)?.ownChoice===0);
  const translatedPlacedOwn=await users.reader.client.rpc('public_placed_polls',{p_language:'es',p_kind:'article',p_target:translatedArticleId});
  check('linked Spanish article retains same verified ballot',!translatedPlacedOwn.error&&translatedPlacedOwn.data.items.find(p=>p.id===pollState.id)?.ownChoice===0);
  const readerPollPage=readerContext.pages()[0];
  await readerPollPage.goto(appOrigin+'/es/article/translation-'+translatedArticleId,{waitUntil:'domcontentloaded',timeout:20000});
  await readerPollPage.getByRole('heading',{name:'CT16 pregunta sintética',exact:true}).waitFor({state:'visible',timeout:15000});
  check('Spanish article renders inherited poll with recorded vote',await readerPollPage.getByText('Su voto está registrado.',{exact:true}).count()>0);
  await readerPollPage.goto(appOrigin+'/es/polls',{waitUntil:'domcontentloaded',timeout:20000});
  await readerPollPage.getByRole('heading',{name:'CT16 pregunta sintética',exact:true}).waitFor({state:'visible',timeout:15000});
  check('real Spanish poll UI displays previously recorded ballot',await readerPollPage.getByText('Su voto está registrado.',{exact:true}).count()>0);

  check('reader sees own choice but not aggregate counts',!own.error&&ownPoll?.ownChoice===0&&ownPoll.counts===null);
  const other=await users.legacy.client.rpc('public_list_polls',{p_language:'en',p_page:0});
  check('unrelated verified account sees no other choice',!other.error&&other.data.items.find(p=>p.id===pollState.id)?.ownChoice===null);
  for(const [role,choice] of [['legacy',1],['staff_writer',0],['freelancer',1],['moderator',0]]){
   const ballot=await users[role].client.rpc('reader_vote_poll',{p_id:pollState.id,p_choice:choice});
   check('real JWT separate poll ballot '+role,!ballot.error&&ballot.data.alreadyVoted===false);
  }
  const overflow=await users.editor.client.rpc('reader_vote_poll',{p_id:pollState.id,p_choice:1});
  check('poll response cap prevents further voting',overflow.error?.code==='40001');
  const capped=await anonymous.rpc('public_list_polls',{p_language:'en',p_page:0});
  const cappedPoll=capped.data?.items.find(p=>p.id===pollState.id);
  check('cap closes poll without automatic results release',!capped.error&&cappedPoll?.open===false&&cappedPoll.counts===null);
  const exported=await readerContext.request.get(appOrigin+'/api/account/export');
  check('reader export contains only own poll ballot',exported.status()===200&&(await exported.json()).pollVotes.filter(v=>v.poll_id===pollState.id).length===1);
  const profile=await readerContext.request.get(appOrigin+'/api/account/profile');
  check('reader account remains active with declined deletion receipt',profile.status()===200&&(await profile.json()).requests.some(r=>r.id===privacyRequestId&&r.status==='declined'));
  const notices=await readerContext.request.get(appOrigin+'/api/account/notifications');
  check('reader inbox loads real generated events',notices.status()===200);
  const inbox=await notices.json();
  const news=inbox.items.find(n=>n.kind==='story'&&n.slug==='ct15-assigned');
  const privacy=inbox.items.filter(n=>n.kind==='privacy');
  check('publication and owner privacy decisions generate reader notices',!!news&&privacy.some(n=>n.requestStatus==='reviewing')&&privacy.some(n=>n.requestStatus==='declined'));
  const otherNotices=await users.legacy.client.rpc('reader_read_notices',{p_page:0});
  check('other reader cannot see private decision notices',!otherNotices.error&&!otherNotices.data.items.some(n=>n.kind==='privacy'));
  const read=await post('/api/account/notifications',{action:'read',id:news.id,page:0});
  check('mark individual notification read',read.status()===200&&(await read.json()).items.some(n=>n.id===news.id&&n.read));
  const unread=await post('/api/account/notifications',{action:'unread',id:news.id,page:0});
  check('mark individual notification unread',unread.status()===200&&(await unread.json()).items.some(n=>n.id===news.id&&!n.read));
  const all=await post('/api/account/notifications',{action:'read_all',page:0});
  check('mark all notifications read',all.status()===200&&(await all.json()).unread===0);
 }finally{await readerContext.close();}
 const finishOwner=await adminTestContext(users.owner.email);
 try{
  const current=await users.owner.client.rpc('staff_list_polls',{p_page:0});
  assert.ok(!current.error);
  const capped=current.data.items.find(p=>p.id===pollState.id);
  const release=await finishOwner.request.post(appOrigin+'/api/newsroom/polls',{headers:{Origin:appOrigin},data:{action:'release_results',id:capped.id,version:capped.version,copy:null}});
  check('owner releases threshold-qualified aggregate results',release.status()===200&&(await release.json()).resultsReleased===true);
  const result=await anonymous.rpc('public_list_polls',{p_language:'en',p_page:0});
  check('public aggregate exactly matches five votes',!result.error&&JSON.stringify(result.data.items.find(p=>p.id===pollState.id)?.counts)==='[3,2]');
  const translatedResult=await anonymous.rpc('public_list_polls',{p_language:'es',p_page:0});
  check('bilingual result counts are identical',!translatedResult.error&&JSON.stringify(translatedResult.data.items.find(p=>p.id===pollState.id)?.counts)==='[3,2]');

  const latest=await users.owner.client.rpc('staff_list_polls',{p_page:0});
  const published=latest.data.items.find(p=>p.id===pollState.id);
  const retired=await finishOwner.request.post(appOrigin+'/api/newsroom/polls',{headers:{Origin:appOrigin},data:{action:'retire',id:published.id,version:published.version,copy:null}});
  check('owner retires poll',retired.status()===200&&(await retired.json()).status==='retired');
  const retiredPublic=await anonymous.rpc('public_list_polls',{p_language:'en',p_page:0});
  check('retired poll no longer appears publicly',!retiredPublic.error&&!retiredPublic.data.items.some(p=>p.id===pollState.id));
  const retiredSpanish=await anonymous.rpc('public_list_polls',{p_language:'es',p_page:0});
  check('retired poll also disappears from Spanish list',!retiredSpanish.error&&!retiredSpanish.data.items.some(p=>p.id===pollState.id));
  for(const language of ['en','es']){
   const retiredPlacement=await anonymous.rpc('public_placed_polls',{p_language:language,p_kind:'homepage',p_target:''});
   check('retired poll disappears from '+language+' homepage placements',!retiredPlacement.error&&!retiredPlacement.data.items.some(p=>p.id===pollState.id));
  }
  const team=await (await finishOwner.request.get(appOrigin+'/api/newsroom/team')).json();
  const editor=team.members.find(m=>m.roles.some(r=>r.roleKey==='editor'));
  for(const capability of ['poll.view_manage','poll.publish']){
   const remove=await finishOwner.request.post(appOrigin+'/api/newsroom/team/override-change',{headers:{Origin:appOrigin},data:{targetMembershipId:editor.id,operation:'remove',capability,scope:'all',effect:null,expiresAt:null,reason:'CT15 remove disposable poll reviewer grant'}});
   check('temporary poll reviewer grant removed '+capability,remove.status()===200);
  }
 }finally{await finishOwner.close();sql('local poll gate off',['-f','-'],'update newsroom_private.poll_settings set public_enabled=false where singleton;update newsroom_private.poll_translation_settings set public_enabled=false where singleton;');}
 check('local poll gate reset and external newsletter delivery remains off',sql('provider gates',['-At','-f','-'],"select (not (select public_enabled from newsroom_private.poll_settings where singleton) and not (select public_enabled from newsroom_private.poll_translation_settings where singleton) and not (select delivery_enabled from newsroom_private.newsletter_settings where singleton))::text;")==='true');

 mark('CT16 real Owner editorial privilege and linked archive verification');
 sql('local editorial privileges on',['-f','-'],'update newsroom_private.editorial_privilege_settings set enabled=true where id;');
 try{
  const source=await owner.rpc('staff_can_self_publish',{p_story:storyIds.public,p_kind:'revision'});
  check('Owner cannot bypass review on legacy-authored revision',!source.error&&source.data===false);
  const translated=await owner.rpc('staff_can_self_publish',{p_story:translatedArticleId,p_kind:'draft'});
  check('Owner cannot self-publish linked translation',!translated.error&&translated.data===false);
  const quota=await owner.rpc('staff_private_upload_quota');
  check('verified indefinite Owner quota exemption is effective',!quota.error&&quota.data.maxSlots===null&&quota.data.maxFileBytes===10485760);
  const capped=await free.rpc('staff_private_upload_quota');
  check('ordinary freelancer retains bounded quota',!capped.error&&capped.data.maxSlots===25);
  // Verify time-limited, own-scope delegation through the real Owner endpoint and
  // the same already-authenticated editor JWT before and after removal.
  const delegate=users.editor.client;
  const originalQuota=await delegate.rpc('staff_private_upload_quota');
  check('editor starts with ordinary upload quota',!originalQuota.error&&originalQuota.data.maxSlots===25);
  const grantContext=await adminTestContext(users.owner.email);
  try{
   const team=await (await grantContext.request.get(appOrigin+'/api/newsroom/team')).json();
   const member=team.members.find(m=>m.roles.some(r=>r.roleKey==='editor'));
   assert.ok(member);
   const endpoint=appOrigin+'/api/newsroom/team/override-change';
   const cmd={targetMembershipId:member.id,operation:'set',capability:'media.quota_exempt',scope:'own',effect:'allow',expiresAt:new Date(Date.now()+7200000).toISOString(),reason:'CT16 disposable individual quota exemption'};
   const granted=await grantContext.request.post(endpoint,{headers:{Origin:appOrigin},data:cmd});
   check('Owner grants time-limited individual quota exemption (HTTP '+granted.status()+')',granted.status()===200);
   const afterGrant=await delegate.rpc('staff_private_upload_quota');
   check('existing editor JWT receives delegated exemption',!afterGrant.error&&afterGrant.data.maxSlots===null&&afterGrant.data.maxFileBytes===10485760);
   const removed=await grantContext.request.post(endpoint,{headers:{Origin:appOrigin},data:{...cmd,operation:'remove',effect:null,expiresAt:null,reason:'CT16 revoke disposable individual quota exemption'}});
   check('Owner revokes temporary quota exemption (HTTP '+removed.status()+')',removed.status()===200);
   const afterRemoval=await delegate.rpc('staff_private_upload_quota');
   check('same editor JWT immediately returns to bounded quota',!afterRemoval.error&&afterRemoval.data.maxSlots===25);
  }finally{await grantContext.close();}
  const ownId=randomUUID();
  const body={type:'doc',content:[{type:'paragraph',content:[{type:'text',text:'CT16 synthetic Owner-authored copy'}]}]};
  const inserted=await owner.from('stories').insert({id:ownId,slug:'ct16-owner-'+ownId,headline:'CT16 own synthetic article',body,status:'draft',language:'en',access_level:'public',author_id:users.owner.id,created_by:users.owner.id,updated_by:users.owner.id}).select('id').single();
  check('real Owner creates own saved draft'+(inserted.error?' (SQLSTATE '+inserted.error.code+')':''),!inserted.error&&inserted.data.id===ownId);
  const eligibility=await owner.rpc('staff_can_self_publish',{p_story:ownId,p_kind:'draft'});
  check('real Owner can explicitly self-publish own authored draft',!eligibility.error&&eligibility.data===true);
  const forged=await owner.from('stories').update({created_by:users.legacy.id,updated_by:users.owner.id}).eq('id',ownId).select('id');
  check('Owner cannot rewrite creator provenance',!!forged.error);
  const review=await owner.rpc('staff_read_review',{p_story:ownId,p_kind:'draft'});
  check('own saved draft has a review fingerprint',!review.error&&typeof review.data.fingerprint==='string');
  const publication=await owner.rpc('staff_publish_own_story',{p_story:ownId,p_kind:'draft',p_request:randomUUID(),p_fingerprint:review.data.fingerprint,p_reason:'Explicit disposable Owner self publication'});
  check('real Owner publishes own copy without fabricated review'+(publication.error?' (SQLSTATE '+publication.error.code+')':''),!publication.error&&publication.data.method==='self_publication');
  check('separate self publication audit, not independent review',sql('own publication audit',['-At','-f','-'],"select (exists(select 1 from newsroom_private.self_publication_events where story_id="+uuid(ownId)+" and actor="+uuid(users.owner.id)+") and not exists(select 1 from newsroom_private.publication_events where story_id="+uuid(ownId)+"))::text;")==='true');
 }finally{sql('local editorial privileges off',['-f','-'],'update newsroom_private.editorial_privilege_settings set enabled=false where id;');}
 mark('CT16 real selective working revision proposal application');
 {
  const source=storyIds.public,target=translatedArticleId,rq=randomUUID(),rid=randomUUID();
  const workingBody={type:'doc',content:[{type:'paragraph',content:[{type:'text',text:'Frase de revisión.',marks:[{type:'bold'}]},{type:'text',text:' Texto humano conservado.'}]}]};
  const copy={headline:'Titular de revisión propuesto',shortTitle:null,subheadline:null,summary:null,seoTitle:null,seoDescription:null,imageCaption:null,body:{type:'doc',content:[{type:'paragraph',content:[{type:'text',text:'Frase de revisión propuesta.',marks:[{type:'bold'}]},{type:'text',text:' No aplicar este cambio.'}]}]}};
  const liveHash=()=>sql('published row fingerprint',['-At','-f','-'],"set timezone='UTC';select encode(sha256(convert_to(to_jsonb(t)::text,'UTF8')),'hex') from public.stories t where id="+uuid(target)+";").split('\n').at(-1);
  const before=liveHash();
  check('published target fingerprint captured',/^[0-9a-f]{64}$/.test(before));
  // Disposable DB-owner fixture only; never use this to create hosted revisions.
  sql('synthetic working revision proposal',['-f','-'],"begin;\n"+
   "insert into public.story_revisions(id,story_id,headline,body,slug,language,access_level,author_id,created_by,updated_by,short_title) select "+uuid(rid)+",id,'Titular de revisión actual',"+quote(JSON.stringify(workingBody))+"::jsonb,slug,language,access_level,author_id,"+uuid(users.owner.id)+","+uuid(users.owner.id)+",short_title from public.stories where id="+uuid(target)+";\n"+
   "update newsroom_private.translation_budget_settings set enabled=true where singleton;\n"+
   "select newsroom_private.reserve_revision_proposal("+uuid(rq)+","+uuid(users.owner.id)+","+uuid(source)+",newsroom_private.translation_source_fingerprint("+uuid(source)+"),newsroom_private.translation_revision_version("+uuid(users.owner.id)+","+uuid(source)+",newsroom_private.translation_source_fingerprint("+uuid(source)+")),100);\n"+
   "select newsroom_private.store_revision_proposal("+uuid(rq)+","+uuid(users.owner.id)+","+quote(JSON.stringify(copy))+"::jsonb);\nupdate newsroom_private.translation_budget_settings set enabled=false where singleton;\ncommit;");
  const cmp=await owner.rpc('staff_read_revision_proposal_comparison',{p_source:source});
  check('working revision comparison contains three selected candidates',!cmp.error&&cmp.data?.requestId===rq&&cmp.data.fields.length===3&&cmp.data.fields.some(f=>f.field==='body:0.0'&&f.current==='Frase de revisión.'));
  const other=await users.editor.client.rpc('staff_read_revision_proposal_comparison',{p_source:source});
  check('another editor cannot inspect private revision proposal',!!other.error||other.data===null);
  const contexts=[];
  try{
   const oc=await adminTestContext(users.owner.email);contexts.push(oc);
   const rc=await adminTestContext(users.reader.email);contexts.push(rc);
   const pg=oc.pages()[0],url=appOrigin+'/api/newsroom/stories/'+source+'/translation/revision-proposal';
   const command={requestId:rq,fields:['headline','body:0.0'],reason:'Apply selected synthetic working revision text',confirmed:true};
   check('reader denied revision proposal API',(await rc.request.post(url,{headers:{Origin:appOrigin},data:command})).status()===403);
   check('cross-origin revision proposal rejected',(await oc.request.post(url,{headers:{Origin:'https://invalid.example'},data:command})).status()===403);
   await pg.route(url,route=>{const req=route.request();return req.url()===url&&req.method()==='POST'&&req.resourceType()==='fetch'?route.continue():route.fallback();});
   await pg.goto(appOrigin+'/newsroom/stories/'+source+'/translation',{waitUntil:'domcontentloaded',timeout:20000});
   const panel=pg.locator('section').filter({has:pg.getByRole('heading',{name:/^Compare working revision translation proposal$|^Comparar propuesta de traducción de la revisión$/})}).last();
   await panel.getByText(/Only the unpublished working revision will change|Solo cambia la revisión sin publicar/).waitFor({state:'visible',timeout:15000});
   const apply=panel.getByRole('button',{name:/^Apply selected fields$|^Aplicar campos seleccionados$/});
   check('revision apply initially disabled',await apply.isDisabled());
   await panel.getByRole('checkbox',{name:/^Headline$|^Titular$/}).check({timeout:15000});
   await panel.getByRole('checkbox',{name:/^Body text · 1\.1$|^Texto del cuerpo · 1\.1$/}).check({timeout:15000});
   await panel.getByLabel(/Reason for application|Motivo de aplicación/).fill(command.reason);
   check('revision selection requires explicit confirmation',await apply.isDisabled());
   await panel.getByRole('checkbox',{name:/I reviewed the selected replacements|Revisé los reemplazos seleccionados/}).check();
   const [response]=await Promise.all([pg.waitForResponse(r=>r.url()===url&&r.request().method()==='POST',{timeout:15000}),apply.click()]);
   check('real browser revision proposal applies (HTTP '+response.status()+')',response.status()===200&&(await response.json()).applied===true);
   const stored=await owner.from('story_revisions').select('id,headline,body,status,language,access_level').eq('id',rid).single();
   const expected=structuredClone(workingBody);expected.content[0].content[0].text='Frase de revisión propuesta.';
   check('revision selection preserves marks and unselected text',!stored.error&&stored.data.headline===copy.headline&&stored.data.status==='draft'&&stored.data.language==='es'&&stored.data.access_level==='public'&&JSON.stringify(stored.data.body.content[0].content.map(n=>[n.type,n.text,n.marks??null]))===JSON.stringify(expected.content[0].content.map(n=>[n.type,n.text,n.marks??null])));
   check('entire published target row remains unchanged',liveHash()===before);
   check('revision proposal replay rejected',(await oc.request.post(url,{headers:{Origin:appOrigin},data:command})).status()===409);
   const self=await owner.rpc('staff_can_self_publish',{p_story:target,p_kind:'revision'});
   check('revision still requires independent publication',!self.error&&self.data===false);
   check('revision application audited with spend gate disabled',sql('revision application audit',['-At','-f','-'],"select (exists(select 1 from newsroom_private.translation_revision_proposal_applications where request_id="+uuid(rq)+" and actor="+uuid(users.owner.id)+" and fields @> array['headline','body:0.0'] and cardinality(fields)=2) and not exists(select 1 from newsroom_private.translation_budget_settings where enabled))::text;")==='true');
  }finally{for(const ctx of contexts)await ctx.close();sql('remove disposable revision fixture',['-f','-'],"delete from public.story_revisions where id="+uuid(rid)+";");}
 }
 const archive=async id=>owner.from('stories').update({status:'archived',updated_by:users.owner.id}).eq('id',id).select('id,status').single();
 const blockedOriginal=await archive(storyIds.public);
 check('live translated counterpart blocks original archival',blockedOriginal.error?.code==='42501');
 const archivedTarget=await archive(translatedArticleId);
 check('authorized Owner archives translation first',!archivedTarget.error&&archivedTarget.data.status==='archived');
 const archivedSource=await archive(storyIds.public);
 check('authorized Owner then archives original',!archivedSource.error&&archivedSource.data.status==='archived');
 const archivedPair=await anonymous.rpc('public_story_translation_pairs',{p_ids:[storyIds.public,translatedArticleId]});
 check('archived pair absent from public projection',!archivedPair.error&&archivedPair.data.length===0);
 // Separate discussion-free synthetic pair; original integration pair has historical comments.
 const retirementOwner=await adminTestContext(users.owner.email);
 const retirementReader=await adminTestContext(users.reader.email);
 try{
  const source=randomUUID();
  const inserted=await owner.from('stories').insert({id:source,slug:'ct16-retire-'+source,headline:'CT16 disposable retirement source',body:{type:'doc',content:[{type:'paragraph',content:[{type:'text',text:'Synthetic archived relationship'}]}]},status:'draft',language:'en',access_level:'public',author_id:users.owner.id,created_by:users.owner.id,updated_by:users.owner.id}).select('id').single();
  check('create fresh own draft for retirement lifecycle',!inserted.error&&inserted.data.id===source);
  const endpoint=appOrigin+'/api/newsroom/stories/'+source+'/translation';
  const get=async()=>{const r=await retirementOwner.request.get(endpoint);check('read real retirement state (HTTP '+r.status()+')',r.status()===200);return r.json();};
  const initial=await get();
  const create=await retirementOwner.request.post(endpoint,{headers:{Origin:appOrigin},data:{action:'create',sourceId:source,sourceFingerprint:initial.sourceFingerprint,headline:'CT16 borrador para desvincular',requestId:randomUUID(),reason:'Create synthetic pair for retirement'}});
  check('create independent draft for unlink test',create.status()===200);
  const pair=await create.json();
  check('draft pair is not eligible for unlinking',pair.canRetire===false);
  const accessCommand={action:'access',sourceId:source,sourceFingerprint:pair.sourceFingerprint,revision:pair.revision,targetUpdatedAt:pair.targetUpdatedAt,requestId:randomUUID(),reason:'Restrict both synthetic drafts',accessLevel:'registered'};
  check('quiet draft pair allows coordinated audience change',pair.canChangeAccess===true);
  const deniedAccess=await retirementReader.request.post(endpoint,{headers:{Origin:appOrigin},data:accessCommand});
  check('reader cannot coordinate draft audience',deniedAccess.status()===403);
  const accessResult=await retirementOwner.request.post(endpoint,{headers:{Origin:appOrigin},data:accessCommand});
  check('Owner changes both unpublished audiences via API (HTTP '+accessResult.status()+')',accessResult.status()===200);
  const changed=await accessResult.json();
  check('paired audience change invalidates translation without publishing',changed.accessLevel==='registered'&&changed.draftStale===true&&changed.canRetire===false);
  const publicLeak=await anonymous.from('stories').select('id').in('id',[source,pair.targetId]);
  check('both restricted drafts remain private',!publicLeak.error&&publicLeak.data.length===0);
  const command={action:'retire',sourceId:source,sourceFingerprint:changed.sourceFingerprint,revision:changed.revision,targetUpdatedAt:changed.targetUpdatedAt,requestId:randomUUID(),reason:'Retire synthetic archived pair'};
  const rejected=await retirementOwner.request.post(endpoint,{headers:{Origin:appOrigin},data:command});
  check('draft pair unlink rejected by actual API',rejected.status()===409);
  const readerDenied=await retirementReader.request.post(endpoint,{headers:{Origin:appOrigin},data:command});
  check('reader cannot invoke unlink action',readerDenied.status()===403);
  const ta=await archive(pair.targetId),sa=await archive(source);
  check('both synthetic draft articles archived explicitly',!ta.error&&!sa.error);
  const ready=await get();
  check('archived discussion-free pair eligible',ready.canRetire===true);
  // Prove successful authenticated retirement independently of the browser UI.
  const apiSource=randomUUID();
  const apiInserted=await owner.from('stories').insert({id:apiSource,slug:'ct16-api-retire-'+apiSource,headline:'CT16 disposable API retirement source',body:{type:'doc',content:[{type:'paragraph',content:[{type:'text',text:'Synthetic API retirement'}]}]},status:'draft',language:'en',access_level:'public',author_id:users.owner.id,created_by:users.owner.id,updated_by:users.owner.id}).select('id').single();
  check('create independent API retirement fixture',!apiInserted.error&&apiInserted.data.id===apiSource);
  const apiEndpoint=appOrigin+'/api/newsroom/stories/'+apiSource+'/translation';
  const apiInitial=await retirementOwner.request.get(apiEndpoint);
  check('read API retirement fixture',apiInitial.status()===200);
  const apiInitialState=await apiInitial.json();
  const apiCreated=await retirementOwner.request.post(apiEndpoint,{headers:{Origin:appOrigin},data:{action:'create',sourceId:apiSource,sourceFingerprint:apiInitialState.sourceFingerprint,headline:'Prueba de desvinculación',requestId:randomUUID(),reason:'Create separate API retirement fixture'}});
  check('create API retirement counterpart',apiCreated.status()===200);
  const apiPair=await apiCreated.json();
  const apiTa=await archive(apiPair.targetId),apiSa=await archive(apiSource);
  check('archive both separate API retirement articles',!apiTa.error&&!apiSa.error);
  const apiReadyResponse=await retirementOwner.request.get(apiEndpoint);
  check('API retirement eligibility response',apiReadyResponse.status()===200);
  const apiReady=await apiReadyResponse.json();
  check('API retirement fixture eligible',apiReady.canRetire===true);
  const apiCommand={action:'retire',sourceId:apiSource,sourceFingerprint:apiReady.sourceFingerprint,revision:apiReady.revision,targetUpdatedAt:apiReady.targetUpdatedAt,requestId:randomUUID(),reason:'Permanently retire separate synthetic API pair'};
  const apiRetired=await retirementOwner.request.post(apiEndpoint,{headers:{Origin:appOrigin},data:apiCommand});
  check('authenticated API permanently unlinks pair (HTTP '+apiRetired.status()+')',apiRetired.status()===200);
  const apiResult=await apiRetired.json();
  check('API retirement preserves no-relink state',apiResult.linked===false&&apiResult.retired===true&&apiResult.canCreate===false);
  const apiReplay=await retirementOwner.request.post(apiEndpoint,{headers:{Origin:appOrigin},data:apiCommand});
  check('API retirement replay is idempotent',apiReplay.status()===200&&JSON.stringify(await apiReplay.json())===JSON.stringify(apiResult));
  const pg=retirementOwner.pages()[0];
  // The general context guard deliberately denies application POSTs. Only
  // this exact disposable fixture's translation request is allowed here.
  await pg.route(endpoint,route=>{
   const req=route.request();
   if(req.url()===endpoint&&req.method()==='POST'&&req.resourceType()==='fetch')return route.continue();
   return route.fallback();
  });
  await pg.goto(appOrigin+'/newsroom/stories/'+source+'/translation',{waitUntil:'domcontentloaded',timeout:20000});
  const reason=pg.getByLabel(/Reason for permanent unlinking|Motivo de la desvinculación permanente/);
  await reason.fill('Retire synthetic archived relationship in browser',{timeout:15000});
  check('retirement reason retained after hydration',await reason.inputValue()==='Retire synthetic archived relationship in browser');
  const retire=pg.getByRole('button',{name:/Permanently unlink archived articles|Desvincular permanentemente los artículos archivados/});
  const errors=[];
  pg.on('pageerror',e=>errors.push(redact(e.name+': '+e.message).slice(0,120)));
  pg.on('requestfailed',r=>{if(r.url().includes('/translation'))errors.push('request failed: '+redact(r.failure()?.errorText??'unknown').slice(0,100));});
  pg.on('console',m=>{if(m.type()==='error')errors.push('console: '+redact(m.text()).slice(0,100));});
  check('browser has secure random values',await pg.evaluate(()=>typeof globalThis.crypto?.getRandomValues==='function'));
  await retire.click();
  const confirm=pg.getByRole('button',{name:/^Confirm permanent unlinking$|^Confirmar desvinculación permanente$/});
  await confirm.waitFor({state:'visible',timeout:10000});
  const [response]=await Promise.all([pg.waitForResponse(r=>new URL(r.url()).pathname===new URL(endpoint).pathname&&r.request().method()==='POST',{timeout:15000}),confirm.click()]).catch(async e=>{const alerts=await pg.getByRole('alert').allTextContents();throw Error('Unlink browser request not observed; runtime errors: '+errors.join('; ').slice(0,180)+'; alerts: '+redact(alerts.join('; ')).slice(0,160)+'; '+redact(String(e)).slice(0,120));});
  check('browser unlink POST succeeds (HTTP '+response.status()+')',response.status()===200);
  const result=await response.json();
  check('browser unlink response is retired and unlinked',result.retired===true&&result.linked===false);
  await pg.getByText(/former translation relationship has been retired|relación de traducción se ha retirado/).waitFor({state:'visible',timeout:15000});
  const retired=await get();
  check('real browser retires pair and preserves no-relink state',retired.linked===false&&retired.retired===true&&retired.canCreate===false);
  check('retired audit and archived originals preserved',sql('retired pair audit',['-At','-f','-'],"select (exists(select 1 from newsroom_private.story_translation_links where source_id="+uuid(source)+" and retired_at is not null) and (select count(*) from public.stories where id in ("+uuid(source)+","+uuid(pair.targetId)+") and status='archived')=2)::text;")==='true');
 }finally{await retirementOwner.close();await retirementReader.close();}
 mark('CT16 actual proposal comparison and selective application');
 const proposalSource=randomUUID(),proposalRequest=randomUUID();
 const originalBody={type:'doc',content:[{type:'paragraph',content:[{type:'text',text:'Original sentence.',marks:[{type:'bold'}]},{type:'text',text:' Keep this sentence.'}]}]};
 const currentBody={type:'doc',content:[{type:'paragraph',content:[{type:'text',text:'Frase actual.',marks:[{type:'bold'}]},{type:'text',text:' Conservar esta frase.'}]}]};
 const proposedBody=JSON.parse(JSON.stringify(currentBody));proposedBody.content[0].content[0].text='Frase propuesta.';proposedBody.content[0].content[1].text=' No reemplazar sin aprobación.';
 const expectedBody=JSON.parse(JSON.stringify(currentBody));expectedBody.content[0].content[0].text='Frase propuesta.';
 const newSource=await owner.from('stories').insert({id:proposalSource,slug:'ct16-proposal-'+proposalSource,headline:'Synthetic proposal source',body:originalBody,status:'draft',language:'en',access_level:'public',author_id:users.owner.id,created_by:users.owner.id,updated_by:users.owner.id}).select('id').single();
 check('create separate actual proposal source',!newSource.error&&newSource.data.id===proposalSource);
 const proposalInitial=await owner.rpc('staff_read_story_translation',{p_story:proposalSource});
 check('read separate proposal source',!proposalInitial.error&&proposalInitial.data.canCreate===true);
 const proposalPair=await owner.rpc('staff_create_story_translation',{p_source:proposalSource,p_expected:proposalInitial.data.sourceFingerprint,p_headline:'Titular actual',p_request:randomUUID(),p_reason:'Create synthetic proposal counterpart'});
 check('create linked proposal target draft',!proposalPair.error&&proposalPair.data.targetStatus==='draft');
 const proposalTarget=proposalPair.data.targetId;
 const targetSave=await owner.from('stories').update({body:currentBody,updated_by:users.owner.id}).eq('id',proposalTarget).select('id').single();
 check('save human-edited target fixture',!targetSave.error&&targetSave.data.id===proposalTarget);
 const proposedCopy={headline:'Titular propuesto',shortTitle:null,subheadline:null,summary:null,seoTitle:null,seoDescription:null,imageCaption:null,body:proposedBody};
 // Trusted disposable SQL only: no live credentials, no actual provider calls,
 // no API role grant to reservation or storage functions. Disable spend gate
 // within the same transaction immediately after synthetic fixture storage.
 sql('synthetic proposal storage',['-f','-'],"begin;\nupdate newsroom_private.translation_budget_settings set enabled=true where singleton;\n"+
 "select newsroom_private.reserve_story_proposal("+uuid(proposalRequest)+","+uuid(users.owner.id)+","+uuid(proposalSource)+",newsroom_private.translation_source_fingerprint("+uuid(proposalSource)+"),"+uuid(proposalTarget)+",newsroom_private.translation_source_fingerprint("+uuid(proposalTarget)+"),(select updated_at from public.stories where id="+uuid(proposalTarget)+"),(select revision from newsroom_private.story_translation_links where source_id="+uuid(proposalSource)+"),100);\n"+
 "select newsroom_private.store_story_proposal("+uuid(proposalRequest)+","+uuid(users.owner.id)+","+quote(JSON.stringify(proposedCopy))+"::jsonb);\nupdate newsroom_private.translation_budget_settings set enabled=false where singleton;\ncommit;");
 const comparison=await owner.rpc('staff_read_story_proposal_comparison',{p_source:proposalSource});
 check('actual comparison returns exact three changed fields',!comparison.error&&comparison.data.requestId===proposalRequest&&comparison.data.fields.length===3&&comparison.data.fields.some(f=>f.field==='body:0.0'&&f.current==='Frase actual.'&&f.proposed==='Frase propuesta.'));
 const otherComparison=await users.editor.client.rpc('staff_read_story_proposal_comparison',{p_source:proposalSource});
 check('another editor cannot read private proposal',!!otherComparison.error||otherComparison.data===null);
 const readerComparison=await reader.rpc('staff_read_story_proposal_comparison',{p_source:proposalSource});
 check('reader cannot read actual proposal',!!readerComparison.error);
 const proposalContext=await adminTestContext(users.owner.email),proposalReader=await adminTestContext(users.reader.email);
 try{
  const proposalPage=proposalContext.pages()[0],proposalEndpoint=appOrigin+'/api/newsroom/stories/'+proposalSource+'/translation/proposal';
  const applyCommand={requestId:proposalRequest,fields:['headline','body:0.0'],reason:'Review and apply selected synthetic text',confirmed:true};
  check('reader cannot apply proposal via API',(await proposalReader.request.post(proposalEndpoint,{headers:{Origin:appOrigin},data:applyCommand})).status()===403);
  check('cross-origin proposal mutation rejected',(await proposalContext.request.post(proposalEndpoint,{headers:{Origin:'https://invalid.example'},data:applyCommand})).status()===403);
  await proposalPage.route(proposalEndpoint,route=>{
   const req=route.request();if(req.url()===proposalEndpoint&&req.method()==='POST'&&req.resourceType()==='fetch')return route.continue();return route.fallback();
  });
  await proposalPage.goto(appOrigin+'/newsroom/stories/'+proposalSource+'/translation',{waitUntil:'domcontentloaded',timeout:20000});
  const panel=proposalPage.locator('section').filter({has:proposalPage.getByRole('heading',{name:/^Compare translation proposal$|^Comparar propuesta de traducción$/})}).filter({has:proposalPage.getByRole('button',{name:/^Apply selected fields$|^Aplicar campos seleccionados$/})}).last();
  await panel.getByRole('heading',{name:/Compare translation proposal|Comparar propuesta de traducción/}).waitFor({state:'visible',timeout:15000});
  const apply=panel.getByRole('button',{name:/^Apply selected fields$|^Aplicar campos seleccionados$/});
  check('proposal apply initially disabled',await apply.isDisabled());
  await panel.getByRole('checkbox',{name:/^Headline$|^Titular$/}).check({timeout:15000});
  await panel.getByRole('checkbox',{name:/^Body text · 1\.1$|^Texto del cuerpo · 1\.1$/}).check({timeout:15000});
  await panel.getByLabel(/Reason for application|Motivo de aplicación/).fill(applyCommand.reason);
  check('selection still requires explicit confirmation',await apply.isDisabled());
  await panel.getByRole('checkbox',{name:/I reviewed the selected replacements|Revisé los reemplazos seleccionados/}).check();
  const [applied]=await Promise.all([proposalPage.waitForResponse(r=>r.url()===proposalEndpoint&&r.request().method()==='POST',{timeout:15000}),apply.click()]);
  check('real browser selective proposal application (HTTP '+applied.status()+')',applied.status()===200&&(await applied.json()).applied===true);
  const stored=await owner.from('stories').select('headline,body,status,language,access_level').eq('id',proposalTarget).single();
  check('selected text changed without formatting or unselected text damage',!stored.error&&stored.data.headline==='Titular propuesto'&&stored.data.status==='draft'&&stored.data.language==='es'&&stored.data.access_level==='public'&&JSON.stringify(stored.data.body.content[0].content.map(n=>[n.type,n.text,n.marks??null]))===JSON.stringify(expectedBody.content[0].content.map(n=>[n.type,n.text,n.marks??null])));
  check('applied proposal cannot be replayed',(await proposalContext.request.post(proposalEndpoint,{headers:{Origin:appOrigin},data:applyCommand})).status()===409);
  check('proposal target still requires independent publication',!(await owner.rpc('staff_can_self_publish',{p_story:proposalTarget,p_kind:'draft'})).data);
  check('private proposal application audited',sql('proposal application audit',['-At','-f','-'],"select (exists(select 1 from newsroom_private.translation_story_proposal_applications where request_id="+uuid(proposalRequest)+" and actor="+uuid(users.owner.id)+" and fields @> array['headline','body:0.0'] and cardinality(fields)=2) and not exists(select 1 from newsroom_private.translation_budget_settings where enabled))::text;")==='true');
 }finally{await proposalContext.close();await proposalReader.close();}
 // Separate runtime-only preview rehearsal. No product bypass or provider key.
 // The real restricted driver was tested above; hosted TLS intentionally is
 // not emulated. Browser quote rendering below uses an explicitly mocked
 // same-origin JSON response, not a claim of real hosted quote success.
 mark('enabled translation preview browser and closed execution gate');
 const reservationsBeforePreview=sql('preview reservations before',['-Atc','select count(*)::text from newsroom_private.translation_budget_reservations']);
 const priorApp=app;
 if(priorApp.exitCode===null){const stopped=once(priorApp,'exit');priorApp.kill('SIGTERM');await stopped;}
 const previewEnv={...appEnv,CT_TRANSLATION_WORKER_ENABLED:'true',CT_TRANSLATION_AZURE_APPROVED:'false',CT_TRANSLATION_TERMINOLOGY_ENABLED:'true',CT_TRANSLATION_TERMINOLOGY_GUIDANCE_ENABLED:'true',CT_TRANSLATION_BUDGET_CONTROLS_ENABLED:'true'};
 for(const key of ['CT_TRANSLATION_DB_URL','CT_TRANSLATION_DB_CA','CT_TRANSLATION_AZURE_RESOURCE','CT_TRANSLATION_AZURE_REGION','CT_TRANSLATION_AZURE_KEY'])delete previewEnv[key];
 app=spawn(process.execPath,['node_modules/next/dist/bin/next','start','--hostname','localhost','--port','3016'],{env:previewEnv,stdio:['ignore','pipe','pipe']});
 app.stdout.on('data',log);app.stderr.on('data',log);
 let previewReady=false;
 for(let i=0;i<80;i++){try{if((await fetch(appOrigin+'/en',{signal:AbortSignal.timeout(1500)})).ok){previewReady=true;break;}}catch{}await new Promise(r=>setTimeout(r,500));}
 check('preview-only server started with no database or Azure credentials',previewReady);
 const scopedEntries=[...entries,{term:'Synthetic',preferred:'Sintético',kind:'preferred',note:'Synthetic editorial fixture'}];
 const updatedGlossary=await owner.rpc('staff_save_translation_terminology',{p_expected:1,p_entries:scopedEntries,p_reason:'Add scoped browser terminology fixture'});
 check('Owner saves applicable browser glossary fixture',!updatedGlossary.error&&updatedGlossary.data.revision===2);
 const previewContext=await adminTestContext(users.owner.email),previewReader=await adminTestContext(users.reader.email);
 try{
  const pg=previewContext.pages()[0],endpoint=appOrigin+'/api/newsroom/stories/'+proposalSource+'/translation/worker/',input={resourceId:proposalSource,sourceFingerprint:proposalInitial.data.sourceFingerprint,target:'draft',mode:'full'};
  const post=(ctx,action,data,origin=appOrigin)=>ctx.request.post(endpoint+action,{headers:{Origin:origin},data});
  check('enabled preview rejects cross-origin request',(await post(previewContext,'preview',input,'https://invalid.example')).status()===403);
  check('enabled preview rejects browser-supplied actor',(await post(previewContext,'preview',{...input,actor:users.owner.id})).status()===422);
  check('enabled preview rejects route/resource mismatch',(await post(previewContext,'preview',{...input,resourceId:randomUUID()})).status()===422);
  const realUnavailable=await post(previewContext,'preview',input);
  check('enabled preview without connection fails closed with no source copy',realUnavailable.status()===200&&(await realUnavailable.json()).status==='unavailable');
  const readerUnavailable=await post(previewReader,'preview',input);
  check('reader cannot receive a worker quote',readerUnavailable.status()===403||(readerUnavailable.status()===200&&(await readerUnavailable.json()).status==='unavailable'));
  check('execution independently blocked despite enabled worker',(await post(previewContext,'execute',{...input,requestId:randomUUID(),targetVersion:'a'.repeat(64),expectedCharacters:100,confirmed:true})).status()===404);
  let mockQuotes=0;
  await pg.route(endpoint+'preview',async route=>{
   const req=route.request();if(req.method()!=='POST'||req.resourceType()!=='fetch')return route.fallback();
   assert.deepEqual(req.postDataJSON(),input);mockQuotes++;
   return route.fulfill({status:200,contentType:'application/json',body:JSON.stringify({status:'ready',targetVersion:'a'.repeat(64),expectedCharacters:100,reusedSentences:0})});
  });
  await pg.goto(appOrigin+'/newsroom/stories/'+proposalSource+'/translation',{waitUntil:'domcontentloaded',timeout:20000});
  const panel=pg.locator('section').filter({has:pg.getByRole('heading',{name:/^Assisted translation$|^Traducción asistida$/})}).filter({has:pg.getByRole('button',{name:/Calculate verified character estimate|Calcular caracteres verificados/})}).last();
  const calculate=panel.getByRole('button',{name:/Calculate verified character estimate|Calcular caracteres verificados/});
  await calculate.waitFor({state:'visible',timeout:15000});
  check('preview-only browser hides execution until estimate',await panel.getByRole('button',{name:/Generate separate translation proposal|Generar propuesta de traducción separada/}).count()===0);
  await calculate.click();await panel.getByText(/Characters to reserve|Caracteres a reservar/).waitFor({state:'visible',timeout:15000});
  check('mocked quote rendered but provider confirmation and execution remain disabled',mockQuotes===1&&await panel.getByRole('checkbox').isDisabled()&&await panel.getByRole('button',{name:/Generate separate translation proposal|Generar propuesta de traducción separada/}).isDisabled());
  const glossaryPanel=pg.locator('section').filter({has:pg.getByRole('heading',{name:/^Applicable editorial terminology$|^Terminología editorial aplicable$/})}).last();
  await glossaryPanel.getByText('Sintético',{exact:false}).waitFor({state:'visible',timeout:15000});
  check('authorized browser renders scoped applicable terminology',await glossaryPanel.getByText('parking lot',{exact:true}).count()===0);
  await pg.setViewportSize({width:390,height:844});
  check('mobile preview and glossary remain accessible',await calculate.isVisible()&&await glossaryPanel.isVisible());
  const capsEndpoint=appOrigin+'/api/newsroom/translation-budget';
  const capsPost=(ctx,data,origin=appOrigin)=>ctx.request.post(capsEndpoint,{headers:{Origin:origin},data});
  const capEdit={expectedRevision:1,monthlyLimit:1700000,dailyActorLimit:100000,requestLimit:20000,reason:'Synthetic browser budget reduction'};
  check('cap endpoint rejects cross-origin and activation field',(await capsPost(previewContext,capEdit,'https://invalid.example')).status()===403&&(await capsPost(previewContext,{...capEdit,enabled:true})).status()===422);
  check('reader cannot update caps API',(await capsPost(previewReader,capEdit)).status()===403);
  await pg.route(capsEndpoint,route=>{const req=route.request();if(req.method()==='POST'&&req.resourceType()==='fetch')return route.continue();return route.fallback();});
  await pg.goto(appOrigin+'/newsroom/translation-settings',{waitUntil:'domcontentloaded',timeout:20000});
  await pg.getByRole('heading',{name:/^Translation character limits$|^Límites de caracteres de traducción$/}).waitFor({state:'visible',timeout:15000});
  await pg.getByLabel(/^(Monthly limit|Límite mensual)$/).fill(String(capEdit.monthlyLimit));
  await pg.getByLabel(/Reason for changing limits|Motivo del cambio de límites/).fill(capEdit.reason);
  const [capResponse]=await Promise.all([pg.waitForResponse(r=>r.url()===capsEndpoint&&r.request().method()==='POST',{timeout:15000}),pg.getByRole('button',{name:/Save character limits|Guardar límites de caracteres/}).click()]);
  check('actual Owner browser saves limits without activation',capResponse.status()===200&&(await capResponse.json()).revision===2);
  check('audited cap change retained',sql('budget cap audit',['-Atc',"select (exists(select 1 from newsroom_private.translation_budget_cap_events where revision=2 and actor="+uuid(users.owner.id)+" and next_limits->>'monthlyLimit'='1700000'))::text"])==='true');
  check('no additional reservation while preview-only server runs',sql('preview gate remains disabled',['-Atc',"select (not exists(select 1 from newsroom_private.translation_budget_settings where enabled))::text"])==='true'&&sql('preview reservations after',['-Atc','select count(*)::text from newsroom_private.translation_budget_reservations'])===reservationsBeforePreview);
 }finally{await previewContext.close();await previewReader.close();}
 mark('CT18 staged poll review tools: real authenticated owner and delegated scope');
 const newCopy={language:'en',question:'CT18 audited bypass fixture',options:['Yes','No'],opensAt:new Date(Date.now()-3600000).toISOString(),closesAt:new Date(Date.now()+86400000).toISOString(),cap:5};
 const newPoll=await owner.rpc('staff_change_poll',{p_action:'create',p_id:null,p_version:null,p_copy:newCopy});
 check('owner creates bypass fixture',!newPoll.error&&newPoll.data.status==='draft');
 const bypassArgs={p_id:newPoll.data.id,p_version:1,p_reason:'CT18 approved isolated editorial bypass fixture'};
 check('database gate rejects bypass by default',(await owner.rpc('staff_publish_poll_without_review',bypassArgs)).error?.code==='42501');
 const ownerControls=await owner.rpc('staff_read_owner_editorial_controls');
 check('Owner sees disabled workflow controls',!ownerControls.error&&ownerControls.data.revision===0&&ownerControls.data.pollBypassEnabled===false&&ownerControls.data.editorialEnabled===false);
 check('Reader cannot read Owner controls',(await reader.rpc('staff_read_owner_editorial_controls')).error?.code==='42501');
 const ownerSetting=await owner.rpc('staff_save_owner_editorial_controls',{p_expected:0,p_editorial:false,p_poll:true,p_reason:'Enable isolated poll bypass test'});
 check('Owner changes own workflow setting with audit',!ownerSetting.error&&ownerSetting.data.revision===1&&ownerSetting.data.pollBypassEnabled===true);
 check('Stale Owner control save rejected',(await owner.rpc('staff_save_owner_editorial_controls',{p_expected:0,p_editorial:true,p_poll:true,p_reason:'Stale isolated workflow change'})).error?.code==='40001');
 check('Reader cannot change Owner controls',(await reader.rpc('staff_save_owner_editorial_controls',{p_expected:1,p_editorial:true,p_poll:true,p_reason:'Unauthorized workflow change'})).error?.code==='42501');
 try{
  const workspace=await owner.rpc('staff_read_poll_workspace',{p_page:0,p_review_only:false});
  check('owner bypass eligibility projection',!workspace.error&&workspace.data.bypassIds.includes(newPoll.data.id));
  check('reader cannot read poll workspace',(await reader.rpc('staff_read_poll_workspace',{p_page:0,p_review_only:true})).error?.code==='42501');
  check('reader cannot bypass poll',(await reader.rpc('staff_publish_poll_without_review',bypassArgs)).error?.code==='42501');
  check('owner stale bypass rejected',(await owner.rpc('staff_publish_poll_without_review',{...bypassArgs,p_version:2})).error?.code==='40001');
  const out=await owner.rpc('staff_publish_poll_without_review',bypassArgs);
  check('owner audited direct poll publication',!out.error&&out.data.status==='published'&&out.data.version===2);
  check('bypass recorded separately from independent review',sql('poll bypass event',['-Atc',"select (exists(select 1 from newsroom_private.poll_events where poll_id="+uuid(newPoll.data.id)+" and action='publish_without_review' and reason is not null) and exists(select 1 from newsroom_private.polls where id="+uuid(newPoll.data.id)+" and reviewer is null))::text"])==='true');
 }finally{const disable=await owner.rpc('staff_save_owner_editorial_controls',{p_expected:1,p_editorial:false,p_poll:false,p_reason:'Restore disabled isolated poll bypass'});check('Owner restores workflow gate',!disable.error&&disable.data.revision===2&&!disable.data.pollBypassEnabled);}
 check('Owner changes audited and unrelated public gate preserved',sql('owner controls audit',['-Atc',"select ((select count(*) from newsroom_private.owner_editorial_control_events)=2 and not (select public_enabled from newsroom_private.poll_settings where singleton))::text"])==='true');
 report.success=true;
 }
 }
}catch(e){report.error=redact(e instanceof Error?e.message:String(e)).slice(0,500);throw new Error(report.error);}
finally{
 if(browser)await browser.close();
 if(app&&app.exitCode===null)app.kill('SIGTERM');
 checkpoint();
}
