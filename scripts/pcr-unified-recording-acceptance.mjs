/** Real local Storage/RPC and anonymous player acceptance; disposable synthetic data only. */
import assert from 'node:assert/strict';
import {randomUUID,createHash} from 'node:crypto';
import {parsePreparedVideo,parsePublicStoryVideo,mediaSignature,defaultRecordingCaption} from '../lib/permissions/story-video-release.ts';
const digest=b=>createHash('sha256').update(b).digest('hex');
const originals='multimedia-originals',delivery='story-video-delivery';
const reason='Synthetic isolated recording rights and publication';
export function syntheticWav(){
 const count=8000,b=Buffer.alloc(44+count*2);
 b.write('RIFF');b.writeUInt32LE(b.length-8,4);b.write('WAVEfmt ',8);
 b.writeUInt32LE(16,16);b.writeUInt16LE(1,20);b.writeUInt16LE(1,22);
 b.writeUInt32LE(8000,24);b.writeUInt32LE(16000,28);b.writeUInt16LE(2,32);
 b.writeUInt16LE(16,34);b.write('data',36);b.writeUInt32LE(count*2,40);
 for(let i=0;i<count;i++)b.writeInt16LE(Math.round(500*Math.sin(i*2*Math.PI*440/8000)),44+i*2);
 return b;
}
export async function runRecordingAcceptance({owner,reader,anonymous,users,check,sql,uuid,page,appOrigin,apiOrigin}){
 assert.equal(process.env.CI,'true');assert.equal(process.env.PCR_UNIFIED_HISTORICAL_ACCEPTANCE,'yes');
 assert.equal(appOrigin,'http://localhost:3016');assert.match(apiOrigin,/^http:\/\/(localhost|127\.0\.0\.1):54321$/);
 console.log('STAGE PCR unified recording delivery, curation and distribution');
 const ok=(label,r)=>{check(label+(r.error?' (code '+String(r.error.code??'unknown').replace(/[^a-zA-Z0-9_-]/g,'').slice(0,24)+')':''),!r.error);return r.data;};
 // Generate a real decodable video and cover inside local Chromium, not a
 // signature-only file, external download or a real newsroom recording.
 const generated=await page.evaluate(async()=>{
  const canvas=document.createElement('canvas');canvas.width=64;canvas.height=96;
  const ctx=canvas.getContext('2d');ctx.fillStyle='#145c80';ctx.fillRect(0,0,64,96);
  const cover=canvas.toDataURL('image/png').split(',')[1];
  const stream=canvas.captureStream(12),chunks=[];
  const rec=new MediaRecorder(stream,{mimeType:'video/webm;codecs=vp8'});
  const stopped=new Promise((resolve,reject)=>{rec.ondataavailable=e=>{if(e.data.size)chunks.push(e.data);};rec.onstop=resolve;rec.onerror=()=>reject(new Error('Synthetic recorder failed'));});
  try{rec.start();for(let i=0;i<12;i++){ctx.fillStyle=i%2?'#145c80':'#6b9fad';ctx.fillRect(0,0,64,96);ctx.fillStyle='#fff';ctx.fillRect(i*4,12,12,12);await new Promise(r=>setTimeout(r,90));}rec.stop();await stopped;
   const bytes=new Uint8Array(await new Blob(chunks,{type:'video/webm'}).arrayBuffer());
   return {cover,video:Array.from(bytes)};
  }finally{stream.getTracks().forEach(t=>t.stop());}
 });
 const bytesById=new Map();
 async function intake(name,mime,bytes){
  const r=ok('owner reserves '+mime,await owner.rpc('staff_multimedia_intake',{p_action:'reserve',p_name:name,p_mime:mime,p_bytes:bytes.length}));
  uuid(r.id);assert.equal(r.owner_id,users.owner.id);assert.equal(r.state,'reserved');
  ok('real private upload '+mime,await owner.storage.from(originals).upload(r.path,bytes,{contentType:mime,cacheControl:'0',upsert:false}));
  const saved=ok('owner verifies stored '+mime,await owner.rpc('staff_multimedia_intake',{p_action:'finish',p_id:r.id}));
  check('immutable original identity and length',saved.id===r.id&&saved.state==='stored'&&saved.bytes===bytes.length);
  bytesById.set(r.id,bytes);
  check('anonymous private original denied',!!(await anonymous.storage.from(originals).createSignedUrl(r.path,60)).error);
  check('reader private original denied',!!(await reader.storage.from(originals).createSignedUrl(r.path,60)).error);
  return saved;
 }
 const video=await intake('synthetic.webm','video/webm',Buffer.from(generated.video));
 const cover=await intake('synthetic.png','image/png',Buffer.from(generated.cover,'base64'));
 const caption=await intake('synthetic-es.vtt','text/vtt',Buffer.from('WEBVTT\n\n00:00:00.000 --> 00:00:01.000\nSubtítulo de prueba\n'));
 const audio=await intake('synthetic.wav','audio/wav',syntheticWav());
 const show=ok('owner creates synthetic podcast show',await owner.rpc('staff_manage_podcast_draft',{p_action:'create',p_kind:'show',p_payload:{title:'Synthetic recording series',description:'Disposable acceptance',language:'en',state:'draft'}}));
 uuid(show.id);
 async function draft(format,label,treatment,primary=video,relationships){
  const id=randomUUID(),slug='pcr-recording-'+id;
  const refs={version:1,primary:primary.id,cover:cover.id,...(primary===video?{captionEs:caption.id}:{})};
  const attrs={editorial:{version:1,format,treatment},editorialMedia:refs,...(relationships?{editorialRelationships:relationships}:{})};
  const body={type:'doc',attrs,content:[{type:'paragraph',content:[{type:'text',text:'Synthetic recording acceptance copy'}]}]};
  ok('owner saves '+format+' draft',await owner.from('stories').insert({id,slug,headline:label,summary:'Disposable acceptance',body,story_type:format==='audio'?'podcast_audio':'video_story',status:'draft',language:'en',access_level:'public',author_id:users.owner.id,created_by:users.owner.id,updated_by:users.owner.id}).select('id').single());
  return {id,slug,body,label,refs};
 }
 const first=await draft('video','Synthetic isolated video','watch');
 const short1=await draft('short','Synthetic isolated Short one','vertical');
 const short2=await draft('short','Synthetic isolated Short two','vertical');
 const episode=await draft('audio','Synthetic isolated podcast','episode',audio,{version:1,series:{showId:show.id,season:1,episode:1},related:[{storyId:first.id,kind:'related'}]});
 // A published transcript still requires the existing, independent
 // structured-content activation gate. Labels may also be editorial prose.
 episode.body.attrs.editorialBlocks={version:1,items:[
  {id:randomUUID(),kind:'transcript',fields:{speaker:'Synthetic speaker',time:'0:00.500',text:'Synthetic timed segment'}},
  {id:randomUUID(),kind:'transcript',fields:{speaker:'Synthetic speaker',time:'Opening',text:'Synthetic untimed segment'}},
  {id:randomUUID(),kind:'transcript',fields:{speaker:'Synthetic speaker',time:'0:09',text:'Synthetic unavailable time'}}]};
 ok('save podcast transcript draft',await owner.from('stories').update({body:episode.body,updated_by:users.owner.id}).eq('id',episode.id).select('id').single());
 const prepare=story=>owner.rpc('staff_prepare_story_video',{p_story:story.id,p_rights:true});
 const eligible=async (story,kind='draft')=>ok('read recording publication eligibility',await owner.rpc('staff_pcr_can_publish',{p_story:story.id,p_kind:kind}));
 const publicRelease=story=>anonymous.rpc('read_public_story_video',{p_story:story.id});
 async function command(story,kind='draft'){
  const state=ok('read exact saved recording fingerprint',await owner.rpc('staff_read_review',{p_story:story.id,p_kind:kind}));
  assert.match(state.fingerprint,/^[a-f0-9]{64}$/);
  return {p_story:story.id,p_kind:kind,p_request:randomUUID(),p_fingerprint:state.fingerprint,p_reason:reason};
 }
 async function copy(story,release){
  release=parsePreparedVideo(release);
  assert.equal(release.storyId,story.id);uuid(release.releaseId);
  for(const f of release.files){
   assert.match(f.path,new RegExp('^'+story.id+'/'+release.releaseId+'/[a-zA-Z0-9.]+$'));
   const expected=bytesById.get(story.refs[f.role]);assert.ok(expected);
   const source=ok('owner reads original for exact release',await owner.storage.from(originals).download(f.sourcePath));
   const b=Buffer.from(await source.arrayBuffer());assert.equal(digest(b),digest(expected));assert.equal(b.length,f.bytes);assert.ok(mediaSignature(f.mime,new Uint8Array(b.subarray(0,64))));
   if(!f.copied)ok('copy original to release-only delivery path',await owner.storage.from(delivery).upload(f.path,b,{contentType:f.mime,cacheControl:'0',upsert:false}));
   check('prepared delivery remains private',!!(await anonymous.storage.from(delivery).createSignedUrl(f.path,60)).error);
  }
  const again=ok('retry exact preparation',await prepare(story));
  check('preparation replay keeps release identity and verifies all copies',again.releaseId===release.releaseId&&again.files.every(f=>f.copied===true));
 }
 check('recording publication defaults disabled',sql('recording gate',['-Atc',"select (not enabled and not revisions_enabled)::text from newsroom_private.unified_recording_publication_settings where singleton"])==='true');
 check('recording without rights denied',(await owner.rpc('staff_prepare_story_video',{p_story:first.id,p_rights:false})).error?.code==='42501');
 check('reader cannot prepare release',(await reader.rpc('staff_prepare_story_video',{p_story:first.id,p_rights:true})).error?.code==='42501');
 check('unpublished recording absent from anonymous projection',ok('read draft manifest',await publicRelease(first))===null);
 const initial=ok('prepare saved video',await prepare(first));
 await copy(first,initial);
 check('prepared recording still denied by default gate',!(await eligible(first)));
 sql('activate recording publication in disposable CI only',['-c',"update newsroom_private.unified_recording_publication_settings set enabled=true where singleton"]);
 check('fully copied exact recording now eligible',await eligible(first));
 // A change outside the recording references must invalidate preparation.
 ok('change saved video headline',await owner.from('stories').update({headline:first.label+' updated',updated_by:users.owner.id}).eq('id',first.id).select('id').single());
 first.label+=' updated';
 check('changed saved copy invalidates previous recording preparation',!(await eligible(first)));
 check('stale preparation cannot publish',(await owner.rpc('staff_pcr_publish_story',await command(first))).error?.code==='42501');
 const ready=ok('prepare changed exact saved video',await prepare(first));
 check('changed saved copy receives new release identity',ready.releaseId!==initial.releaseId);
 check('incomplete delivery cannot publish',!(await eligible(first)));
 await copy(first,ready);
 async function publish(story,release,kind='draft'){
  const args=await command(story,kind);
  check('reader cannot publish recording',(await reader.rpc('staff_pcr_publish_story',args)).error?.code==='42501');
  check('recording has all exact-copy publication prerequisites',await eligible(story,kind));
  check('owner publishes exact immutable recording',ok('owner recording RPC',await owner.rpc('staff_pcr_publish_story',args)).status==='published');
  const manifest=parsePublicStoryVideo(ok('anonymous active recording manifest',await publicRelease(story)));
  check('active manifest points to intended release and language',manifest.releaseId===release.releaseId&&manifest.recordingLanguage==='en'&&manifest.files.length===release.files.length);
  if(manifest.format!=='audio')check('original-language reader caption default is off; Spanish selects available track',defaultRecordingCaption(manifest,'en')===null&&defaultRecordingCaption(manifest,'es')==='es');
  check('private original references stripped from live body',sql('live private refs',['-Atc',"select (not (body->'attrs'?'editorialMedia') and not (body->'attrs'?'editorialRelationships'))::text from public.stories where id="+uuid(story.id)])==='true');
  for(const f of manifest.files){
   const signed=ok('anonymous signs active '+f.role,await anonymous.storage.from(delivery).createSignedUrl(f.path,60));
   assert.equal(new URL(signed.signedUrl).origin,apiOrigin);
   const res=await fetch(signed.signedUrl,{redirect:'error',signal:AbortSignal.timeout(10000)});
   check('anonymous reads exact published '+f.role+' bytes',res.ok&&digest(Buffer.from(await res.arrayBuffer()))===digest(bytesById.get(story.refs[f.role])));
  }
  return manifest;
 }
 const publishedVideo=await publish(first,ready);
 check('old unactivated preparation remains private',!!(await anonymous.storage.from(delivery).createSignedUrl(initial.files[0].path,60)).error);
 for(const story of [short1,short2,episode]){
  const release=ok('prepare '+story.label,await prepare(story));await copy(story,release);
  if(story===episode){check('structured transcript remains disabled by default',!(await eligible(story)));sql('activate structured transcript in disposable CI only',['-c',"update newsroom_private.unified_structured_publication_settings set enabled=true where singleton"]);}
  story.release=await publish(story,release);
 }
 // Same-format recording revision must use a separate activation switch
 // and create a fresh immutable release without resetting publication time.
 const publishedAt=sql('recording initial timestamp',['-Atc'],'select published_at::text from public.stories where id='+uuid(first.id));
 const revisedTitle=first.label+' revised';
 ok('owner saves same-format recording revision',await owner.from('story_revisions').insert({story_id:first.id,slug:first.slug,headline:revisedTitle,summary:'Disposable acceptance',body:first.body,story_type:'video_story',status:'draft',language:'en',access_level:'public',author_id:users.owner.id,created_by:users.owner.id,updated_by:users.owner.id}).select('id').single());
 check('recording revision remains separately disabled',(await prepare(first)).error?.code==='42501');
 check('anonymous still sees original active release before revision',ok('read prior active manifest',await publicRelease(first)).releaseId===publishedVideo.releaseId);
 sql('activate synthetic recording revisions only',['-c',"update newsroom_private.unified_recording_publication_settings set revisions_enabled=true where singleton"]);
 const revisedRelease=ok('prepare same-format revision',await prepare(first));check('revision receives new immutable release',revisedRelease.releaseId!==publishedVideo.releaseId);
 await copy(first,revisedRelease);
 first.label=revisedTitle;
 const activeRevision=await publish(first,revisedRelease,'revision');
 check('recording revision preserves original publication timestamp',sql('recording revision timestamp',['-Atc'],'select published_at::text from public.stories where id='+uuid(first.id))===publishedAt);
 check('prior manifest is retired and cannot receive a new public signed URL',!!(await anonymous.storage.from(delivery).createSignedUrl(publishedVideo.files[0].path,60)).error);
 const restored=ok('owner restores current live recording selections',await owner.rpc('staff_read_recording_restore_body',{p_story:first.id,p_version:null}));
 check('restored recording uses original immutable source selections',restored?.attrs?.editorialMedia?.primary===video.id&&restored?.attrs?.editorialMedia?.cover===cover.id);
 const shorts=async pins=>ok('anonymous ordered Shorts directory',await anonymous.rpc('read_unified_curated_shorts',{p_limit:12,p_pins:pins,p_locale:'en'}));
 const ordered=await shorts([short1.id,short2.id]);
 check('manual pins control actual public Shorts order',ordered[0]?.storyId===short1.id&&ordered[1]?.storyId===short2.id&&!ordered.some(r=>r.storyId===first.id));
 const videos=ok('anonymous public video directory',await anonymous.rpc('read_unified_curated_videos',{p_limit:6,p_pins:[first.id],p_locale:'en'}));
 check('video directory excludes Shorts and podcast',videos[0]?.storyId===first.id&&!videos.some(r=>[short1.id,short2.id,episode.id].includes(r.storyId)));
 const episodeRead=async()=>ok('anonymous podcast directory',await anonymous.rpc('read_unified_podcast_directory',{p_show:show.id,p_story:episode.id}))[0];
 check('website podcast release does not imply external distribution',(await episodeRead())?.distributed===false);
 const args={p_story:episode.id,p_release:episode.release.releaseId,p_approved:true,p_reason:reason};
 check('reader cannot approve external distribution',(await reader.rpc('staff_manage_unified_podcast_distribution',args)).error?.code==='42501');
 check('approval must match exact current release',(await owner.rpc('staff_manage_unified_podcast_distribution',{...args,p_release:activeRevision.releaseId})).error?.code==='22023');
 check('owner approves external distribution',ok('exact release distribution approval',await owner.rpc('staff_manage_unified_podcast_distribution',args)).ok===true);
 check('external distribution appears in public directory',(await episodeRead())?.distributed===true);
 check('owner withdraws distribution',ok('exact release distribution withdrawal',await owner.rpc('staff_manage_unified_podcast_distribution',{...args,p_approved:false})).ok===true);
 check('website remains public after distribution withdrawal',(await episodeRead())?.distributed===false);
 // Anonymous real browser: actual media element decodes delivered video
 // and audio; exact signed paths and byte equality were verified above.
 for(const [story,kind,button] of [[first,'video','Play video'],[short2,'video','Play video'],[episode,'audio','Play recording']]){
  const response=await page.goto(appOrigin+'/en/article/'+story.slug,{waitUntil:'load',timeout:20000});
  check('anonymous recording article HTTP '+kind,!!response?.ok());
  await page.getByRole('heading',{level:1,name:story.label,exact:true}).waitFor();
  if(story===episode){
   // Listen for an actual seek, not merely playback which eventually advances.
   await page.evaluate(()=>{window.__pcrTranscriptSeeks=[];document.addEventListener('seeking',e=>{if(e.target instanceof HTMLAudioElement)window.__pcrTranscriptSeeks.push(e.target.currentTime);},{capture:true});});
   await page.getByRole('button',{name:'Play from 0:00.500',exact:true}).click();
   await page.waitForFunction(()=>window.__pcrTranscriptSeeks.some(t=>t>=0.45&&t<0.75),undefined,{timeout:20000});
   check('anonymous podcast transcript initiates real timecode seek',true);
   check('unparseable transcript label remains plain text',await page.getByRole('button',{name:'Play from Opening',exact:true}).count()===0&&await page.getByText('Opening',{exact:true}).isVisible());
   await page.getByRole('button',{name:'Play from 0:09',exact:true}).click();
   await page.getByText('This transcript timecode is outside the available recording.',{exact:true}).waitFor();
   check('out-of-range transcript time is explicitly rejected',true);
  }else await page.getByRole('button',{name:button,exact:true}).click();
  await page.locator('article '+kind).first().waitFor();
  await page.waitForFunction(k=>[...document.querySelectorAll('article '+k)].some(v=>v.readyState>=2&&!v.error),kind,{timeout:20000});
  check('anonymous browser decodes actual '+kind+' delivery',true);
  if(kind==='video')check('Spanish caption track is available in browser',await page.locator('article video track[srclang="es"]').count()>0);
 }
 // Withdrawing a Short removes it from curated pins and denies fresh
 // issuance of delivery URLs. Existing already-issued signatures may live
 // until expiry; the test intentionally does not assert immediate revocation.
 ok('owner archives one synthetic Short',await owner.from('stories').update({status:'archived',updated_by:users.owner.id}).eq('id',short1.id).select('id').single());
 check('withdrawn Short is absent from public release projection',ok('read withdrawn Short manifest',await publicRelease(short1))===null);
 check('stale Short pin is ignored and next public pin retained',(await shorts([short1.id,short2.id]))[0]?.storyId===short2.id);
 check('withdrawn Short cannot receive new public signature',!!(await anonymous.storage.from(delivery).createSignedUrl(short1.release.files[0].path,60)).error);
 check('no publication permits persist across recording operations',sql('recording permit cleanup',['-Atc',"select (not exists(select 1 from newsroom_private.publication_permits))::text"])==='true');
 // Reset only the local synthetic activation switch. Stack teardown removes
 // the fixture; this is not an actual restored-data or production test.
 sql('disable synthetic recording switch',['-c',"update newsroom_private.unified_recording_publication_settings set enabled=false,revisions_enabled=false where singleton"]);
 sql('disable synthetic structured switch',['-c',"update newsroom_private.unified_structured_publication_settings set enabled=false where singleton"]);
}
