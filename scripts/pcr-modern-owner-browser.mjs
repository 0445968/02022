/** Real browser acceptance after successful synthetic service checks. */
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {pathToFileURL} from 'node:url';
import {resolve} from 'node:path';
import {writeFileSync} from 'node:fs';

export async function runModernOwnerBrowser({env,apiOrigin,appOrigin,users,password,check,output,redact,browserDraft,historical,tid,fresh,owner,anonymous}){
 assert.equal(process.env.CI,'true');
 assert.equal(process.env.PCR_MODERN_OWNER_ACCEPTANCE,'yes');
 assert.equal(appOrigin,'http://localhost:3016');
 assert.match(apiOrigin,/^http:\/\/(localhost|127\.0\.0\.1):54321$/);
 const app=spawn(process.execPath,['node_modules/next/dist/bin/next','start','--hostname','localhost','--port','3016'],{env,stdio:['ignore','pipe','pipe']});
 let browser;
 const runtime=[],timings=[];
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
   await ctx.route('**/*',route=>{const u=new URL(route.request().url());return [appOrigin,apiOrigin].includes(u.origin)?route.continue():route.abort();});
   const page=await ctx.newPage();page.setDefaultTimeout(20000);
   page.on('pageerror',e=>runtime.push(redact(e.message).slice(0,200)));
   if(role){
    await page.goto(appOrigin+'/en/auth/sign-in?next=%2Faccount',{waitUntil:'domcontentloaded'});
    await page.locator('#email').fill(users[role].email);await page.locator('#password').fill(password);
    await page.locator('form button[type="submit"]').click();
    await page.waitForURL(u=>u.origin===appOrigin&&u.pathname==='/account',{timeout:25000});
    await page.locator('#account-main').waitFor({state:'visible'});
    const profile=await ctx.request.get(appOrigin+'/api/account/profile');
    check(role+' real browser authenticated profile (HTTP '+profile.status()+')',profile.ok()&&(await profile.json()).email===users[role].email);
   }
   return {ctx,page};
  }
  const {ctx,page}=await contextFor('owner');
  try{
   const setup=await ctx.request.get(appOrigin+'/api/newsroom/onboarding');
   check('owner onboarding API available',setup.ok());
   const state=await setup.json();
   if(!state.profile){
    const saved=await ctx.request.post(appOrigin+'/api/newsroom/onboarding',{headers:{Origin:appOrigin},data:{expectedRevision:0,displayName:'Synthetic PCR Owner',locale:'en',bylineRequested:false,acknowledgedVersion:1,confirmed:true}});
    check('cookie-authenticated owner onboarding',saved.ok()&&(await saved.json()).profile?.locale==='en');
   }
   for(const path of ['/newsroom','/newsroom/stories','/newsroom/media','/newsroom/authors','/newsroom/assignments','/newsroom/schedule','/newsroom/page-editor']){
    const start=performance.now();
    const res=await page.goto(appOrigin+path,{waitUntil:'load'});
    await page.locator('#newsroom-main').waitFor({state:'visible'});
    check('modern owner route '+path,!!res?.ok()&&new URL(page.url()).pathname===path);
    timings.push({path,elapsedMs:Math.round(performance.now()-start)});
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
   const taskPayload=await taskResponse.json();
   const mine=await owner.rpc('staff_read_work_assignments',{p_mode:'personal',p_page:0,p_id:taskPayload.id});
   check('browser task persisted to owner personal list',!mine.error&&mine.data?.items?.some(x=>x.title==='PCR browser personal task'));
   await page.goto(appOrigin+'/newsroom/stories/'+browserDraft+'/edit',{waitUntil:'load'});
   const review=page.getByRole('button',{name:'Publication',exact:true});
   await review.waitFor({state:'visible'});await review.click();
   await page.waitForURL(u=>u.pathname==='/newsroom/stories/'+browserDraft+'/review');
   await page.getByRole('heading',{name:'Publication',exact:true}).waitFor({state:'visible'});
   const popupPromise=page.waitForEvent('popup');
   await page.getByRole('link',{name:'Preview this version',exact:true}).click();
   const preview=await popupPromise;
   await preview.waitForLoadState('domcontentloaded');
   check('saved publication preview opens',new URL(preview.url()).pathname==='/newsroom/stories/'+browserDraft+'/preview');
   await preview.close();
   await page.getByLabel('Publication reason',{exact:true}).fill('Synthetic browser publication approval');
   page.once('dialog',d=>void d.accept());
   const [pub]=await Promise.all([page.waitForResponse(r=>r.url()===appOrigin+'/api/newsroom/stories/'+browserDraft+'/publish-own'&&r.request().method()==='POST'),page.getByRole('button',{name:'Publish',exact:true}).click()]);
   check('actual browser owner publication API (HTTP '+pub.status()+')',pub.ok()&&(await pub.json()).status==='published');
   const live=await anonymous.from('stories').select('id,status,slug').eq('id',browserDraft).single();
   check('browser-published article publicly visible',!live.error&&live.data?.status==='published');
   const reader=await contextFor('reader');
   try{
    await reader.page.goto(appOrigin+'/newsroom',{waitUntil:'load'});
    await reader.page.waitForURL(u=>u.pathname==='/newsroom/denied');
    check('reader denied newsroom browser shell',await reader.page.locator('#newsroom-main').count()===0);
   }finally{await reader.ctx.close();}
   const pubCtx=await contextFor(null);
   try{
    const source=await anonymous.from('stories').select('slug').eq('id',historical).single();
    const target=await anonymous.from('stories').select('slug').eq('id',tid).single();
    assert.ok(!source.error&&!target.error);
    const sourcePath='/en/article/'+source.data.slug,targetPath='/es/article/'+target.data.slug;
    const sourcePage=await pubCtx.page.goto(appOrigin+sourcePath,{waitUntil:'load'});
    check('historical article public browser page',!!sourcePage?.ok());
    check('English article offers Spanish counterpart',await pubCtx.page.locator('a[href="'+targetPath+'"]').count()>0);
    const targetPage=await pubCtx.page.goto(appOrigin+targetPath,{waitUntil:'load'});
    check('Spanish article public browser page',!!targetPage?.ok()&&await pubCtx.page.locator('a[href="'+sourcePath+'"]').count()>0);
    const home=await pubCtx.page.goto(appOrigin+'/en',{waitUntil:'load'});
    check('historical article excluded from automatic homepage',!!home?.ok()&&await pubCtx.page.locator('a[href="'+sourcePath+'"],a[href="'+targetPath+'"]').count()===0);
   }finally{await pubCtx.ctx.close();}
   check('browser runtime errors absent',runtime.length===0);
  }finally{await ctx.close();}
 }finally{
  writeFileSync(resolve(output,'pcr-browser-timings.json'),JSON.stringify({environment:'synthetic local platform; not hosted latency',timings,runtime},null,2));
  if(browser)await browser.close();
  if(app.exitCode===null)app.kill('SIGTERM');
 }
}
