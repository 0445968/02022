import test from 'node:test';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';
import {parseUnifiedVideos,selectedVideo,videoArticlePath,unifiedVideoDirectoryEnabled} from '../lib/permissions/unified-video-directory.ts';
const storyId='00000000-0000-4000-8000-000000000001',releaseId='00000000-0000-4000-8000-000000000002',path=storyId+'/'+releaseId+'/';
const row={storyId,releaseId,slug:'video-one',title:'Video',description:'Caption',language:'es',publishedAt:'2026-12-15T12:00:00Z',files:[{role:'primary',path:path+'video.mp4',mime:'video/mp4'},{role:'cover',path:path+'cover.jpg',mime:'image/jpeg'},{role:'captionEs',path:path+'es.vtt',mime:'text/vtt'}]};
test('directory validates delivery paths and excludes private data',()=>{const [v]=parseUnifiedVideos([{...row,sourceBody:'private'}]);assert.equal(v.coverPath,path+'cover.jpg');assert.equal(v.hasCaptions,true);assert.equal(v.sourceBody,undefined);assert.equal(videoArticlePath(v,'en'),'/en/article/video-one');assert.throws(()=>parseUnifiedVideos([row,row]));assert.throws(()=>parseUnifiedVideos([{...row,slug:'../draft'}]));assert.throws(()=>parseUnifiedVideos([{...row,files:[{...row.files[0],path:'originals/private'},...row.files.slice(1)]}]));assert.equal(selectedVideo([v],'missing'),v);assert.equal(selectedVideo([],null),null);});
test('review flag fails closed in production',()=>{assert.equal(unifiedVideoDirectoryEnabled({}),false);assert.equal(unifiedVideoDirectoryEnabled({CT_UNIFIED_VIDEO_DIRECTORY_ENABLED:'true'}),true);for(const env of [{VERCEL_ENV:'production'},{VERCEL_TARGET_ENV:'production'},{PCR_MODERN_PRODUCTION_APPROVED:'true'}])assert.equal(unifiedVideoDirectoryEnabled({...env,CT_UNIFIED_VIDEO_DIRECTORY_ENABLED:'true'}),false);});
test('projection is public-only and uses existing arrangement controls',()=>{const sql=readFileSync(new URL('../supabase/staged/unified_public_video_directory.sql',import.meta.url),'utf8');assert.match(sql,/r.state='active'/);assert.match(sql,/s.status='published'/);assert.match(sql,/s.access_level::text='public'/);assert.match(sql,/r.format='video'/);const home=readFileSync(new URL('../components/editorial/home-page.tsx',import.meta.url),'utf8');assert.match(home,/videos:arrangement.videos\?\(unifiedVideos\?/);assert.match(home,/arrangement.order.map/);});

import {publicRecordingDirectoryEnabled} from '../lib/permissions/public-recording-directory.ts';
test('production directories require explicit opt-in and matching recording release',()=>{
 const prod={VERCEL_ENV:'production',PCR_MODERN_PRODUCTION_APPROVED:'true',DEV_AUTH_BYPASS:'false',CT_OWNER_LAUNCH_MODE:'false',CT_PRIVATE_MEDIA_BUCKET:'media-origin',CT_PRIVATE_PUBLIC_MEDIA_DELIVERY_ENABLED:'true',CT_UNIFIED_EDITORIAL_DRAFTS_ENABLED:'true',CT_UNIFIED_OWNER_RELEASE_ENABLED:'true',CT_UNIFIED_RECORDING_PUBLICATION_ENABLED:'true',CT_PCR_OWNER_EDITORIAL_PUBLICATION_ENABLED:'true',CT_STAFF_ACCESS_V2_ENABLED:'true',CT_STORY_TYPES_ENABLED:'true',CT_MEDIA_PRIVATE_DRAFTS_ENABLED:'true'};
 for(const kind of ['VIDEO','PODCAST']){
  const enabled={...prod,['CT_UNIFIED_'+kind+'_DIRECTORY_ENABLED']:'true'};
  assert.equal(publicRecordingDirectoryEnabled(kind,enabled),true);
  assert.equal(publicRecordingDirectoryEnabled(kind==='VIDEO'?'PODCAST':'VIDEO',enabled),false);
  for(const key of Object.keys(enabled))assert.equal(publicRecordingDirectoryEnabled(kind,{...enabled,[key]:undefined}),false,key);
 }
});
