import type {SupabaseClient} from '@supabase/supabase-js';
import {STORY_VIDEO_BUCKET,parsePreparedVideo,mediaSignature} from '@/lib/permissions/story-video-release';
import {ORIGINALS_BUCKET} from '@/lib/permissions/multimedia-originals';
/** Private preparation only. The normal authorized story publish RPC
 * atomically activates this exact saved draft after copies are verified. */
export async function prepareStoryVideo(db:SupabaseClient,storyId:string,rightsConfirmed:boolean){
 if(!rightsConfirmed)throw Error('Confirm publication rights first.');
 const {data,error}=await db.rpc('staff_prepare_story_video',{p_story:storyId,p_rights:true});
 if(error)throw Error(error.message);
 const release=parsePreparedVideo(data);if(release.storyId!==storyId)throw Error('Release mismatch');
 for(const f of release.files){
  if(f.copied)continue;
  const source=await db.storage.from(ORIGINALS_BUCKET).download(f.sourcePath);
  if(source.error||!source.data||source.data.size!==f.bytes||!mediaSignature(f.mime,new Uint8Array(await source.data.slice(0,64).arrayBuffer())))throw Error('Invalid '+f.role+' file');
  const copied=await db.storage.from(STORY_VIDEO_BUCKET).upload(f.path,source.data,{contentType:f.mime,cacheControl:'0',upsert:false});
  if(copied.error)throw Error('Copy interrupted; retry preparation.');
 }
 return release.releaseId;
}
