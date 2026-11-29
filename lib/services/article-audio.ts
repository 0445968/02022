import 'server-only';
import {createHash} from 'node:crypto';
import type {SupabaseClient} from '@supabase/supabase-js';
import {getDataClient} from '@/lib/db/supabase-data-access';
import {isDevAuthBypass} from '@/lib/db/supabase-data';
import {privateDraftMediaEnabled} from '@/lib/permissions/private-draft-media';
import {getWorkspaceAccess} from '@/lib/services/newsroom-workspace';
import {DraftHttpError} from '@/lib/permissions/assigned-draft-http';
import {audioId,validAudioPath,privateAudioMime,audioSignature,parseAudioReserve,type AudioAsset,type AudioInventory} from '@/lib/permissions/article-audio';
import {MAX_AUDIO_BYTES,validAudioDuration} from '@/lib/permissions/article-audio-preflight';
export function articleAudioEnabled(){return privateDraftMediaEnabled()&&process.env.CT_ARTICLE_AUDIO_ENABLED==='true'&&!isDevAuthBypass();}
export async function audioClient(){if(!articleAudioEnabled())throw new DraftHttpError(404);const db=await getDataClient() as unknown as SupabaseClient;const {data:{user},error}=await db.auth.getUser();if(error||!user||user.is_anonymous||!user.email_confirmed_at||!(await getWorkspaceAccess()).allowed)throw new DraftHttpError(403);return {db,user};}
function fail(code?:string):never{throw new DraftHttpError(code==='42501'?403:code==='P0001'?429:code==='22023'||code==='23514'||code==='23502'?422:503);}
type InternalAsset=AudioAsset&{path:string;sha256:string|null};
async function inventory(db:SupabaseClient,id:string|null=null):Promise<{items:InternalAsset[];canReview:boolean;canUpload:boolean}>{
 const {data,error}=await db.rpc('staff_read_article_audio',{p_id:id});if(error)fail(error.code);
 if(!data||!Array.isArray(data.items)||data.items.length>50||typeof data.canReview!=='boolean'||typeof data.canUpload!=='boolean')throw new DraftHttpError(503);
 for(const a of data.items){
  const owner=typeof a?.path==='string'?a.path.split('/')[1]:'';
  if(!a||!audioId(a.id)||!privateAudioMime(a.mime)||!validAudioPath(a.path,owner,a.id,a.mime)||!Number.isSafeInteger(a.bytes)||a.bytes<1||a.bytes>MAX_AUDIO_BYTES||!validAudioDuration(a.duration)||!['reserved','pending','approved','rejected'].includes(a.state)||typeof a.mine!=='boolean'||!['name','caption','credit','transcript'].every(k=>typeof a[k]==='string')||(a.sha256!==null&&!/^[a-f0-9]{64}$/.test(a.sha256))||(a.state!=='reserved'&&!a.sha256))throw new DraftHttpError(503);
 }
 return data;
}
export async function readAudioInventory():Promise<AudioInventory>{const {db}=await audioClient();const r=await inventory(db);return {...r,items:r.items.map(({path: _path,sha256: _sha,...a})=>a)};}
export async function reserveAudio(raw:unknown){const input=parseAudioReserve(raw),{db,user}=await audioClient();const {data,error}=await db.rpc('staff_reserve_article_audio',{p_name:input.name,p_mime:input.mime,p_bytes:input.bytes,p_duration:input.duration,p_caption:input.caption,p_credit:input.credit,p_transcript:input.transcript});if(error)fail(error.code);if(!data||!validAudioPath(data.path,user.id,data.id,input.mime))throw new DraftHttpError(503);return {id:data.id as string,path:data.path as string};}
async function getAsset(id:string){if(!audioId(id))throw new DraftHttpError(404);const {db}=await audioClient(),r=await inventory(db,id);const a=r.items.find(x=>x.id===id);if(!a)throw new DraftHttpError(404);return {db,a,canReview:r.canReview};}
async function verifiedBlob(db:SupabaseClient,a:InternalAsset){
 const {data,error}=await db.storage.from('article-audio').download(a.path);
 if(error||!data||data.size!==a.bytes||data.size>MAX_AUDIO_BYTES)throw new DraftHttpError(409);
 const bytes=new Uint8Array(await data.arrayBuffer());
 if(!audioSignature(a.mime,bytes.slice(0,64)))throw new DraftHttpError(422);
 const sha=createHash('sha256').update(bytes).digest('hex');if(a.sha256!==null&&a.sha256!==sha)throw new DraftHttpError(409);
 return {sha,bytes};
}
export async function finishAudio(id:string){const {db,a}=await getAsset(id);if(!a.mine||!['reserved','pending'].includes(a.state))throw new DraftHttpError(403);const {sha}=await verifiedBlob(db,a);const {error}=await db.rpc('staff_finish_article_audio',{p_id:id,p_sha:sha});if(error)fail(error.code);}
export async function reviewAudio(id:string,input:{action:'approve'|'reject';rights:string|null;note:string;license:string|null;expires:string|null;embargo:string|null}){const {db,a,canReview}=await getAsset(id);if(!canReview||a.mine||a.state!=='pending')throw new DraftHttpError(403);const {sha}=await verifiedBlob(db,a);const {error}=await db.rpc('staff_review_article_audio',{p_id:id,p_action:input.action,p_sha:sha,p_rights:input.rights,p_note:input.note,p_license:input.license,p_expires:input.expires,p_embargo:input.embargo});if(error)fail(error.code);}
export async function previewAudio(id:string){const {db,a}=await getAsset(id);if(a.state==='reserved'||a.state==='rejected')throw new DraftHttpError(404);await verifiedBlob(db,a);const {data,error}=await db.storage.from('article-audio').createSignedUrl(a.path,60);if(error||!data?.signedUrl)throw new DraftHttpError(403);return {url:data.signedUrl,expiresInSeconds:60};}
