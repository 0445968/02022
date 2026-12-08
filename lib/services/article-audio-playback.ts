import 'server-only';
import {createClient} from '@supabase/supabase-js';
import {createHash} from 'node:crypto';
import {articleAudioEnabled} from '@/lib/services/article-audio';
import {audioId,privateAudioMime,validAudioPath,audioSignature} from '@/lib/permissions/article-audio';
import {MAX_AUDIO_BYTES,validAudioDuration} from '@/lib/permissions/article-audio-preflight';
type Manifest={id:string;path:string;mime:string;bytes:number;sha256:string;caption:string;credit:string;transcript:string;duration:number};
function client(){
 const key=process.env.CT_ARTICLE_AUDIO_PLAYBACK_SERVICE_KEY,url=process.env.NEXT_PUBLIC_SUPABASE_URL;
 if(!articleAudioEnabled()||process.env.CT_ARTICLE_AUDIO_PUBLIC_PLAYBACK_ENABLED!=='true'||!key||!url)return null;
 return createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false}});
}
async function manifest(story:string,id:string){
 if(!audioId(story)||!audioId(id))return null;
 const db=client();if(!db)return null;
 const {data,error}=await db.rpc('article_audio_playback_manifest',{p_story:story,p_audio:id});
 const a=data as Manifest|null;
 if(error||!a||a.id!==id||!privateAudioMime(a.mime)||typeof a.path!=='string'||!validAudioPath(a.path,a.path.split('/')[1],a.id,a.mime)||!Number.isSafeInteger(a.bytes)||a.bytes<1||a.bytes>MAX_AUDIO_BYTES||!validAudioDuration(a.duration)||!(/^[a-f0-9]{64}$/.test(a.sha256))||typeof a.caption!=='string'||typeof a.credit!=='string'||typeof a.transcript!=='string'||!a.transcript.trim())return null;
 return {db,a};
}
export async function publicAudioMetadata(story:string,id:string){const r=await manifest(story,id);if(!r)return null;return {caption:r.a.caption,credit:r.a.credit,transcript:r.a.transcript,duration:r.a.duration};}
export async function publicAudioBytes(story:string,id:string){
 const r=await manifest(story,id);if(!r)return null;
 const {db,a}=r;
 const {data,error}=await db.storage.from('article-audio').download(a.path);
 if(error||!data||data.size!==a.bytes)return null;
 const bytes=new Uint8Array(await data.arrayBuffer());
 if(!audioSignature(a.mime,bytes.slice(0,64))||createHash('sha256').update(bytes).digest('hex')!==a.sha256)return null;
 // Rights and the current published body may change while reading the file.
 const fresh=await manifest(story,id);if(!fresh||fresh.a.sha256!==a.sha256||fresh.a.path!==a.path)return null;
 return {bytes,mime:a.mime};
}
