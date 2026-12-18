import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {videoSearchPattern,parseVideoSearchCandidates,resolveExactPublishedVideos} from '../lib/permissions/unified-video-search.ts';
import {unifiedShortPreviewManifest} from '../lib/permissions/unified-short-preview.ts';
const id=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
const releaseId=id(100);
function row(n,format='video'){
 const storyId=id(n),path=storyId+'/'+releaseId+'/';
 return {storyId,releaseId,slug:'video-'+n,title:'Video '+n,description:'',language:'es',recordingLanguage:'en',publishedAt:'2026-12-16T00:00:00Z',format,files:[{role:'primary',path:path+'video.mp4',mime:'video/mp4'},{role:'cover',path:path+'cover.jpg',mime:'image/jpeg'},{role:'captionEs',path:path+'es.vtt',mime:'text/vtt'}]};
}
test('video search uses literal wildcard escaping and validates bounded pages',()=>{
 assert.equal(videoSearchPattern('  100%_\\abc  '),'%100\\%\\_\\\\abc%');
 assert.equal(videoSearchPattern(''),'%%');
 assert.throws(()=>videoSearchPattern('x'.repeat(121)));
 const page=parseVideoSearchCandidates(Array.from({length:25},(_,i)=>({id:id(i+1)})));
 assert.equal(page.ids.length,24);assert.equal(page.hasMore,true);
 assert.deepEqual(parseVideoSearchCandidates([{id:id(1)}]),{ids:[id(1)],hasMore:false});
 assert.throws(()=>parseVideoSearchCandidates([{id:id(1)},{id:id(1)}]));
 assert.throws(()=>parseVideoSearchCandidates([{id:'not an id'}]));
 assert.throws(()=>parseVideoSearchCandidates(Array(26).fill({id:id(1)})));
});
test('older exact pins resolve in six-item batches, hide stale and unrelated fallback results',async()=>{
 const ids=Array.from({length:14},(_,i)=>id(i+1)),batches=[];
 const resolved=await resolveExactPublishedVideos(ids,async pins=>{
  batches.push(pins);return [...pins].reverse().filter(v=>v!==id(8)).map(v=>row(Number(v.slice(-12)))).concat(row(99));
 });
 assert.deepEqual(batches.map(v=>v.length),[6,6,2]);
 assert.deepEqual(resolved.map(v=>v.storyId),ids.filter(v=>v!==id(8)));
 await assert.rejects(()=>resolveExactPublishedVideos([id(1),id(1)],async()=>[]));
 await assert.rejects(()=>resolveExactPublishedVideos([id(1)],async()=>[{...row(1),files:[]}]));
 let calls=0;assert.deepEqual(await resolveExactPublishedVideos([],async()=>{calls++;return [];}),[]);assert.equal(calls,0);
});
test('inline preview binds the current short release and uses recording language for captions',()=>{
 const release=row(1,'short'),v=unifiedShortPreviewManifest(release,release);
 assert.equal(v.primaryPath,id(1)+'/'+releaseId+'/video.mp4');assert.equal(v.recordingLanguage,'en');
 assert.deepEqual(v.tracks,[{language:'es',path:id(1)+'/'+releaseId+'/es.vtt'}]);
 for(const mismatch of [{...release,releaseId:id(2)},{...release,storyId:id(2)},{...release,format:'video'},{...release,files:[{...release.files[0],path:'originals/private'},...release.files.slice(1)]}])assert.throws(()=>unifiedShortPreviewManifest(release,mismatch));
});
test('Page Editor keeps pinned inventory independent and Shorts lazily request only hovered public release',()=>{
 const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
 const editor=read('components/editorial/page-editor/front-page/VideoPlaylistEditor.tsx');
 for(const marker of ['.eq(\'status\',\'published\')','.eq(\'access_level\',\'public\')','.contains(\'body\'','.range(start,start+VIDEO_SEARCH_PAGE_SIZE)','resolveExactPublishedVideos','abort.abort()','[pins,retry,kind]'])assert.ok(editor.includes(marker),marker);
 const rail=read('components/editorial/home/UnifiedShortsBlock.tsx'),card=read('components/editorial/home/UnifiedShortCard.tsx'),player=read('components/editorial/home/ShortVideoPlayer.tsx');
 assert.match(rail,/hovered=\{index===null&&hovered===row.storyId\}/);
 assert.match(card,/if\(!hovered\)return/);
 assert.match(card,/unifiedShortPreviewManifest\(row,data\)/);
 assert.match(card,/prefers-reduced-motion: reduce/);
 assert.match(card,/captionBucket=\{STORY_VIDEO_BUCKET\}/);
 assert.match(player,/short.recordingLanguage\?\?short.language/);
 assert.match(player,/startHoverPreview\('mouse'\)/);
});
