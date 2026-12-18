/** Exact existing release public availability, synthetic local services only. */
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {spawn,spawnSync} from 'node:child_process';
import {writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {POST_CUTOVER} from './pcr-unified-local-schema.mjs';

export async function seedExistingReleaseHomepage({sql,quote,uuid,users,service,check,mark,apiOrigin}){
 assert.equal(process.env.CI,'true');
 assert.equal(process.env.PCR_EXISTING_RELEASE_ACCEPTANCE,'yes');
 assert.equal(process.env.PCR_MODERN_OWNER_ACCEPTANCE,'yes');
 assert.equal(process.env.PCR_UNIFIED_HISTORICAL_ACCEPTANCE,'no');
 assert.match(apiOrigin,/^http:\/\/(localhost|127\.0\.0\.1):54321$/);
 check('legacy fixture has no modern publication guard yet',sql('legacy seed boundary',['-Atc',"select (to_regclass('public.staff_memberships') is null and to_regprocedure('newsroom_private.guard_reviewed_live_story()') is null and (select count(*) from public.stories)=5)::text"])==='true');
 mark('Seed existing public homepage and real Storage bytes in legacy fixture (before forward migrations)');
 const id=randomUUID(),hiddenId=randomUUID(),object='uploads/pcr-home-smoke-'+id+'.png',hiddenObject='uploads/pcr-home-hidden-'+hiddenId+'.png';
 const bytes=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAACAAAAAYCAIAAAAUMWhjAAAAJElEQVR4nGMQSqmiKWIYtWDUglELRi0YtWDUglELRi0YGhYAAFDf0B8K09+iAAAAAElFTkSuQmCC','base64');
 const upload=await service.storage.from('media').upload(object,bytes,{contentType:'image/png',upsert:false});
 check('real isolated Storage API upload',!upload.error);
 const delivery=apiOrigin+'/storage/v1/object/public/media/'+object;
 const canonical='https://synthetic-pcr-fixture-000000.supabase.co/storage/v1/object/public/media/'+object;
 const hiddenCanonical='https://synthetic-pcr-fixture-000000.supabase.co/storage/v1/object/public/media/'+hiddenObject;
 const owner=uuid(users.legacy.id);
 const mid=uuid(id),hid=uuid(hiddenId);
 // These are pre-existing historical rows in a disposable legacy schema.
 // Modern publication guards must never be circumvented to set up fixtures.
 sql('legacy approved and draft synthetic catalog plus story placement',['-f','-'],`
 begin;
 insert into public.media_assets(id,url,storage_path,file_name,mime_type,width,height,file_size,alt_text,credit,uploaded_by,status,rights_status,approved_by,approved_at)
 values(${mid},${quote(canonical)},${quote(object)},'smoke.png','image/png',32,24,${bytes.length},'Synthetic homepage cover','Synthetic photographer',${owner},'approved','owned',${owner},now()),
 (${hid},${quote(hiddenCanonical)},${quote(hiddenObject)},'hidden.png','image/png',32,24,${bytes.length},'Synthetic private draft','Synthetic photographer',${owner},'draft','unknown',null,null);
 update public.stories set language='en',featured_image_id=${mid} where slug='ct15-public';
 update public.stories set language='es',access_level='public',featured_image_id=${mid} where slug='ct15-registered';
 insert into public.homepage_slots(slot,story_id,position) select 'lead',id,0 from public.stories where slug='ct15-public';
 insert into public.homepage_slots(slot,story_id,position) select 'top_left',id,0 from public.stories where slug='ct15-registered';
 commit;`);
 check('legacy fixture public stories and placements prepared',sql('legacy placement seed',['-Atc',"select ((select count(*) from public.stories where slug in ('ct15-public','ct15-registered') and status='published' and access_level='public' and featured_image_id="+mid+")=2 and (select count(*) from public.homepage_slots where active)=2)::text"])==='true');
 return Object.freeze({id,hiddenId,bytes,delivery,canonical});
}

export async function runModernOwnerAcceptance({sql,apply,quote,uuid,users,client,service,existingReleaseFixture,check,mark,apiOrigin,appOrigin,values,output,redact}){
 assert.equal(process.env.CI,'true');
 assert.equal(process.env.PCR_EXISTING_RELEASE_ACCEPTANCE,'yes');
 assert.equal(process.env.PCR_MODERN_OWNER_ACCEPTANCE,'yes');
 assert.equal(process.env.PCR_UNIFIED_HISTORICAL_ACCEPTANCE,'no');
 assert.match(apiOrigin,/^http:\/\/(localhost|127\.0\.0\.1):54321$/);
 assert.equal(appOrigin,'http://localhost:3016');
 const head=spawnSync('git',['rev-parse','HEAD'],{encoding:'utf8'});
 assert.equal(head.status,0);
 assert.equal(head.stdout.trim(),'6d2cee9365f048a6299873f3876f764165b2ac66');
 const fp=()=>sql('synthetic original projection',['-Atc',"select encode(sha256(convert_to(coalesce(jsonb_agg(to_jsonb(s)-array['pcr_archive_original_at','pcr_feed_at'] order by s.id),'[]'::jsonb)::text,'UTF8')),'hex') from public.stories s"]);
 const baseline=fp();
 mark('Existing release only: local baseline staged dependencies');
 for(const path of ['ct18_dashboard_metrics','ct21_dashboard_history','ct33_translation_dashboard_history','ct18_quick_links','pcr06_owner_editorial_publication'].map(n=>'supabase/staged/'+n+'.sql').concat(POST_CUTOVER,['ct_podcast_distribution_controls','ct_podcast_initial_scheduling','ct_podcast_playback_analytics','ct_multimedia_maintenance','ct_podcast_show_distribution_metadata'].map(n=>'supabase/staged/'+n+'.sql'))){
  assert.ok(!path.includes('/unified_'));
  apply(path);check('synthetic story projection preserved '+path,fp()===baseline);
 }
 check('no unified tables introduced',sql('no unified tables',['-Atc',"select (not exists(select 1 from pg_tables where schemaname in ('public','newsroom_private') and (tablename like 'unified_%' or tablename in ('story_video_releases','story_video_release_files','recording_version_releases'))))::text"])==='true');
 check('raw media anonymous access stays denied',sql('media acl',['-Atc',"select (not has_table_privilege('anon','public.media_assets','select') and has_table_privilege('anon','public.media_public_assets','select'))::text"])==='true');
 mark('Verify existing synthetic public data and unchanged modern publication guard');
 const {id,hiddenId,bytes,delivery,canonical}=existingReleaseFixture;
 const mid=uuid(id);
 check('both legacy placements and approved image survived forward SQL',sql('public fixture intact',['-Atc',"select ((select count(*) from public.stories where slug in ('ct15-public','ct15-registered') and status='published' and access_level='public' and featured_image_id="+mid+")=2 and (select count(*) from public.homepage_slots where active)=2)::text"])==='true');
 // The previous run hit this protection: prove the denial is intentional.
 // The attempted mutation is confined to a subtransaction on synthetic data;
 // even an unexpected success raises and aborts. No trigger or ACL changes.
 sql('modern live story guard negative probe',['-f','-'],`
 do $probe$
 begin
  begin
   update public.stories set headline='Must never become public' where slug='ct15-public';
   raise exception 'Unreviewed live story mutation unexpectedly succeeded';
  exception when insufficient_privilege then
   if sqlerrm <> 'Live story changes require reviewed publication' then raise; end if;
  end;
 end $probe$;`);
 check('unreviewed live story change denied without changing protected projection',fp()===baseline);
 sql('refresh local REST schema',['-c',"notify pgrst,'reload schema'"]);
 await new Promise(r=>setTimeout(r,2000));
 const anonymous=client();
 const raw=await anonymous.from('media_assets').select('id').eq('id',id);
 check('real anonymous REST direct private table denied',raw.error?.code==='42501');
 const oldEmbedded=await anonymous.from('homepage_slots').select('story:stories!homepage_slots_story_id_fkey(featured_image:media_assets!stories_featured_image_id_fkey(id,url,alt_text))').eq('active',true);
 check('old embedded public homepage query rejected by actual REST',oldEmbedded.error?.code==='42501');
 const projection=await anonymous.from('media_public_assets').select('id,url,alt_text,credit').in('id',[id,hiddenId]);
 check('real anonymous REST approved-only media projection',!projection.error&&projection.data?.length===1&&projection.data[0]?.id===id&&projection.data[0]?.url===canonical);
 const slots=await anonymous.from('homepage_slots').select('story_id').eq('slot','lead');
 check('real anonymous REST public placement exists',!slots.error&&slots.data?.length===1);
 const file=await fetch(delivery,{redirect:'error',signal:AbortSignal.timeout(10000)});
 check('real public Storage exact bytes',file.ok&&Buffer.compare(Buffer.from(await file.arrayBuffer()),bytes)===0);
 mark('Build exact existing release runtime with modern public-media path');
 const flags={DEV_AUTH_BYPASS:'false',CT_OWNER_LAUNCH_MODE:'false',CT_STAFF_ACCESS_V2_ENABLED:'true',CT_STAFF_ONBOARDING_ENABLED:'true',CT_READER_ACCOUNT_ENABLED:'true',CT_STORY_TYPES_ENABLED:'true',CT_STORY_REVIEW_ENABLED:'true',CT_REVIEWED_PUBLICATION_ENABLED:'true',CT_EDITORIAL_PRIVILEGES_ENABLED:'true',CT_PCR_OWNER_EDITORIAL_PUBLICATION_ENABLED:'true',CT_STORY_TRANSLATIONS_ENABLED:'true',CT_WORK_ASSIGNMENTS_ENABLED:'true',CT_WORK_OVERVIEW_ENABLED:'true',CT_WORK_SEARCH_ENABLED:'true',CT_EDITORIAL_CALENDAR_ENABLED:'true',CT_HOMEPAGE_HISTORY_ENABLED:'true',CT_HOMEPAGE_VISIBILITY_ENABLED:'true',CT_NEWSROOM_DASHBOARD_METRICS_ENABLED:'true',CT_NEWSROOM_QUICK_LINKS_ENABLED:'true',CT_REVIEWED_SCHEDULING_ENABLED:'false',CT_TRANSLATION_WORKER_ENABLED:'false',CT_TRANSLATION_AZURE_APPROVED:'false',CT_MEDIA_PRIVATE_DRAFTS_ENABLED:'true'};
 const env=Object.fromEntries(Object.entries(process.env).filter(([key])=>!key.startsWith('CT_')&&!key.startsWith('VERCEL')&&!/SUPABASE|DATABASE_URL|RESEND|CRON_SECRET|STRIPE|SMTP|AZURE|PGPASSWORD/.test(key)));
 Object.assign(env,flags,{NEXT_PUBLIC_SUPABASE_URL:apiOrigin,NEXT_PUBLIC_SUPABASE_ANON_KEY:values.ANON_KEY,SUPABASE_SERVICE_ROLE_KEY:values.SERVICE_ROLE_KEY});
 const build=spawnSync(process.execPath,['node_modules/next/dist/bin/next','build','--webpack'],{env,encoding:'utf8',timeout:300000,maxBuffer:16*1024*1024});
 const buildLog=redact((build.stdout??'')+(build.stderr??''));
 writeFileSync(resolve(output,'existing-release-build.log'),buildLog);
 if(build.status!==0)console.error(buildLog.split('\n').filter(x=>/error TS\d+|Type error:|Failed to |Error:|Module not found/i.test(x)).slice(-12).map(x=>x.slice(0,500)).join('\n'));
 check('exact existing release build',build.status===0);
 const app=spawn(process.execPath,['node_modules/next/dist/bin/next','start','--hostname','localhost','--port','3016'],{env,stdio:['ignore','pipe','pipe']});
 const logs=[],errors=[];
 for(const stream of [app.stdout,app.stderr])stream.on('data',chunk=>logs.push(redact(chunk.toString()).slice(0,10000)));
 let browser;
 try{
  let ready=false;
  for(let i=0;i<80;i++){
   try{const r=await fetch(appOrigin+'/en',{signal:AbortSignal.timeout(1500)});if(r.ok){ready=true;break;}}catch{}
   await new Promise(r=>setTimeout(r,500));
  }
  check('existing release server ready (not a content assertion)',ready);
  const {chromium}=await import(pathToFileURL(resolve(process.env.CT15_PLAYWRIGHT_MODULE)).href);
  browser=await chromium.launch({headless:true});
  const ctx=await browser.newContext({viewport:{width:1440,height:900},serviceWorkers:'block'});
  try{
   // The only off-origin URL admitted is the exact synthetic catalog URL. Its
   // bytes are delivered by the real local Storage endpoint, never the internet.
   await ctx.route('**/*',route=>{
    const u=new URL(route.request().url());
    if(u.href===canonical&&route.request().method()==='GET')return route.fulfill({status:302,headers:{location:delivery,'cache-control':'no-store'}});
    return [appOrigin,apiOrigin].includes(u.origin)?route.continue():route.abort();
   });
   const page=await ctx.newPage();page.setDefaultTimeout(15000);
   page.on('pageerror',e=>errors.push(redact(e.message).slice(0,300)));
   for(const [locale,slug,headline] of [['en','ct15-public','CT15 public story'],['es','ct15-registered','CT15 registered story']]){
    const path='/'+locale;
    const response=await page.goto(appOrigin+path,{waitUntil:'domcontentloaded',timeout:25000});
    check(locale+' homepage HTTP and path',!!response?.ok()&&new URL(page.url()).pathname===path);
    const link=page.locator('a[href="/'+locale+'/article/'+slug+'"]').filter({hasText:headline}).first();
    await link.waitFor({state:'visible',timeout:15000});
    check(locale+' homepage actual published article rendered',await link.isVisible());
    check(locale+' homepage no server exception marker',!(await page.locator('body').innerText()).includes('Application error: a server-side exception'));
    const image=page.locator('img[src="'+canonical+'"]').first();
    await image.scrollIntoViewIfNeeded();
    await page.waitForFunction(url=>[...document.images].some(i=>i.getAttribute('src')===url&&i.complete&&i.naturalWidth===32),canonical,{timeout:15000});
    check(locale+' homepage approved Storage image decodes',await image.isVisible());
    const article=await page.goto(appOrigin+'/'+locale+'/article/'+slug,{waitUntil:'domcontentloaded',timeout:25000});
    const heading=page.getByRole('heading',{level:1,name:headline,exact:true});
    await heading.waitFor({state:'visible'});
    check(locale+' article public browser render',!!article?.ok()&&await heading.isVisible());
   }
   check('no browser JavaScript errors',errors.length===0);
   check('no private media_assets denial in newer runtime logs',!logs.join('\n').includes('permission denied for table media_assets'));
  }finally{await ctx.close();}
 }finally{
  writeFileSync(resolve(output,'existing-release-runtime.log'),logs.join('\n'));
  writeFileSync(resolve(output,'existing-release-browser-errors.json'),JSON.stringify(errors));
  try{if(browser)await browser.close();}finally{if(app.exitCode===null)app.kill('SIGTERM');}
 }
}
