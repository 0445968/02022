/** Synthetic historical acceptance using the same owner HTTP/browser paths as the newsroom. */
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';

const ORIGINAL='2001-02-03T23:30:00.123456-05:00';
const COPY='Synthetic archived newsroom acceptance copy';
const CREDIT='Synthetic fixture photographer';
const ALT='Synthetic archival image';
const hash=bytes=>createHash('sha256').update(bytes).digest('hex');

export async function prepareHistoricalUploads({ctx,page,appOrigin,apiOrigin,users,check,sql,uuid,json,anonKey,registerFixtureMedia}){
 assert.equal(process.env.CI,'true');
 assert.equal(process.env.PCR_UNIFIED_HISTORICAL_ACCEPTANCE,'yes');
 assert.equal(appOrigin,'http://localhost:3016');
 assert.match(apiOrigin,/^http:\/\/(localhost|127\.0\.0\.1):54321$/);
 const write={headers:{Origin:appOrigin}};
 const endpoint=appOrigin+'/api/media/drafts';
 // Use a real browser-generated decodable image, never a production object.
 const bytes=Buffer.from(await page.evaluate(()=>{
  const canvas=document.createElement('canvas');canvas.width=32;canvas.height=24;
  const context=canvas.getContext('2d');context.fillStyle='#12647a';context.fillRect(0,0,32,24);
  return canvas.toDataURL('image/png').split(',')[1];
 }),'base64');
 const sourceDigest=hash(bytes);
 const upload=async(name,buffer)=>{
  const response=await ctx.request.post(endpoint,{...write,multipart:{file:{name,mimeType:'image/png',buffer}}});
  check('owner private image intake (HTTP '+response.status()+')',response.status()===201);
  const result=await json('private media intake',response);
  uuid(result.draft.id);
  return result.draft.id;
 };
 const id=await upload('archive-source.png',bytes);
 check('private source digest stored',sql('private source digest',['-Atc',"select source_sha256 from public.media_private_drafts where id="+uuid(id)])===sourceDigest);
 const privatePath=sql('private object path',['-Atc',"select storage_path from public.media_private_drafts where id="+uuid(id)]);
 assert.match(privatePath,/^drafts\/[a-f0-9-]+\/[a-zA-Z0-9._/-]+$/);
 const denied=await fetch(apiOrigin+'/storage/v1/object/public/media-drafts/'+privatePath,{redirect:'error',signal:AbortSignal.timeout(10000)});
 check('anonymous private-original bytes denied',!denied.ok);
 const rights={confirmRights:true,rightsStatus:'owned',rightsNotes:'Synthetic disposable archive image rights',credit:CREDIT,altText:ALT,title:'Synthetic archive fixture'};
 const approve=async draft=>{
  const res=await ctx.request.post(endpoint+'/'+draft+'/approve',{...write,data:rights});
  check('owner rights review promotes image (HTTP '+res.status()+')',res.ok());
  const promoted=await json('owner media approval',res);
  assert.equal(promoted.state,'published');uuid(promoted.mediaId);
  const url=new URL(promoted.publicUrl);
  assert.equal(url.origin,apiOrigin);
  assert.ok(url.pathname.startsWith('/storage/v1/object/public/media/'));
  check('approved catalog credit, rights and identity',sql('approved archive media',['-Atc',"select (status='approved' and rights_status='owned' and credit='Synthetic fixture photographer')::text from public.media_assets where id="+uuid(promoted.mediaId)])==='true');
  return {mediaId:promoted.mediaId,url:url.href};
 };
 const source=await approve(id);
 // Synthetic Storage API byte roundtrip: export the promoted bytes, then
 // re-ingest into a different object and verify that restored public bytes
 // and the recorded catalog identity match. Never claim actual backup restore.
 const archived=await fetch(source.url,{redirect:'error',signal:AbortSignal.timeout(10000)});
 check('synthetic Storage source downloadable anonymously',archived.ok);
 const payload=Buffer.from(await archived.arrayBuffer());
 check('synthetic exported bytes match source',hash(payload)===sourceDigest);
 const restoredDraft=await upload('archive-roundtrip.png',payload);
 const restored=await approve(restoredDraft);
 check('synthetic Storage replay creates independent catalog identity',restored.mediaId!==source.mediaId&&restored.url!==source.url);
 const downloaded=await fetch(restored.url,{redirect:'error',signal:AbortSignal.timeout(10000)});
 check('synthetic Storage replay public bytes verified',downloaded.ok&&hash(Buffer.from(await downloaded.arrayBuffer()))===sourceDigest);
 const replay=await ctx.request.post(endpoint+'/'+restoredDraft+'/approve',{...write,data:rights});
 check('owner approval replay preserves catalog identity',replay.ok()&&(await json('approval replay',replay)).mediaId===restored.mediaId);
 // The exact production admission view deliberately refuses loopback URLs.
 // Keep its SQL and all rights rules intact. After verifying the actual local
 // upload and replay above, give ONLY the disposable catalog row a canonical
 // HTTPS-shaped URL. The browser intercept maps that exact URL to the real
 // local public Storage object; no request goes to a hosted Supabase project.
 check('production admission rejects loopback catalog URL',sql('local origin guard',['-Atc',"select (not exists(select 1 from newsroom_private.assigned_approved_media where id="+uuid(restored.mediaId)+"))::text"])==='true');
 const deliveryUrl=restored.url;
 const canonicalUrl='https://synthetic-pcr-fixture-000000.supabase.co'+new URL(deliveryUrl).pathname;
 const quote=value=>"'"+value.replaceAll("'","''")+"'";
 const normalized=sql('canonical fixture catalog URL',['-Atc',"update public.media_assets set url="+quote(canonicalUrl)+" where id="+uuid(restored.mediaId)+" and url="+quote(deliveryUrl)+" returning id"]);
 check('only disposable approved catalog row normalized',normalized.split('\n').includes(restored.mediaId));
 registerFixtureMedia(canonicalUrl,deliveryUrl);
 restored.url=canonicalUrl;
 const nodeJson=sql('read exact approved image node',['-Atc','select node from newsroom_private.assigned_approved_media where id='+uuid(restored.mediaId)]);
 check('production media eligibility admits canonical fixture path',!!nodeJson);
 const inline=JSON.parse(nodeJson);
 assert.equal(inline.attrs.src,canonicalUrl);assert.equal(inline.attrs.alt,ALT);assert.equal(inline.attrs.credit,CREDIT);
 // Never invent approval attributes. Use the same exact projection required
 // by check_publication_media, including optional description and credit.
 const altered=structuredClone(inline);altered.attrs.credit='Unapproved changed credit';
 const invalidBody={type:'doc',content:[altered]};
 sql('altered approved image must fail',['-v','ON_ERROR_STOP=1','-c',`do $test$ begin
  begin perform newsroom_private.check_publication_media(${quote(JSON.stringify(invalidBody))}::jsonb,null,null);
   raise exception 'Modified credit passed';
  exception when sqlstate '22023' then null;end;
 end $test$;`]);
 check('exact publication validator rejects modified approved image credit',true);
 const categoryId=sql('synthetic category',['-Atc','select id from public.categories where active order by id limit 1']);
 uuid(categoryId); // Require a category in the seeded fixture, do not silently omit it.
 const drafts=[];
 for(const storyType of ['news_report','opinion']){
  const headline=storyType==='opinion'?'Synthetic historical opinion':'Synthetic historical news report';
  const create=await ctx.request.post(appOrigin+'/api/stories/create',{...write,data:{headline,language:'en',storyType,authorId:users.legacy.id}});
  check('cookie-authenticated historical '+storyType+' draft creation (HTTP '+create.status()+')',create.ok());
  const draft=await json('historical creation',create);
  const storyId=draft.id;uuid(storyId);assert.match(draft.slug,/^[a-z0-9-]+$/);
  const body={type:'doc',content:[{type:'paragraph',content:[{type:'text',text:COPY}]},inline]};
  const saved=await ctx.request.put(appOrigin+'/api/stories/'+storyId,{...write,data:{headline,body,originallyPublishedAt:ORIGINAL,featuredImageId:restored.mediaId,imageCredit:CREDIT,imageCaption:ALT,primaryCategoryId:categoryId,categoryIds:[categoryId],createVersion:true}});
  check('cookie-authenticated historical '+storyType+' save with version and approved image (HTTP '+saved.status()+')',saved.ok());
  check('stored archive draft keeps date, byline, category, cover and inline image',sql('archive draft completeness',['-Atc',"select (status='draft' and originally_published_at='"+ORIGINAL+"'::timestamptz and author_id="+uuid(users.legacy.id)+" and created_by="+uuid(users.owner.id)+" and primary_category_id="+uuid(categoryId)+" and featured_image_id="+uuid(restored.mediaId)+" and (body->'content'->1->'attrs'->>'mediaAssetId')='"+restored.mediaId+"' and exists(select 1 from public.story_versions v where v.story_id=s.id))::text from public.stories s where id="+uuid(storyId)])==='true');
  // Re-save the actual database serialization, including offset and
  // microseconds. Also require the API to reject malformed/future inputs
  // without altering the persisted exact source instant.
  const roundTrip=sql('archive stored ISO timestamp',['-Atc',"select to_jsonb(originally_published_at)#>>'{}' from public.stories where id="+uuid(storyId)]);
  assert.match(roundTrip,/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.123456(?:Z|[+-]\d{2}:\d{2})$/);
  const resaved=await ctx.request.put(appOrigin+'/api/stories/'+storyId,{...write,data:{originallyPublishedAt:roundTrip}});
  check('cookie-authenticated resave of exact stored timezone/microseconds (HTTP '+resaved.status()+')',resaved.ok());
  for(const invalid of ['2001-02-30T00:00:00+00:00','2001-02-03T24:00:00Z','9999-12-31T23:59:59Z']){
   const denied=await ctx.request.put(appOrigin+'/api/stories/'+storyId,{...write,data:{originallyPublishedAt:invalid}});
   check('invalid historical timestamp denied (HTTP '+denied.status()+')',denied.status()===422);
  }
  check('original instant preserved after valid and rejected resaves',sql('exact timestamp resave',['-Atc',"select (originally_published_at='"+ORIGINAL+"'::timestamptz)::text from public.stories where id="+uuid(storyId)])==='true');
  for(const [table,filter] of [['stories','id'],['story_versions','story_id']]){
   const read=await fetch(apiOrigin+'/rest/v1/'+table+'?select=id&'+filter+'=eq.'+storyId,{headers:{apikey:anonKey,Authorization:'Bearer '+anonKey},redirect:'error',signal:AbortSignal.timeout(10000)});
   check('anonymous cannot read saved historical '+table,read.status===401||read.status===403||(read.ok&&Array.isArray(await read.clone().json())&&(await read.json()).length===0));
  }
  drafts.push({id:storyId,slug:draft.slug,headline,storyType});
 }
 return {drafts,media:restored,sourceDigest,privateDraft:restoredDraft};
}

export async function verifyHistoricalPublication({draft,sql,uuid,check}){
 const results=JSON.parse(sql('historical browser publication',['-Atc',"select jsonb_build_object('published',status='published' and access_level='public','story_type',story_type::text='"+draft.storyType+"','archive_marker',pcr_archive_original_at='"+ORIGINAL+"'::timestamptz,'feed_sort_date',pcr_feed_at='"+ORIGINAL+"'::timestamptz,'original_date',originally_published_at='"+ORIGINAL+"'::timestamptz,'actual_publication_current',published_at>now()-interval '1 hour','no_new_notice',not exists(select 1 from newsroom_private.reader_notice_events n where n.story_id=s.id and n.kind='story')) from public.stories s where id="+uuid(draft.id)]));
 for(const [field,value] of Object.entries(results))check('historical '+draft.storyType+' '+field,value===true);
}

export async function verifyHistoricalPublicPages({page,appOrigin,historicalUploads,check}){
 for(const draft of historicalUploads.drafts){
  const path='/en/article/'+draft.slug;
  const response=await page.goto(appOrigin+path,{waitUntil:'load',timeout:20000});
  await page.getByRole('heading',{level:1,name:draft.headline,exact:true}).waitFor({state:'visible'});
  await page.getByText(COPY,{exact:true}).first().waitFor({state:'visible'});
  check('anonymous '+draft.storyType+' public historical article',!!response?.ok()&&new URL(page.url()).pathname===path);
  // Browser checks decoding, not merely a URL in the database.
  // Both cover and inline use the same approved synthetic image.
  for(const img of await page.locator('article img').all())await img.scrollIntoViewIfNeeded({timeout:5000});
  await page.waitForFunction(({url,alt})=>[...document.images].filter(img=>img.alt===alt||[img.currentSrc,img.src].some(src=>{try{const u=new URL(src);return src===url||u.searchParams.get('url')===url;}catch{return false;}})).filter(img=>img.complete&&img.naturalWidth>0).length>=2,{url:historicalUploads.media.url,alt:ALT},{timeout:20000});
  check('anonymous browser decodes historical cover and inline images',true);
 }
 const home=await page.goto(appOrigin+'/en',{waitUntil:'load',timeout:20000});
 check('historical uploads excluded from automatic homepage',!!home?.ok()&&(await Promise.all(historicalUploads.drafts.map(draft=>page.locator('a[href="/en/article/'+draft.slug+'"]').count()))).every(n=>n===0));
}
