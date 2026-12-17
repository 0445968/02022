import {projectPublicBody} from '../lib/permissions/public-content-contract.ts';
import test from 'node:test';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';
import {parsePreparedVideo,parsePublicStoryVideo,parseRecordingContext,mediaSignature} from '../lib/permissions/story-video-release.ts';
const storyId='00000000-0000-4000-8000-000000000001',releaseId='00000000-0000-4000-8000-000000000002',path=storyId+'/'+releaseId+'/';
const files=[{role:'primary',mime:'video/mp4',path:path+'video.mp4'},{role:'cover',mime:'image/jpeg',path:path+'cover.jpg'}];
test('public release accepts only exact delivery paths, required roles and no private output',()=>{const r={storyId,releaseId,format:'short',language:'es',files};assert.deepEqual(parsePublicStoryVideo(r),r);assert.throws(()=>parsePublicStoryVideo({...r,files:[files[0]]}));assert.throws(()=>parsePublicStoryVideo({...r,files:[{...files[0],path:'originals/secret'},files[1]]}));assert.equal(parsePublicStoryVideo({...r,files:[{...files[0],sourcePath:'secret'},files[1]]}).files[0].sourcePath,undefined);});
test('preparation validates source paths, size and role',()=>{const r={storyId,releaseId,files:files.map((f,i)=>({...f,sourcePath:'originals/'+storyId+'/'+releaseId+(i?'.jpg':'.mp4'),bytes:100,copied:false}))};assert.deepEqual(parsePreparedVideo(r),r);assert.throws(()=>parsePreparedVideo({...r,files:[{...r.files[0],sourcePath:'../secret'},r.files[1]]}));});
test('delivery signature checks reject arbitrary bytes',()=>{assert.ok(mediaSignature('video/mp4',new TextEncoder().encode('0000ftyp1234')));assert.ok(mediaSignature('text/vtt',new TextEncoder().encode('WEBVTT\n')));assert.ok(!mediaSignature('image/jpeg',new Uint8Array([0,1,2])));});
test('candidate preserves existing permission, verifies copies, strips source references, and gates delivery',()=>{const sql=readFileSync(new URL('../supabase/staged/unified_story_video_release.sql',import.meta.url),'utf8');assert.match(sql,/publication_permitted\(new.id\)/);assert.match(sql,/source_body=old.body and source_updated_at=old.updated_at/);assert.match(sql,/Delivery copy incomplete/);assert.match(sql,/new.body:=new.body#-'/);assert.match(sql,/story-video-delivery','story-video-delivery',false/);assert.match(sql,/r.state='active' and s.status='published'/);assert.match(sql,/Verified recording revision required/);});

test('audio uses the same manifest with exact paths and cannot carry video captions',()=>{
 const audio=[{role:'primary',mime:'audio/mpeg',path:path+'audio.mp3'},files[1]];
 assert.equal(parsePublicStoryVideo({storyId,releaseId,format:'audio',language:'en',files:audio}).files[0].mime,'audio/mpeg');
 assert.throws(()=>parsePublicStoryVideo({storyId,releaseId,format:'video',language:'en',files:audio}));
 assert.throws(()=>parsePublicStoryVideo({storyId,releaseId,format:'audio',language:'en',files:[...audio,{role:'captionEn',mime:'text/vtt',path:path+'en.vtt'}]}));
 assert.ok(mediaSignature('audio/mpeg',new TextEncoder().encode('ID3')));
 assert.ok(mediaSignature('audio/wav',new TextEncoder().encode('RIFF0000WAVE')));
 assert.ok(!mediaSignature('audio/wav',new TextEncoder().encode('RIFF0000WEBP')));
});
test('public context projects only display fields and rejects injected routes',()=>{
 const raw={series:{title:'Island voices',season:1,episode:2,showId:'private'},related:[{slug:'island-news',title:'News',language:'es',kind:'coverage',storyId:'private'}]};
 assert.deepEqual(parseRecordingContext(raw),{series:{title:'Island voices',season:1,episode:2},related:[{slug:'island-news',title:'News',language:'es',kind:'coverage'}]});
 assert.throws(()=>parseRecordingContext({...raw,related:[{...raw.related[0],slug:'../private'}]}));
});
test('recording context is release-bound, public-only and source relationships are stripped',()=>{
 const sql=readFileSync(new URL('../supabase/staged/unified_story_video_release.sql',import.meta.url),'utf8');
 assert.match(sql,/Podcast show required/);assert.match(sql,/Caption[s] require video/);assert.match(sql,/t.status='published' and t.access_level::text='public'/);
 assert.match(sql,/#-'{attrs,editorialRelationships}'/);
});

test('public body defense strips private draft roots while preserving presentation and prose',()=>{const body={type:'doc',attrs:{editorial:{version:1,format:'audio',treatment:'episode'},editorialMedia:{primary:'secret'},editorialRelationships:{series:{showId:'private'}},articleLayout:'wide'},content:[{type:'paragraph',content:[{type:'text',text:'Hello'}]}]};const p=projectPublicBody(body,new Map());assert.equal(p.attrs.editorialMedia,undefined);assert.equal(p.attrs.editorialRelationships,undefined);assert.equal(p.attrs.articleLayout,'wide');assert.deepEqual(p.content,body.content);assert.equal(body.attrs.editorialMedia.primary,'secret');});
