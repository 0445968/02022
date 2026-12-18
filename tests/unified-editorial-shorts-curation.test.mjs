import test from 'node:test';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';
import {defaultHomeArrangement,parseHomeArrangement,validShortsPlaylist,countArrangementChanges,movePlaylistVideo} from '../lib/permissions/homepage-arrangement.ts';
import {resolveExactPublishedVideos} from '../lib/permissions/unified-video-search.ts';
import {draftPreviewPlacements} from '../lib/permissions/homepage-draft-preview.ts';
const id=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
test('Shorts supports twelve distinct ordered pins alongside the original six video pins',()=>{
 const d=defaultHomeArrangement(),shorts=Array.from({length:12},(_,i)=>id(i+1)),both={...d,videoPlaylist:[id(15)],shortsPlaylist:shorts};
 assert.deepEqual(parseHomeArrangement(both),both);assert.equal(countArrangementChanges(both,d),2);
 assert.equal(countArrangementChanges({...d,shortsPlaylist:[]},d),0);
 assert.equal(validShortsPlaylist(shorts),true);assert.equal(validShortsPlaylist([...shorts,id(13)]),false);
 for(const bad of [[id(1),id(1)],['private'],null])assert.throws(()=>parseHomeArrangement({...d,shortsPlaylist:bad}));
 assert.throws(()=>parseHomeArrangement({order:d.order.filter(k=>k!=='videos'),mostRead:true,shortsPlaylist:shorts}));
 assert.throws(()=>parseHomeArrangement({...both,unexpected:true}));
 assert.equal(movePlaylistVideo(shorts,11,0)[0],id(12));
});
test('exact Shorts resolution omits unrelated recent rows and preserves requested order',async()=>{
 const releaseId=id(100);
 const row=n=>({storyId:id(n),releaseId,slug:'short-'+n,title:'Short '+n,description:'',language:'en',publishedAt:'2026-12-15T00:00:00Z',files:[{role:'primary',path:id(n)+'/'+releaseId+'/video.mp4',mime:'video/mp4'},{role:'cover',path:id(n)+'/'+releaseId+'/cover.jpg',mime:'image/jpeg'}]});
 const got=await resolveExactPublishedVideos([id(2),id(1),id(3)],async()=>[row(1),row(2),row(9)],'short');assert.deepEqual(got.map(x=>x.storyId),[id(2),id(1)]);
});
test('draft preview preserves selected positions and skips unavailable stories without mutation',()=>{
 const selections=[{slot:'lead',position:0,categoryId:null,storyId:id(2)},{slot:'headline_bar',position:0,categoryId:null,storyId:id(1)},{slot:'secondary',position:1,categoryId:null,storyId:id(3)}];
 const story=n=>({id:id(n),slug:'story-'+n,headline:'Story '+n,shortTitle:null,language:'en',publishedAt:'2001-01-01T00:00:00Z',primaryCategory:null,featuredImage:null});
 const before=JSON.stringify(selections),result=draftPreviewPlacements(selections,new Map([[id(1),story(1)],[id(2),story(2)]]),new Set([id(1)]));
 assert.equal(result.missing,2);assert.equal(result.placements[0].slot,'lead');assert.equal(result.placements[0].story.id,id(2));assert.equal(result.placements[0].active,true);assert.equal(JSON.stringify(selections),before);
});
test('curation extends versioned layout, public RPC only exposes active public release, preview is read-only',()=>{
 const sql=read('supabase/staged/unified_homepage_shorts_playlist.sql');
 for(const marker of ['cardinality(p_pins)>12','r.state=\'active\'','r.format=\'short\'','s.access_level::text=\'public\'','min(pin) over(partition by grouping)','jsonb_set(v.value,\'{shortsPlaylist}\'','and count(*)=count(distinct value)'])assert.ok(sql.includes(marker),marker);
 const controller=read('components/editorial/page-editor/front-page/FrontPageController.tsx');
 assert.match(controller,/onChange=\{shortsPlaylist=>changeArrangement/);assert.match(controller,/draftPreviewPlacements\(selections,storyById,staleStoryIds\)/);
 const route=read('app/api/front-page/preview-feed/route.ts');assert.match(route,/await readVersionedHomepage\(\)/);assert.match(route,/private, no-store/);assert.doesNotMatch(route,/export async function POST|changeVersionedHomepage/);
 const service=read('lib/services/front-page.ts').split('export async function getPublicTopStoryFallback')[1];assert.match(service,/query=query.is\('pcr_archive_original_at',null\)/);
});
