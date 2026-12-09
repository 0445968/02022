/** Synthetic real-local service acceptance. Never run against a restored or hosted DB. */
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {spawnSync} from 'node:child_process';
import {writeFileSync} from 'node:fs';
import {resolve} from 'node:path';

export async function runModernOwnerAcceptance({sql,apply,quote,uuid,users,password,client,check,mark,apiOrigin,values,output,redact}){
 assert.equal(process.env.CI,'true');
 assert.equal(process.env.PCR_MODERN_OWNER_ACCEPTANCE,'yes');
 assert.match(apiOrigin,/^http:\/\/(localhost|127\.0\.0\.1):54321$/);
 const ownerId=users.owner.id, readerId=users.reader.id;
 const ownerUuid=uuid(ownerId);
 mark('PCR synthetic sole owner bootstrap and staged SQL');
 check('only synthetic fixture accounts and no staff enrolled',sql('fresh owner baseline',['-Atc',"select ((select count(*) from auth.users)=7 and (select count(*) from public.staff_memberships)=0 and (select count(*) from public.stories)=5)::text"])==='true');
 sql('sole owner fixture',['-f','-'],"begin; set local app.staff_reason='Synthetic PCR sole Owner acceptance'; insert into public.staff_memberships(auth_user_id,status,member_type,activated_at) values("+ownerUuid+",'active','employee',now()); insert into public.staff_member_roles(membership_id,role_preset_id) select m.id,p.id from public.staff_memberships m cross join public.staff_role_presets p where m.auth_user_id="+ownerUuid+" and p.role_key='owner'; commit;");
 const fingerprint=()=>sql('baseline fingerprint',['-Atc',"select encode(sha256(convert_to(coalesce(jsonb_agg(to_jsonb(s)-array['pcr_archive_original_at','pcr_feed_at'] order by s.id),'[]'::jsonb)::text,'UTF8')),'hex') from public.stories s"]);
 const baseline=fingerprint();
 for(const path of ['ct18_dashboard_metrics','ct21_dashboard_history','ct33_translation_dashboard_history','ct18_quick_links','pcr06_owner_editorial_publication'])apply('supabase/staged/'+path+'.sql');
 check('staged SQL preserves original story projection',fingerprint()===baseline);
 check('owner activation and archive default inactive',sql('inactive',['-Atc',"select (not exists(select 1 from newsroom_private.pcr_owner_release_settings))::text"])==='true');
 check('private activation and audit ACL',sql('ACL',['-Atc',"select (not has_table_privilege('authenticated','newsroom_private.pcr_owner_release_settings','INSERT') and not has_table_privilege('authenticated','newsroom_private.pcr_owner_publication_events','SELECT') and not has_function_privilege('anon','public.staff_pcr_publish_story(uuid,text,uuid,text,text)','EXECUTE'))::text"])==='true');
 sql('refresh schema',['-c',"notify pgrst,'reload schema'"]);
 await new Promise(r=>setTimeout(r,2000));
 const owner=client(),reader=client(),anonymous=client();
 for(const [role,c] of [['owner',owner],['reader',reader]]){
  const login=await c.auth.signInWithPassword({email:users[role].email,password});
  const fresh=await c.auth.getUser();
  check(role+' real Auth verified',!login.error&&!fresh.error&&fresh.data.user?.id===users[role].id);
 }
 const body={type:'doc',content:[{type:'paragraph',content:[{type:'text',text:'Synthetic editorial acceptance copy'}]}]};
 const reason='Synthetic PCR editorial publication';
 async function draft(original=null){
  const id=randomUUID();
  const row={id,slug:'pcr-'+id,headline:'Synthetic PCR article',body,status:'draft',language:'en',access_level:'public',author_id:users.legacy.id,created_by:ownerId,updated_by:ownerId,originally_published_at:original};
  const result=await owner.from('stories').insert(row).select('id').single();
  check('save draft preserving other byline',!result.error&&result.data?.id===id);
  return id;
 }
 async function command(id,kind='draft'){
  const state=await owner.rpc('staff_read_review',{p_story:id,p_kind:kind});
  check('read saved fingerprint',!state.error&&/^[a-f0-9]{64}$/.test(state.data?.fingerprint??''));
  return {p_story:id,p_kind:kind,p_request:randomUUID(),p_fingerprint:state.data.fingerprint,p_reason:reason};
 }
 const fresh=await draft(),historical=await draft('2001-01-01T00:00:00Z');
 const args=await command(fresh);
 check('inactive owner publishing denied',(await owner.rpc('staff_pcr_publish_story',args)).error?.code==='42501');
 sql('activate synthetic owner',['-f','-'],"insert into newsroom_private.pcr_owner_release_settings(owner_auth_id,activation_reason) values("+ownerUuid+",'Synthetic disposable acceptance activation');");
 check('owner eligibility enabled',(await owner.rpc('staff_pcr_can_publish',{p_story:fresh,p_kind:'draft'})).data===true);
 check('reader cannot publish',(await reader.rpc('staff_pcr_publish_story',args)).error?.code==='42501');
 check('anonymous cannot publish',!!(await anonymous.rpc('staff_pcr_publish_story',args)).error);
 check('ordinary direct REST publication blocked',!!(await owner.from('stories').update({status:'published',published_at:new Date().toISOString(),updated_by:ownerId}).eq('id',fresh).select('id')).error);
 check('historical publication disabled separately',(await owner.rpc('staff_pcr_publish_story',await command(historical))).error?.code==='42501');
 check('stale fingerprint blocked',(await owner.rpc('staff_pcr_publish_story',{...args,p_fingerprint:'0'.repeat(64)})).error?.code==='40001');
 sql('add active nonowner fixture',['-f','-'],"begin; set local app.staff_reason='Synthetic second staff denial'; insert into public.staff_memberships(auth_user_id,status,member_type,activated_at) values("+uuid(readerId)+",'active','employee',now()); commit;");
 check('second active membership disables owner exception',(await owner.rpc('staff_pcr_publish_story',args)).error?.code==='42501');
 sql('remove second active membership',['-f','-'],"begin; set local app.staff_reason='Restore synthetic sole owner'; delete from public.staff_memberships where auth_user_id="+uuid(readerId)+"; commit;");
 const result=await owner.rpc('staff_pcr_publish_story',args);
 check('owner publishes other-author draft',!result.error&&result.data?.method==='owner_editorial_publication');
 const replay=await owner.rpc('staff_pcr_publish_story',args);
 check('publication request replay idempotent',!replay.error&&JSON.stringify(replay.data)===JSON.stringify(result.data));
 check('conflicting replay blocked',(await owner.rpc('staff_pcr_publish_story',{...args,p_reason:'Different synthetic reason'})).error?.code==='40001');
 const visible=await anonymous.from('stories').select('id,published_at,pcr_feed_at,pcr_archive_original_at').eq('id',fresh).single();
 check('new article public and current',!visible.error&&visible.data?.pcr_feed_at===visible.data?.published_at&&visible.data?.pcr_archive_original_at===null);
 check('actual author and creator preserved',sql('byline',['-Atc',"select (author_id="+uuid(users.legacy.id)+" and created_by="+ownerUuid+")::text from public.stories where id="+uuid(fresh)])==='true');
 sql('activate archive fixture',['-f','-'],"update newsroom_private.pcr_owner_release_settings set archive_enabled=true where singleton;");
 const h=await owner.rpc('staff_pcr_publish_story',await command(historical));
 check('historical publication accepted',!h.error&&h.data?.status==='published');
 check('archive chronology, actual timestamp and no new notice',sql('archive checks',['-Atc',"select (s.pcr_feed_at='2001-01-01T00:00:00Z'::timestamptz and s.published_at>now()-interval '1 hour' and not exists(select 1 from newsroom_private.reader_notice_events n where n.story_id=s.id and n.kind='story'))::text from public.stories s where s.id="+uuid(historical)])==='true');
 check('archive visible through real anon REST',!(await anonymous.from('stories').select('id').eq('id',historical).single()).error);
 check('archive marker cannot be forged',!!(await owner.from('stories').update({pcr_archive_original_at:null,updated_by:ownerId}).eq('id',historical).select('id')).error);
 mark('PCR manual linked historical translation');
 const link=await owner.rpc('staff_read_story_translation',{p_story:historical});
 check('source translation state',!link.error&&typeof link.data?.sourceFingerprint==='string');
 const translation=await owner.rpc('staff_create_story_translation',{p_source:historical,p_expected:link.data.sourceFingerprint,p_headline:'Artículo sintético',p_request:randomUUID(),p_reason:'Synthetic manual historical translation'});
 check('linked Spanish draft created',!translation.error&&translation.data?.targetLanguage==='es');
 const tid=translation.data.targetId;
 check('blank translation cannot publish',!!(await owner.rpc('staff_pcr_publish_story',await command(tid))).error);
 const edit=await owner.from('stories').update({body,updated_by:ownerId}).eq('id',tid).select('id').single();
 check('saved translated body',!edit.error);
 const tp=await owner.rpc('staff_pcr_publish_story',await command(tid));
 check('current translated historical article publishes',!tp.error&&tp.data?.status==='published');
 check('linked archive inherits original date',sql('translation date',['-Atc',"select (pcr_archive_original_at='2001-01-01T00:00:00Z'::timestamptz)::text from public.stories where id="+uuid(tid)])==='true');
 const pairs=await anonymous.rpc('public_story_translation_pairs',{p_ids:[historical,tid]});
 check('public bilingual relationship available',!pairs.error&&Array.isArray(pairs.data)&&pairs.data.length===2&&pairs.data.some(p=>p.storyId===historical&&p.counterpart?.id===tid&&p.counterpart?.language==='es')&&pairs.data.some(p=>p.storyId===tid&&p.counterpart?.id===historical&&p.counterpart?.language==='en'));
 mark('PCR standalone task, real Storage and dashboard');
 const member=await owner.from('staff_memberships').select('id').eq('auth_user_id',ownerId).single();
 check('verified owner membership',!member.error&&!!member.data?.id);
 const task=await owner.rpc('staff_change_work_assignment',{p_command:{action:'create',assignmentId:null,expectedRevision:0,requestId:randomUUID(),reason:'Synthetic standalone owner task',details:{title:'PCR personal task',activity:'research',coverage:null,storyId:null,assigneeIds:[member.data.id],priority:'high',dueAt:new Date(Date.now()+86400000).toISOString(),notes:'Synthetic only'}}});
 check('owner creates personal task',!task.error&&task.data?.revision===1);
 const personal=await owner.rpc('staff_read_work_assignments',{p_mode:'personal',p_page:0,p_id:task.data.id});
 check('personal task readable',!personal.error&&personal.data?.items?.[0]?.id===task.data.id);
 const overview=await owner.rpc('staff_read_work_assignment_overview',{p_mode:'personal',p_start:null,p_end:null,p_attention:false,p_page:0});
 check('personal overview includes task',!overview.error&&overview.data?.counts?.total===1);
 const bytes=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aW1cAAAAASUVORK5CYII=','base64');
 const object='uploads/pcr-'+randomUUID()+'.png';
 const upload=await owner.storage.from('media').upload(object,bytes,{contentType:'image/png',upsert:false});
 check('real owner media upload',!upload.error);
 const download=await owner.storage.from('media').download(object);
 check('exact uploaded bytes',!download.error&&Buffer.compare(Buffer.from(await download.data.arrayBuffer()),bytes)===0);
 check('reader cannot upload media',!!(await reader.storage.from('media').upload('uploads/pcr-denied-'+randomUUID()+'.png',bytes,{contentType:'image/png',upsert:false})).error);
 for(const [rpc,params] of [['staff_read_dashboard_metrics',{p_mode:'team'}],['staff_read_dashboard_acquisition',{}],['staff_read_quick_links',{}],['staff_read_translation_dashboard_history',{}]]){
  const read=await owner.rpc(rpc,params);check('owner staged RPC '+rpc,!read.error&&read.data!==null);
 }
 check('no private publication permits retained',sql('permit cleanup',['-Atc',"select (not exists(select 1 from newsroom_private.publication_permits))::text"])==='true');
 mark('PCR exact local application build');
 const flags={DEV_AUTH_BYPASS:'false',CT_OWNER_LAUNCH_MODE:'false',CT_STAFF_ACCESS_V2_ENABLED:'true',CT_STAFF_ONBOARDING_ENABLED:'true',CT_STORY_TYPES_ENABLED:'true',CT_STORY_REVIEW_ENABLED:'true',CT_REVIEWED_PUBLICATION_ENABLED:'true',CT_EDITORIAL_PRIVILEGES_ENABLED:'true',CT_PCR_OWNER_EDITORIAL_PUBLICATION_ENABLED:'true',CT_STORY_TRANSLATIONS_ENABLED:'true',CT_WORK_ASSIGNMENTS_ENABLED:'true',CT_WORK_OVERVIEW_ENABLED:'true',CT_WORK_SEARCH_ENABLED:'true',CT_EDITORIAL_CALENDAR_ENABLED:'true',CT_HOMEPAGE_HISTORY_ENABLED:'true',CT_HOMEPAGE_VISIBILITY_ENABLED:'true',CT_NEWSROOM_DASHBOARD_METRICS_ENABLED:'true',CT_NEWSROOM_QUICK_LINKS_ENABLED:'true',CT_REVIEWED_SCHEDULING_ENABLED:'false',CT_TRANSLATION_WORKER_ENABLED:'false',CT_TRANSLATION_AZURE_APPROVED:'false'};
 const env=Object.fromEntries(Object.entries(process.env).filter(([key])=>!key.startsWith('CT_')&&!key.startsWith('VERCEL')&&!/SUPABASE|DATABASE_URL|RESEND|CRON_SECRET|STRIPE|SMTP|AZURE|PGPASSWORD/.test(key)));
 Object.assign(env,flags,{NEXT_PUBLIC_SUPABASE_URL:apiOrigin,NEXT_PUBLIC_SUPABASE_ANON_KEY:values.ANON_KEY,SUPABASE_SERVICE_ROLE_KEY:values.SERVICE_ROLE_KEY});
 const build=spawnSync(process.execPath,['node_modules/next/dist/bin/next','build','--webpack'],{env,encoding:'utf8',timeout:300000,maxBuffer:16*1024*1024});
 writeFileSync(resolve(output,'pcr-build.log'),redact((build.stdout??'')+(build.stderr??'')));
 check('modern owner Next application build',build.status===0);
 // Browser acceptance and actual-backup staged rehearsal are separate gates.
}
