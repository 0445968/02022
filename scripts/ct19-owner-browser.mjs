// Disposable local-only owner release browser acceptance. Invoked after the
// legacy RLS candidate, never against production or a remote origin.
import assert from 'node:assert/strict';
import {spawn,spawnSync} from 'node:child_process';
import {writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
export async function runOwnerBrowser({apiOrigin,appOrigin,values,users,password,check,output,redact}){
 assert.equal(process.env.CI,'true');assert.equal(process.env.CT19_LEGACY_ONLY,'yes');
 assert.ok(['http://127.0.0.1:54321','http://localhost:54321'].includes(apiOrigin)&&appOrigin==='http://localhost:3016');
 const env={...process.env,DEV_AUTH_BYPASS:'false',CT_OWNER_LAUNCH_MODE:'true',NEXT_PUBLIC_SUPABASE_URL:apiOrigin,NEXT_PUBLIC_SUPABASE_ANON_KEY:values.ANON_KEY,SUPABASE_SERVICE_ROLE_KEY:values.SERVICE_ROLE_KEY};
 for(const key of Object.keys(env))if((key.startsWith('CT_')&&key!=='CT_OWNER_LAUNCH_MODE')||/RESEND|CRON_SECRET|STRIPE|SMTP|VERCEL_TOKEN|AZURE/.test(key))delete env[key];
 const build=spawnSync(process.execPath,['node_modules/next/dist/bin/next','build','--webpack'],{env,encoding:'utf8',timeout:300000,maxBuffer:16*1024*1024});
 writeFileSync(resolve(output,'ct19-owner-build.log'),redact((build.stdout??'')+(build.stderr??'')));
 check('CT19 owner-mode application build',build.status===0);
 const app=spawn(process.execPath,['node_modules/next/dist/bin/next','start','--hostname','localhost','--port','3016'],{env,stdio:['ignore','pipe','pipe']});
 let browser;
 const log=chunk=>{const msg=redact(chunk);if(msg.trim())console.log(msg.slice(0,1000));};app.stdout.on('data',log);app.stderr.on('data',log);
 try{
  let ready=false;for(let i=0;i<80;i++){try{if((await fetch(appOrigin+'/en',{signal:AbortSignal.timeout(1500)})).ok){ready=true;break;}}catch{}await new Promise(r=>setTimeout(r,500));}
  check('CT19 local legacy app ready',ready);
  const {chromium}=await import(pathToFileURL(resolve(process.env.CT15_PLAYWRIGHT_MODULE)).href);browser=await chromium.launch({headless:true});
  for(const role of ['legacy','reader']){
   const context=await browser.newContext({viewport:{width:1440,height:900},serviceWorkers:'block'});
   try{
    await context.route('**/*',route=>{const u=new URL(route.request().url());return [appOrigin,apiOrigin].includes(u.origin)?route.continue():route.abort();});
    const page=await context.newPage();page.setDefaultTimeout(15000);
    const errors=[];page.on('pageerror',e=>errors.push(redact(e.message).slice(0,200)));
    await page.goto(appOrigin+'/en/auth/sign-in?next=%2Fnewsroom',{waitUntil:'domcontentloaded'});
    await page.locator('#email').fill(users[role].email);await page.locator('#password').fill(password);
    await page.locator('form button[type="submit"]').click();
    await page.waitForURL(url=>url.pathname!=='/en/auth/sign-in',{timeout:20000});
    if(role==='reader'){
     await page.goto(appOrigin+'/newsroom',{waitUntil:'load'});
     check('CT19 real reader cannot enter owner newsroom',!await page.locator('#newsroom-main').count());
     const res=await context.request.post(appOrigin+'/api/stories/create',{data:{headline:'Forbidden reader story',language:'en'},headers:{Origin:appOrigin}});
     check('CT19 reader denied story creation API',[401,403].includes(res.status()));
     continue;
    }
    const navigationTimings=[];
    for(const path of ['/newsroom','/newsroom/stories','/newsroom/stories/new','/newsroom/media','/newsroom/authors','/newsroom/page-editor']){
     const started=performance.now();
     const response=await page.goto(appOrigin+path,{waitUntil:'load'});
     navigationTimings.push({path,kind:'document-load',elapsedMs:Math.round(performance.now()-started)});
     // Loading boundaries may stream a redirect or shell after the initial document.
     await page.locator('#newsroom-main').waitFor({state:'visible'});
     if(path==='/newsroom/stories/new')await page.getByRole('dialog').filter({has:page.locator('#headline')}).waitFor({state:'visible'});
     check('CT19 owner mounts '+path,!!response?.ok()&&await page.locator('#newsroom-main').count()===1);
     check('CT19 deferred links absent '+path,await page.locator('nav a[href="/newsroom/assignments"],nav a[href="/newsroom/messages"],nav a[href="/newsroom/reports"],nav a[href="/newsroom/notifications"],nav a[href="/newsroom/team"]').count()===0);
    }
    await page.goto(appOrigin+'/newsroom/page-editor',{waitUntil:'load'});
    const liveHomepage=page.getByRole('link',{name:'View published homepage',exact:true});
    check('CT20 Page Editor live homepage link is actual public route',await liveHomepage.getAttribute('href')==='/en'&&await liveHomepage.getAttribute('target')==='_blank');
    check('CT20 Page Editor has a single top toolbar',await page.getByRole('region',{name:'Page toolbar',exact:true}).count()===0&&await page.locator('#page-editor-actions').isVisible());
    await page.goto(appOrigin+'/newsroom',{waitUntil:'load'});
    await page.getByRole('heading',{name:'Recently edited stories',exact:true}).waitFor({state:'visible'});
    check('CT20 owner dashboard shows recent stories and editorial shortcuts',await page.getByRole('heading',{name:'Editorial workspace',exact:true}).isVisible()&&await page.getByRole('link',{name:'Continue drafts',exact:true}).isVisible());
    check('CT20 owner hides inactive utility rail',await page.getByRole('complementary',{name:'Quick access',exact:true}).count()===0);
    const collapse=page.getByRole('button',{name:'Collapse sidebar',exact:true});
    await collapse.click();
    await page.getByRole('button',{name:'Expand sidebar',exact:true}).click();
    check('CT20 owner sidebar can collapse and expand',await collapse.isVisible());
    const storiesNav=page.locator('nav a[href="/newsroom/stories"]').filter({visible:true}).first();
    const clickStart=performance.now();
    await storiesNav.click();
    await page.waitForURL(url=>url.pathname==='/newsroom/stories');
    const moreFilters=page.getByRole('button',{name:'Filters',exact:true});
    await moreFilters.waitFor({state:'visible'});
    navigationTimings.push({path:'/newsroom/stories',kind:'sidebar-click-to-content',elapsedMs:Math.round(performance.now()-clickStart)});
    writeFileSync(resolve(output,'ct57-navigation-timings.json'),JSON.stringify({environment:'disposable local legacy owner; not hosted latency',samples:navigationTimings},null,2));
    const advanced=page.locator('#story-advanced-filters');
    check('CT20 advanced filters collapsed by default',await advanced.isHidden());
    await moreFilters.click();
    check('CT20 advanced filters can be expanded',await advanced.isVisible());
    await moreFilters.click();
    check('CT20 advanced filters collapse again',await advanced.isHidden());
    await page.goto(appOrigin+'/newsroom/authors',{waitUntil:'load'});
    const authorStatus=page.getByRole('combobox',{name:'Byline status',exact:true}).first();
    await authorStatus.selectOption('former');
    check('CT20 authors status filter is interactive',await authorStatus.inputValue()==='former');
    await authorStatus.selectOption('all');
    // Explicit sidebar revisit, not browser history or a full document load.
    const revisitStart=performance.now();
    await page.locator('nav a[href="/newsroom/stories"]').filter({visible:true}).first().click();
    await page.waitForURL(url=>url.pathname==='/newsroom/stories');
    await page.getByRole('button',{name:'Filters',exact:true}).waitFor({state:'visible'});
    navigationTimings.push({path:'/newsroom/stories',kind:'sidebar-revisit-to-content',elapsedMs:Math.round(performance.now()-revisitStart)});
    writeFileSync(resolve(output,'ct57-navigation-timings.json'),JSON.stringify({environment:'disposable local legacy owner; not hosted latency',samples:navigationTimings},null,2));
    await page.goto(appOrigin+'/newsroom/stories/new',{waitUntil:'load'});
    const newStory=page.getByRole('dialog').filter({has:page.locator('#headline')});
    await newStory.waitFor({state:'visible'});
    await newStory.locator('#headline').fill('CT19 browser draft');
    await newStory.locator('#language').selectOption('es');
    const [created]=await Promise.all([page.waitForResponse(r=>r.url()===appOrigin+'/api/stories/create'&&r.request().method()==='POST'),newStory.getByRole('button',{name:'Create Story',exact:true}).click()]);
    check('CT19 owner creates draft in actual browser form',created.ok());
    const story=await created.json();assert.match(story.id,/^[a-f0-9-]{36}$/);
    await page.waitForURL(url=>url.pathname==='/newsroom/stories/'+story.id+'/edit');
    check('CT19 owner editor mounts',await page.locator('#newsroom-main').count()===1);
    const editorSettings=page.locator('#story-desktop-settings');
    const hideSettings=page.getByRole('button',{name:'Hide article settings',exact:true});
    await hideSettings.click();
    check('CT20 desktop editor settings collapse without navigating',await editorSettings.isHidden());
    await page.getByRole('button',{name:'Show article settings',exact:true}).click();
    check('CT20 desktop editor settings reopen',await editorSettings.isVisible());
    const draft=await context.request.put(appOrigin+'/api/stories/'+story.id,{data:{headline:'CT19 browser public story',body:{type:'doc',content:[{type:'paragraph',content:[{type:'text',text:'Synthetic owner browser article'}]},{type:'heading',attrs:{level:2},content:[{type:'text',text:'Primera sección'}]},{type:'paragraph',content:[{type:'text',text:'Contenido de la sección.'}]},{type:'heading',attrs:{level:3},content:[{type:'text',text:'Detalles'}]},{type:'paragraph',content:[{type:'text',text:'Contenido de la subsección.'}]}]},status:'draft',accessLevel:'public'},headers:{Origin:appOrigin}});
    check('CT19 cookie-authenticated draft save',draft.ok());
    const pub=await context.request.put(appOrigin+'/api/stories/'+story.id,{data:{status:'published',createVersion:true,accessLevel:'public'},headers:{Origin:appOrigin}});
    check('CT19 cookie-authenticated direct publish',pub.ok());
    await page.reload({waitUntil:'load'});
    // A published editor initially renders a loading screen while fetching
    // the unpublished revision. Wait for the actual interactive control.
    const updateControl=page.getByRole('button',{name:/^(Publish update|Publicar actualización)$/i});
    await updateControl.waitFor({state:'visible',timeout:20000});
    check('CT19 published editor shows update control',await updateControl.isEnabled());
    const sectionOutline=page.locator('[data-editor-outline]');
    await sectionOutline.getByRole('button',{name:'Primera sección',exact:true}).waitFor({state:'visible'});
    check('CT22 editor exposes section and subsection from saved content',await sectionOutline.getByRole('button',{name:'Detalles',exact:true}).isVisible()&&await sectionOutline.getByRole('button',{name:'Título de sección',exact:true}).isVisible());
    await sectionOutline.getByRole('button',{name:'Detalles',exact:true}).click();
    await page.waitForFunction(()=>{const anchor=window.getSelection()?.anchorNode;const element=anchor instanceof Element?anchor:anchor?.parentElement;return element?.closest('h3')?.textContent==='Detalles'&&document.activeElement?.classList.contains('tiptap');});
    check('CT22 editor outline selects the actual subsection',true);
    const revisionEndpoint=appOrigin+'/api/stories/'+story.id+'/revision';
    const revisionState=await context.request.get(revisionEndpoint);
    check('CT19 published editor revision endpoint available',revisionState.ok());
    const liveCopy=await context.request.put(revisionEndpoint,{data:{headline:'CT19 unpublished browser update',accessLevel:'public'},headers:{Origin:appOrigin}});
    check('CT19 cookie-authenticated unpublished revision save',liveCopy.ok());
    const denied=await context.request.put(appOrigin+'/api/stories/'+story.id,{data:{headline:'Forbidden live overwrite'},headers:{Origin:appOrigin}});
    check('CT19 direct live copy overwrite rejected',denied.status()===409);
    const publicContext=await browser.newContext({serviceWorkers:'block'});
    try{
     const articlePath=appOrigin+'/es/article/'+encodeURIComponent(story.slug);
     const original=await publicContext.request.get(articlePath);
     const html=await original.text();
     check('CT19 anonymous actual article renders published copy',original.ok()&&html.includes('CT19 browser public story'));
     check('CT19 anonymous article excludes unpublished revision',!html.includes('CT19 unpublished browser update'));
     const publishRevision=await context.request.post(revisionEndpoint+'/publish',{headers:{Origin:appOrigin}});
     check('CT19 cookie-authenticated revision publish',publishRevision.ok());
     const updated=await publicContext.request.get(articlePath);
     check('CT19 anonymous article reflects published update',updated.ok()&&(await updated.text()).includes('CT19 unpublished browser update'));
    }finally{await publicContext.close();}

    await page.goto(appOrigin+'/newsroom/media',{waitUntil:'load'});
    // Use a real synthetic PNG generated by the browser, not a downloaded photo.
    const png=await page.evaluate(async()=>{const c=document.createElement('canvas');c.width=3000;c.height=1500;const x=c.getContext('2d');x.fillStyle='#135799';x.fillRect(0,0,c.width,c.height);const b=await new Promise(r=>c.toBlob(r,'image/png'));return Array.from(new Uint8Array(await b.arrayBuffer()));});
    await page.getByRole('button',{name:/^upload( media)?$/i}).first().click();
    await page.locator('input[type=file]').first().setInputFiles({name:'ct19-browser-fixture.png',mimeType:'image/png',buffer:Buffer.from(png)});
    await page.getByRole('button',{name:'Process / retry images',exact:true}).click();
    await page.getByText(/2400 × 1200/).waitFor({state:'visible'});
    await page.getByRole('button',{name:'Hide metadata',exact:true}).click();
    check('CT20 optimizer metadata can be collapsed',await page.getByLabel('Headline / Library title').isHidden());
    await page.getByRole('button',{name:'Show metadata',exact:true}).click();
    await page.getByLabel('Headline / Library title').fill('CT19 optimized browser fixture');
    await page.locator('section').filter({has:page.getByRole('heading',{name:'Optimize images before uploading'})}).getByLabel('Credit',{exact:true}).fill('Synthetic credit');
    await page.getByRole('button',{name:'Confirm metadata and add to queue'}).click();
    const [uploaded]=await Promise.all([page.waitForResponse(r=>r.url()===appOrigin+'/api/media/upload'&&r.request().method()==='POST'),page.getByRole('button',{name:'Upload (1)',exact:true}).click()]);
    check('CT19 actual browser optimized upload',uploaded.status()===201);
    const asset=(await uploaded.json()).item;
    check('CT19 optimized metadata round trip',asset.title==='CT19 optimized browser fixture'&&asset.credit==='Synthetic credit'&&asset.width===2400&&asset.height===1200&&asset.originalFileName==='ct19-browser-fixture.png'&&asset.mimeType==='image/webp'&&asset.fileSize<4*1024*1024);
    for(const locale of ['en','es']){
     await page.setViewportSize({width:390,height:844});
     const res=await page.goto(appOrigin+'/'+locale,{waitUntil:'load'});
     check('CT19 public '+locale+' mobile homepage renders',!!res?.ok());
     check('CT19 public '+locale+' mobile no horizontal overflow',await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+2));
     const menu=page.locator('#public-mobile-menu-trigger');
     await menu.click();
     const mobileNav=page.locator('#public-mobile-navigation');
     await mobileNav.waitFor({state:'visible'});
     check('CT20 public '+locale+' mobile menu uses actual brand',await mobileNav.getByRole('link',{name:'Clear Talks',exact:true}).count()===1);
     await page.keyboard.press('Escape');
     await mobileNav.waitFor({state:'hidden'});
     await page.waitForFunction(()=>document.activeElement?.id==='public-mobile-menu-trigger');
     check('CT20 public '+locale+' mobile menu restores keyboard focus',true);
     const searchButton=page.getByRole('button',{name:locale==='es'?'Buscar':'Search',exact:true});
     await searchButton.click();
     const searchPanel=page.locator('#public-search-panel');
     await searchPanel.waitFor({state:'visible'});
     check('CT20 public '+locale+' search uses actual brand',await searchPanel.getByRole('heading',{name:locale==='es'?'Buscar en Clear Talks':'Search Clear Talks',exact:true}).isVisible());
     check('CT20 public '+locale+' mobile search stays within viewport',await searchPanel.evaluate(el=>el.getBoundingClientRect().bottom<=window.innerHeight+2));
     await page.keyboard.press('Escape');
     await searchPanel.waitFor({state:'hidden'});
     check('CT20 public '+locale+' search restores keyboard focus',await searchButton.evaluate(el=>el===document.activeElement));
    }
    check('CT19 browser no uncaught errors',errors.length===0);
   }finally{await context.close();}
  }
 }finally{if(browser)await browser.close();app.kill('SIGTERM');}
}
