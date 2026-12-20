/** Real browser acceptance after successful synthetic service checks. */
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {pathToFileURL} from 'node:url';
import {resolve} from 'node:path';
import {writeFileSync} from 'node:fs';

export async function runModernOwnerBrowser({env,apiOrigin,appOrigin,users,password,check,output,redact,browserDraft,historical,tid,sql,uuid,unified=false,recordingClients=null}){
 assert.equal(process.env.CI,'true');
 assert.equal(process.env.PCR_MODERN_OWNER_ACCEPTANCE,'yes');
 assert.equal(appOrigin,'http://localhost:3016');
 assert.match(apiOrigin,/^http:\/\/(localhost|127\.0\.0\.1):54321$/);
 const app=spawn(process.execPath,['node_modules/next/dist/bin/next','start','--hostname','localhost','--port','3016'],{env,stdio:['ignore','pipe','pipe']});
 let browser;
 const runtime=[],timings=[],fixtureMedia=new Map(),phaseErrors=[];
 // Each synthetic phase keeps its own failing assertion; a failure no longer
 // suppresses the unrelated acceptance group later in the same isolated run.
 async function phase(label,fn){try{return await fn();}catch(error){phaseErrors.push(label);console.error('PHASE FAILED '+label+': '+redact(error instanceof Error?error.message:String(error)).slice(0,420));try{check('independent phase '+label+' completed',false);}catch{/* aggregate at the end */}return undefined;}}
 function registerFixtureMedia(canonical,delivery){const url=new URL(canonical),local=new URL(delivery);assert.equal(url.origin,'https://synthetic-pcr-fixture-000000.supabase.co');assert.equal(local.origin,apiOrigin);assert.equal(url.pathname,local.pathname);assert.ok(url.pathname.startsWith('/storage/v1/object/public/media/'));assert.ok(!url.search&&!local.search&&!url.hash&&!local.hash);fixtureMedia.set(canonical,delivery);}
 // All browser waits are bounded; avoid waiting on response bodies from a
 // mutation that triggers immediate UI navigation or revalidation.
 async function bounded(label,promise,ms=15000){let timer;try{return await Promise.race([promise,new Promise((_,reject)=>{timer=setTimeout(()=>reject(new Error(label+' timed out')),ms);})]);}finally{clearTimeout(timer);}}
 const json=(label,response)=>bounded(label,response.json());
 const log=c=>{const msg=redact(c);if(msg.trim())console.log(msg.slice(0,1000));};
 app.stdout.on('data',log);app.stderr.on('data',log);
 try{
  let ready=false;
  for(let i=0;i<80;i++){try{if((await fetch(appOrigin+'/en',{signal:AbortSignal.timeout(1500)})).ok){ready=true;break;}}catch{}await new Promise(r=>setTimeout(r,500));}
  check('modern owner built application serves public homepage',ready);
  const {chromium}=await import(pathToFileURL(resolve(process.env.CT15_PLAYWRIGHT_MODULE)).href);
  browser=await chromium.launch({headless:true});
  async function contextFor(role){
   const ctx=await browser.newContext({viewport:{width:1440,height:900},serviceWorkers:'block'});
   await ctx.route('**/*',route=>{const u=new URL(route.request().url());const local=fixtureMedia.get(u.href);if(local&&route.request().method()==='GET')return route.fulfill({status:302,headers:{location:local,'cache-control':'no-store'}});return [appOrigin,apiOrigin].includes(u.origin)?route.continue():route.abort();});
   const page=await ctx.newPage();page.setDefaultTimeout(20000);
   page.on('pageerror',e=>runtime.push(redact(e.message).slice(0,200)));
   if(role){
    await page.goto(appOrigin+'/en/auth/sign-in?next=%2Faccount',{waitUntil:'domcontentloaded'});
    await page.locator('#email').fill(users[role].email);await page.locator('#password').fill(password);
    await page.locator('form button[type="submit"]').click();
    await page.waitForURL(u=>u.origin===appOrigin&&u.pathname==='/account',{timeout:25000});
    await page.locator('#account-main').waitFor({state:'visible'});
    const profile=await ctx.request.get(appOrigin+'/api/account/profile');
    check(role+' real browser authenticated profile (HTTP '+profile.status()+')',profile.ok()&&(await json('account profile response',profile)).email===users[role].email);
   }
   return {ctx,page};
  }
  const {ctx,page}=await contextFor('owner');
  try{
   const setup=await ctx.request.get(appOrigin+'/api/newsroom/onboarding');
   check('owner onboarding API available',setup.ok());
   const state=await json('onboarding state',setup);
   if(!state.profile){
    const saved=await ctx.request.post(appOrigin+'/api/newsroom/onboarding',{headers:{Origin:appOrigin},data:{expectedRevision:0,displayName:'Synthetic PCR Owner',locale:'en',bylineRequested:false,acknowledgedVersion:1,confirmed:true}});
    check('cookie-authenticated owner onboarding',saved.ok()&&(await json('onboarding save response',saved)).profile?.locale==='en');
   }
   for(const path of ['/newsroom','/newsroom/stories','/newsroom/media','/newsroom/authors','/newsroom/assignments','/newsroom/schedule','/newsroom/page-editor']){
    const start=performance.now();
    const res=await page.goto(appOrigin+path,{waitUntil:'load'});
    await page.locator('#newsroom-main').waitFor({state:'visible'});
    check('modern owner route '+path,!!res?.ok()&&new URL(page.url()).pathname===path);
    timings.push({path,elapsedMs:Math.round(performance.now()-start)});
   }
   if(unified){
    await page.locator('#shorts-playlist').waitFor({state:'visible'});
    const revBefore=sql('preview layout before',['-Atc',"select revision from newsroom_private.homepage_revision where singleton"]);
    await page.getByRole('button',{name:'Preview draft homepage',exact:true}).click();
    const preview=page.getByRole('dialog',{name:'Draft homepage preview'});
    await preview.waitFor({state:'visible'});
    await preview.getByText('Loading preview…',{exact:true}).waitFor({state:'hidden',timeout:20000});
    check('owner draft preview loads actual homepage content without publishing',await preview.locator('.ct-home-section').count()>0);
    await preview.getByRole('button',{name:'Back to editor',exact:true}).click();
    await preview.waitFor({state:'hidden'});
    check('preview leaves versioned layout untouched',revBefore===sql('preview layout after',['-Atc',"select revision from newsroom_private.homepage_revision where singleton"]));
   }
   check('team and review navigation hidden',await page.locator('nav a[href="/newsroom/team"],nav a[href="/newsroom/reviews"]').count()===0);
   check('personal assignments remains in navigation',await page.locator('nav a[href="/newsroom/assignments"]').count()>0);
   await page.goto(appOrigin+'/newsroom/assignments',{waitUntil:'load'});
   await page.getByRole('button',{name:'All tasks',exact:true}).waitFor({state:'visible'});
   await page.getByRole('button',{name:'New assignment',exact:true}).click();
   const details=page.getByRole('region',{name:'Assignment details',exact:true});
   await details.getByLabel('Title',{exact:true}).fill('PCR browser personal task');
   await details.getByLabel('Reason for change',{exact:true}).fill('Synthetic owner browser task creation');
   const save=details.getByRole('button',{name:'Save assignment',exact:true});
   check('personal task auto-assignee selected',await save.isEnabled());
   const [taskResponse]=await Promise.all([page.waitForResponse(r=>r.url()===appOrigin+'/api/newsroom/assignments'&&r.request().method()==='POST'),save.click()]);
   check('personal task form saved through real browser API',taskResponse.ok());
   // The prior run stalled after the response headers. Independently verify
   // the committed row, then use the actual personal list rather than read
   // the original mutation response or reuse an older Auth client.
   check('browser task persisted to database',sql('browser task persistence',['-Atc',"select (count(*)=1)::text from newsroom_private.work_assignments where title='PCR browser personal task' and created_by="+uuid(users.owner.id)])==='true');
   console.log('STAGE PCR browser personal-list verification');
   await page.goto(appOrigin+'/newsroom/assignments?mode=personal',{waitUntil:'domcontentloaded',timeout:20000});
   await page.getByText('PCR browser personal task',{exact:true}).first().waitFor({state:'visible',timeout:20000});
   check('browser task persisted to owner personal list',true);
   const historicalSuite=unified?await import('./pcr-unified-historical-browser.mjs'):null;
   const historicalUploads=historicalSuite?await phase('historical draft and image intake',()=>historicalSuite.prepareHistoricalUploads({ctx,page,appOrigin,apiOrigin,users,check,sql,uuid,json,anonKey:env.NEXT_PUBLIC_SUPABASE_ANON_KEY,registerFixtureMedia})):null;
   const historicalPublished=[];
   console.log('STAGE PCR browser publication confirmation');
   const publishInBrowser=async (storyId,archived=false,kind='draft')=>{
   await page.goto(appOrigin+'/newsroom/stories/'+storyId+'/edit',{waitUntil:'load'});
   if(archived){await page.getByText('Synthetic archived newsroom acceptance copy',{exact:true}).first().waitFor({state:'visible'});check('saved historical article reopens in editor',true);}
   const review=page.getByRole('button',{name:'Publish article',exact:true});
   const saveResponses=[];
   const observe=r=>{const url=new URL(r.url());if(url.origin===appOrigin&&url.pathname.startsWith('/api/stories/'+storyId)&&r.request().method()==='PUT')saveResponses.push({status:r.status(),route:url.pathname.endsWith('/revision')?'revision':'story'});};
   page.on('response',observe);
   try{
    await review.waitFor({state:'visible'});await review.click();
    await page.getByRole('dialog').getByRole('button',{name:'Confirm',exact:true}).waitFor({state:'visible',timeout:20000});
   }catch(error){console.error('REVIEW navigation diagnostic '+JSON.stringify({kind,archived,saveResponses,stillEditing:new URL(page.url()).pathname.endsWith('/edit'),visibleSaveErrors:await page.getByText('Invalid original publication date.',{exact:true}).count()}));throw error;}
   finally{page.off('response',observe);}
   const confirmation=page.getByRole('dialog');
   check('owner confirmation without a written reason',await confirmation.getByLabel('Publication reason').count()===0);
   check('optional preview and dismiss available',await confirmation.getByRole('button',{name:'Preview',exact:true}).isVisible()&&await confirmation.getByRole('button',{name:'Dismiss',exact:true}).isVisible());
   const preview=await page.context().newPage();
   try{
    const response=await preview.goto(appOrigin+'/newsroom/stories/'+storyId+'/preview'+(kind==='revision'?'?revision=1':''),{waitUntil:'domcontentloaded'});
    check('saved publication preview opens',response?.ok()&&new URL(preview.url()).pathname==='/newsroom/stories/'+storyId+'/preview');
   }finally{await preview.close();}
   const [pub]=await Promise.all([page.waitForResponse(r=>r.url()===appOrigin+'/api/newsroom/stories/'+storyId+'/publish-own'&&r.request().method()==='POST'),page.getByRole('dialog').getByRole('button',{name:'Confirm',exact:true}).click()]);
   check('actual browser owner '+kind+' publication API (HTTP '+pub.status()+')',pub.ok());
   check('browser publication committed in database',sql('browser publication persistence',['-Atc',"select (status='published' and access_level='public')::text from public.stories where id="+uuid(storyId)])==='true');
   };
   const ordinaryPublished=await phase('ordinary owner browser publication',async()=>{await publishInBrowser(browserDraft);return true;});
   if(historicalUploads){
    for(const draft of historicalUploads.drafts){
     const published=await phase('historical '+draft.storyType+' browser publication',async()=>{await publishInBrowser(draft.id,true);await historicalSuite.verifyHistoricalPublication({draft,sql,uuid,check});return true;});
     if(published)historicalPublished.push(draft);
    }
    // Exercise a real saved historical update without changing the live
    // chronology, byline, media references or publication timestamp.
    const revised=historicalPublished.find(d=>d.storyType==='news_report');
    if(revised)await phase('historical news revision',async()=>{
    const publishedAt=sql('before archive revision',['-Atc','select published_at::text from public.stories where id='+uuid(revised.id)]);
    const headline=revised.headline+' corrected';
    const storedDate=sql('archive exact original date before revision',['-Atc',"select to_jsonb(originally_published_at)#>>'{}' from public.stories where id="+uuid(revised.id)]);
    const invalidRevision=await ctx.request.put(appOrigin+'/api/stories/'+revised.id+'/revision',{headers:{Origin:appOrigin},data:{headline,originallyPublishedAt:'2001-02-30T12:00:00+00:00'}});
    check('invalid historical revision timestamp denied',invalidRevision.status()===422);
    const response=await ctx.request.put(appOrigin+'/api/stories/'+revised.id+'/revision',{headers:{Origin:appOrigin},data:{headline,originallyPublishedAt:storedDate}});
    check('cookie-authenticated historical revision save (HTTP '+response.status()+')',response.ok());
    check('historical revision stays private before review',sql('unpublished historical revision',['-Atc',"select (s.headline<>r.headline and s.published_at is not null and s.originally_published_at is not distinct from r.originally_published_at and r.featured_image_id=s.featured_image_id and r.author_id=s.author_id)::text from public.stories s join public.story_revisions r on r.story_id=s.id where s.id="+uuid(revised.id)])==='true');
    await publishInBrowser(revised.id,true,'revision');
    revised.headline=headline;
    await historicalSuite.verifyHistoricalPublication({draft:revised,sql,uuid,check});
    check('historical update preserves original live timestamp',sql('after archive revision',['-Atc','select published_at::text from public.stories where id='+uuid(revised.id)])===publishedAt);
    });
   }
   console.log('STAGE PCR browser reader boundary and public pages');
   await phase('reader browser boundary',async()=>{
   const reader=await contextFor('reader');
   try{
    await reader.page.goto(appOrigin+'/newsroom',{waitUntil:'load'});
    await reader.page.waitForURL(u=>u.pathname==='/newsroom/denied');
    check('reader denied newsroom browser shell',await reader.page.locator('#newsroom-main').count()===0);
    if(historicalUploads)check('reader denied archived-image private source preview',(await reader.ctx.request.get(appOrigin+'/api/media/drafts/'+historicalUploads.privateDraft+'/preview')).status()===403);
   }finally{await bounded('close reader context',reader.ctx.close(),10000);}
   });
   const pubCtx=await contextFor(null);
   try{
    const slug=id=>{const value=sql('synthetic article slug',['-Atc','select slug from public.stories where id='+uuid(id)]);assert.match(value,/^[a-z0-9-]+$/);return value;};
    async function verifyArticle(id,locale,label){
     const expected=sql('synthetic published headline',['-Atc','select headline from public.stories where id='+uuid(id)]);
     assert.ok(expected.length>0);
     const path='/'+locale+'/article/'+slug(id);
     const res=await pubCtx.page.goto(appOrigin+path,{waitUntil:'load',timeout:20000});
     const headline=pubCtx.page.getByRole('heading',{level:1,name:expected,exact:true});
     try{
      await headline.waitFor({state:'visible',timeout:15000});
      await pubCtx.page.getByText('Synthetic editorial acceptance copy',{exact:true}).first().waitFor({state:'visible',timeout:10000});
     }catch(e){
      console.error('PUBLIC ARTICLE diagnostic '+JSON.stringify({label,http:res?.status(),pathname:new URL(pubCtx.page.url()).pathname,expectedHeadlineMatches:await headline.count(),h1Count:await pubCtx.page.locator('h1').count(),titleMatches:(await pubCtx.page.title()).includes(expected),headings:(await pubCtx.page.locator('h1').allTextContents()).map(x=>redact(x.trim()).slice(0,160))}));
      throw e;
     }
     check(label,!!res?.ok()&&new URL(pubCtx.page.url()).pathname===path&&await headline.isVisible());
     return path;
    }
    if(ordinaryPublished)await phase('ordinary public article',()=>verifyArticle(browserDraft,'en','browser-published article publicly visible'));
    if(historicalPublished.length)await phase('historical public media and chronology',()=>historicalSuite.verifyHistoricalPublicPages({page:pubCtx.page,appOrigin,historicalUploads:{...historicalUploads,drafts:historicalPublished},check}));
    await phase('public historical language links',async()=>{const sourcePath=await verifyArticle(historical,'en','historical article public browser page');
    const targetPath='/es/article/'+slug(tid);
    const spanish=pubCtx.page.locator('a[href="'+targetPath+'"]').filter({hasText:'Leer en español'});
    await spanish.waitFor({state:'visible',timeout:15000});
    check('English article offers Spanish counterpart',await spanish.isVisible());
    await verifyArticle(tid,'es','Spanish article public browser page');
    const english=pubCtx.page.locator('a[href="'+sourcePath+'"]').filter({hasText:'Read in English'});
    await english.waitFor({state:'visible',timeout:15000});
    check('Spanish article offers English counterpart',await english.isVisible());
    const home=await pubCtx.page.goto(appOrigin+'/en',{waitUntil:'load'});
    check('historical article excluded from automatic homepage',!!home?.ok()&&await pubCtx.page.locator('a[href="'+sourcePath+'"],a[href="'+targetPath+'"]').count()===0);
    });
    if(unified&&recordingClients)await phase('independent recording delivery and publication',async()=>{const {runRecordingAcceptance}=await import('./pcr-unified-recording-acceptance.mjs');await runRecordingAcceptance({...recordingClients,users,check,sql,uuid,page:pubCtx.page,appOrigin,apiOrigin});});
   }finally{await bounded('close public context',pubCtx.ctx.close(),10000);}
   check('all independent browser phases completed',phaseErrors.length===0);
   check('browser runtime errors absent',runtime.length===0);
  }finally{await bounded('close owner context',ctx.close(),10000);}
 }finally{
  writeFileSync(resolve(output,'pcr-browser-timings.json'),JSON.stringify({environment:'synthetic local platform; not hosted latency',timings,runtime},null,2));
  try{if(browser)await bounded('close browser',browser.close(),10000);}finally{if(app.exitCode===null)app.kill('SIGTERM');}
 }
}
