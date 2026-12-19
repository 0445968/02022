/** Real local Supabase Auth, PostgREST and private Storage acceptance.
 * Synthetic accounts and bytes ONLY. Requires an unlinked disposable CLI stack.
 */
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash,randomUUID} from 'node:crypto';
import {spawnSync} from 'node:child_process';
import {createClient} from '@supabase/supabase-js';
import ts from 'typescript';
import {createRequire} from 'node:module';
import {createElement} from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
const require=createRequire(import.meta.url);
// Compile the actual TSX without a test route in the deployed application.
// Category, island and link helpers are unused by these minimal stories.
function fixtureModule(file){
 const {outputText}=ts.transpileModule(readFileSync(file,'utf8'),{fileName:file,
  compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX}});
 const exports={};
 new Function('exports','require',outputText)(exports,key=>{
  if(['@/types/editorial','@/lib/i18n/config','next/link'].includes(key))return {};
  assert.equal(key,'react/jsx-runtime');
  return require(key);
 });
 return exports;
}
const {ArticleHeader}=fixtureModule('components/editorial/article/ArticleHeader.tsx');
const {projectedStoryImage}=fixtureModule('lib/permissions/public-media-delivery.ts');
const raw=readFileSync(process.env.CT_CLEAN_LOCAL_STATUS_FILE,'utf8');
const vars=Object.fromEntries(raw.split(/\r?\n/).flatMap(l=>{
 const m=l.match(/^([A-Z_]+)=(?:"([^"]*)"|([^\s]+))$/);
 return m?[[m[1],m[2]??m[3]]]:[];
}));
const api=new URL(vars.API_URL),db=new URL(vars.DB_URL);
assert.equal(process.env.CI,'true');
assert.equal(process.env.CT_CLEAN_STORAGE_ACCEPTANCE,'yes');
assert.ok(['localhost','127.0.0.1'].includes(api.hostname)&&api.port==='54321'&&api.protocol==='http:');
assert.ok(['localhost','127.0.0.1'].includes(db.hostname)&&db.port==='54322'&&db.username==='postgres'&&db.pathname==='/postgres');
assert.ok(vars.ANON_KEY&&vars.SERVICE_ROLE_KEY&&vars.ANON_KEY!==vars.SERVICE_ROLE_KEY);
assert.ok(!process.env.SUPABASE_ACCESS_TOKEN&&!process.env.NEXT_PUBLIC_SUPABASE_URL&&!process.env.SUPABASE_SERVICE_ROLE_KEY);
const origin=api.origin,uuid=x=>{assert.match(x,/^[0-9a-f-]{36}$/i);return "'"+x+"'::uuid";};
const pgEnv={...process.env,PGPASSWORD:decodeURIComponent(db.password),PGCONNECT_TIMEOUT:'5'};
const sql=(source,label)=>{
 const run=spawnSync('psql',['-X','-w','-h',db.hostname,'-p','54322','-U','postgres','-d','postgres','-v','ON_ERROR_STOP=1','-f','-'],{input:source,env:pgEnv,encoding:'utf8',timeout:90000,maxBuffer:4*1024*1024});
 if(run.status!==0)throw new Error(label+' failed: '+String(run.stderr).split('\n').filter(x=>/ERROR:|FATAL:|psql:/i.test(x)).slice(0,2).join(' '));
};
const svc=createClient(origin,vars.SERVICE_ROLE_KEY,{auth:{persistSession:false,autoRefreshToken:false}});
const owner=createClient(origin,vars.ANON_KEY,{auth:{persistSession:false,autoRefreshToken:false}});
const reader=createClient(origin,vars.ANON_KEY,{auth:{persistSession:false,autoRefreshToken:false}});
const anon=createClient(origin,vars.ANON_KEY,{auth:{persistSession:false,autoRefreshToken:false}});
const id=randomUUID(),ownerEmail='ct-clean-owner-'+id+'@example.test',readerEmail='ct-clean-reader-'+id+'@example.test',password='Local!'+id;
const make=async email=>{
 const {data,error}=await svc.auth.admin.createUser({email,password,email_confirm:true});
 assert.ok(!error&&data.user?.id,'create synthetic Auth user');return data.user;
};
const ownerUser=await make(ownerEmail),readerUser=await make(readerEmail);
for(const [client,email] of [[owner,ownerEmail],[reader,readerEmail]]){
 const {data,error}=await client.auth.signInWithPassword({email,password});
 assert.ok(!error&&data.session?.access_token,'real local password login');
}
const media=await svc.storage.createBucket('media',{public:false});
const drafts=await svc.storage.createBucket('media-drafts',{public:false});
assert.ok(!media.error&&!drafts.error,'real local private buckets');
const fixture=`
CREATE SCHEMA IF NOT EXISTS newsroom_private;
REVOKE ALL ON SCHEMA newsroom_private FROM PUBLIC,anon,authenticated,service_role;
GRANT USAGE ON SCHEMA newsroom_private TO authenticated;
CREATE TABLE public.stories(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),slug text UNIQUE,headline text,
 short_title text,subheadline text,summary text,body jsonb DEFAULT '{"type":"doc","content":[]}',
 language text,status text DEFAULT 'published',access_level text DEFAULT 'public',
 author_id uuid,editor_id uuid,primary_category_id uuid,island text DEFAULT 'none',
 featured_image_id uuid,image_caption text,image_credit text,seo_title text,seo_description text,
 originally_published_at timestamptz,published_at timestamptz DEFAULT now()-interval '1 day',
 scheduled_at timestamptz,created_by uuid,updated_by uuid,created_at timestamptz DEFAULT now(),
 updated_at timestamptz DEFAULT now());
CREATE TABLE public.categories(id uuid PRIMARY KEY,slug text,name_en text,name_es text);
ALTER TABLE public.stories ADD FOREIGN KEY(primary_category_id) REFERENCES public.categories(id);
CREATE TABLE public.homepage_slots(id uuid PRIMARY KEY,slot text,position integer,
 category_id uuid,starts_at timestamptz,ends_at timestamptz,active boolean,
 created_at timestamptz,updated_at timestamptz,story_id uuid REFERENCES public.stories(id));
GRANT SELECT ON public.stories,public.categories,public.homepage_slots TO anon;
CREATE TABLE public.media_assets(
 id uuid PRIMARY KEY,url text NOT NULL,storage_path text NOT NULL,mime_type text NOT NULL,
 alt_text text,caption text,credit text,width integer,height integer,
 display_caption boolean DEFAULT true,display_credit boolean DEFAULT true,decorative boolean DEFAULT false,
 status text NOT NULL DEFAULT 'draft',rights_status text NOT NULL DEFAULT 'unknown',
 archived_at timestamptz,trashed_at timestamptz,is_superseded boolean NOT NULL DEFAULT false,
 restrictions text[],embargo_until timestamptz,license_expires_at timestamptz
);
ALTER TABLE public.media_assets ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.media_assets FROM PUBLIC,anon,authenticated,service_role;
GRANT ALL ON public.media_assets TO service_role;
CREATE VIEW public.media_public_assets WITH(security_barrier=true) AS
 SELECT id,url,alt_text,caption,credit,width,height,display_caption,display_credit,decorative
 FROM public.media_assets WHERE status='approved';
REVOKE ALL ON public.media_public_assets FROM PUBLIC,anon,authenticated,service_role;
GRANT SELECT ON public.media_public_assets TO anon,authenticated;
CREATE FUNCTION newsroom_private.has_staff_permission(p text)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $body$
 SELECT p='media.approve' AND (select auth.uid())=${uuid(ownerUser.id)}
$body$;
REVOKE ALL ON FUNCTION newsroom_private.has_staff_permission(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION newsroom_private.has_staff_permission(text) TO authenticated;
CREATE POLICY ct_synthetic_draft_owner_upload ON storage.objects
 FOR INSERT TO authenticated WITH CHECK(bucket_id='media-drafts' AND (select auth.uid())=${uuid(ownerUser.id)});
CREATE POLICY ct_synthetic_draft_owner_read ON storage.objects
 FOR SELECT TO authenticated USING(bucket_id='media-drafts' AND (select auth.uid())=${uuid(ownerUser.id)});
`;
sql(fixture,'Synthetic private-media tables and Auth policies');
let migration=readFileSync('supabase/staged/ct_clean_slate_media_security.sql','utf8');
const literal="'932d0218692dd0dead9c8b868bd4df9a'";
assert.equal(migration.split(literal).length,2);
migration="BEGIN; SET LOCAL search_path=''; SELECT set_config('ct.synthetic_view_hash',md5(pg_get_viewdef('public.media_public_assets'::regclass,true)),false); COMMIT;"+migration.replace(literal,()=> "current_setting('ct.synthetic_view_hash')")
.replaceAll('https://yqqzohrlhiitctwacdad.supabase.co',origin);
sql(migration,'Actual staged private-origin media migration');
sql(`INSERT INTO public.stories(slug,headline,language,featured_image_id,image_caption) VALUES
 ('coast-en','Island coast report','en',${uuid(id)},'Island coast'),
 ('coast-es','Informe de la costa','es',${uuid(id)},'Costa de la isla');
`,'Seed bilingual articles after empty-state migration');
sql("NOTIFY pgrst,'reload schema';",'Refresh local REST projection');
await new Promise(resolve=>setTimeout(resolve,1500));
const source='drafts/'+id+'.png',dest='approved/'+id+'.png';
const bytes=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAACAAAAAYCAIAAAAUMWhjAAAAJElEQVR4nGMQSqmiKWIYtWDUglELRi0YtWDUglELRi0YGhYAAFDf0B8K09+iAAAAAElFTkSuQmCC','base64');
const sha=x=>createHash('sha256').update(x).digest('hex');
const upload=await owner.storage.from('media-drafts').upload(source,bytes,{contentType:'image/png',upsert:false});
assert.ok(!upload.error,'owner uploads real private draft bytes');
const denied=await reader.storage.from('media-drafts').download(source);
assert.ok(!!denied.error,'reader cannot retrieve private source');
const copy=await owner.storage.from('media-drafts').copy(source,dest,{destinationBucket:'media-origin'});
assert.ok(!copy.error,'signed-in publisher copies to private delivery bucket: '+copy.error?.message);
const final=await owner.storage.from('media-origin').download(dest);
assert.ok(!final.error&&final.data?.size===bytes.length,'publisher reads private destination');
assert.equal(sha(Buffer.from(await final.data.arrayBuffer())),sha(bytes),'copied SHA-256 matches original');
for(const [who,c] of [['anonymous',anon],['nonstaff reader',reader]]){
 const result=await c.storage.from('media-origin').download(dest);
 assert.ok(!!result.error,who+' cannot download raw private delivery file');
}
const canonical=origin+'/storage/v1/object/public/media/'+dest;
const insert=await svc.from('media_assets').insert({
 id,url:canonical,storage_path:dest,mime_type:'image/png',status:'approved',
 rights_status:'owned',caption:'Synthetic approved cover'
});
assert.ok(!insert.error,'synthetic approved media projection record inserted');
const visible=await anon.from('media_public_assets').select('id,url,caption').eq('id',id);
assert.ok(!visible.error&&visible.data?.length===1&&visible.data[0].url===canonical,'actual anonymous PostgREST approved-only projection');

// Exercise the ACTUAL Next.js GET/HEAD handler against local PostgREST and
// private Storage, not a reimplementation of its eligibility decisions.
const proxyOrigin='http://127.0.0.1:3109';
const probe=async(method='GET',suffix='',extra={})=>{
 const controller=new AbortController(),timeout=setTimeout(()=>controller.abort(),12000);
 try{return await fetch(proxyOrigin+'/api/public-media/'+id+suffix,{method,headers:extra,signal:controller.signal});}
 finally{clearTimeout(timeout);}
};
const proxyCheck=async(status,method='GET',suffix='',extra={})=>{
 const res=await probe(method,suffix,extra);
 assert.equal(res.status,status,'real Next media '+method+' '+suffix+' expected '+status);
 assert.equal(res.headers.get('cache-control'),'private, no-store, max-age=0');
 assert.equal(res.headers.get('x-content-type-options'),'nosniff');
 return res;
};
await proxyCheck(200);
const headResponse=await proxyCheck(200,'HEAD');
assert.equal(headResponse.headers.get('content-type'),'image/png');
// Next.js may omit Content-Length for HEAD; validate MIME and empty body instead.
assert.equal((await headResponse.arrayBuffer()).byteLength,0);
const proxyBytes=Buffer.from(await (await proxyCheck(200)).arrayBuffer());
assert.equal(sha(proxyBytes),sha(bytes),'Next route returns exact approved private bytes');
await proxyCheck(416,'GET','',{Range:'bytes=0-5'});
const invalidId=await fetch(proxyOrigin+'/api/public-media/not-a-uuid');
assert.equal(invalidId.status,404,'invalid media identifiers must fail closed');
const rawDenied=await anon.from('media_assets').select('id').eq('id',id);
assert.ok(!!rawDenied.error,'real anonymous raw media table denied');
async function checkHeaders(row){
 const image=projectedStoryImage(row,origin,true);
 for(const [locale,headline,caption] of [['en','Island news','Island coast'],['es','Noticias de la isla','Costa de la isla']]){
  const story={headline,language:locale,island:'none',featuredImage:image,imageCaption:image?caption:null};
  const html=renderToStaticMarkup(createElement(ArticleHeader,{story,locale,dict:{common:{}}}));
  assert.ok(html.includes(headline)&&!html.includes('/storage/v1/')&&!html.includes('media-origin'));
  const src=html.match(/<img[^>]*src="([^"]+)"/)?.[1];
  if(!row){assert.equal(src,undefined);continue;}
  assert.equal(src,'/api/public-media/'+id);
  assert.ok(html.includes('alt="'+caption+'"'));
  const response=await fetch(proxyOrigin+src,{signal:AbortSignal.timeout(12000)});
  assert.equal(response.status,200);
  assert.equal(sha(Buffer.from(await response.arrayBuffer())),sha(bytes));
 }
}
async function checkPages(phase){
 const browser=await require('playwright-core').chromium.launch({channel:'chrome',headless:true});
 try{
  for(const [lang,title,width] of [['en','Island coast report',1366],['es','Informe de la costa',390]]){
   const page=await browser.newPage({viewport:{width,height:900},locale:lang});
   const direct=[];
   await page.route('**/*',route=>{
    const url=new URL(route.request().url());
    if(url.pathname.includes('/storage/v1/'))direct.push(url.pathname);
    return url.origin===proxyOrigin?route.continue():route.abort();
   });
   const res=await page.goto(proxyOrigin+'/'+lang+'/article/coast-'+lang,{timeout:90000,waitUntil:'load'});
   if(res.status()>=500){
    const log=readFileSync(process.env.RUNNER_TEMP+'/ct-clean-next.log','utf8');
    for(const line of log.split('\n').filter(x=>/Error:|error:|Module not found|does not exist|Could not find| at .*\.[tj]sx?:/.test(x)).slice(-15)){
     console.log('Next diagnostic',line.replace(/[A-Za-z0-9_.-]{30,}/g,'[redacted]').slice(0,200));
    }
   }
   assert.equal(res.status(),200,lang+' '+phase);
   await page.getByRole('heading',{name:title,exact:true,level:1}).first().waitFor({timeout:15000});
   const img=page.locator('img[src="/api/public-media/'+id+'"]');
   if(phase==='restricted')assert.equal(await img.count(),0);
   else{
    await img.first().waitFor({state:'visible',timeout:10000});
    assert.deepEqual(await img.first().evaluate(async el=>{
     await el.decode();return [el.naturalWidth,el.naturalHeight];
    }),[32,24]);
   }
   assert.equal(direct.length,0);
   console.log('Article browser pass',lang,width,phase);
   await page.close();
  }
 }finally{await browser.close();}
}
await checkHeaders(visible.data[0]);
await checkPages('approved');
const revoke=await svc.from('media_assets').update({rights_status:'restricted'}).eq('id',id);
assert.ok(!revoke.error);
await proxyCheck(404);
await proxyCheck(404,'HEAD');
const hidden=await anon.from('media_public_assets').select('id').eq('id',id);
assert.ok(!hidden.error&&hidden.data?.length===0,'rights revocation hides public REST image');
await checkHeaders(hidden.data[0]);
await checkPages('restricted');
const restore=await svc.from('media_assets').update({rights_status:'owned'}).eq('id',id);
assert.ok(!restore.error);
await proxyCheck(200);
const restored=await anon.from('media_public_assets').select('id,url').eq('id',id);
assert.ok(!restored.error&&restored.data?.length===1,'renewed valid rights restore public projection');
await checkHeaders(restored.data[0]);
await checkPages('restored');
const purge=await svc.storage.from('media-origin').remove([dest]);
assert.ok(!purge.error);
await proxyCheck(404);
await proxyCheck(404,'HEAD');
const deleted=await anon.from('media_public_assets').select('id').eq('id',id);
assert.ok(!deleted.error&&deleted.data?.length===0,'deleted Storage bytes revoke image without SQL refresh');
console.log('clean_slate_real_local_storage_and_rest_passed');
