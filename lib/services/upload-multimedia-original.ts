import type {SupabaseClient} from '@supabase/supabase-js';
import {ORIGINALS_BUCKET,originalFileMime,originalLimit,parseOriginal,type Original} from '@/lib/permissions/multimedia-originals';
/** Direct upload: the browser sends bytes to private Storage, never through Vercel. */
export async function uploadMultimediaOriginal(db:SupabaseClient,userId:string,file:File,kind:'video'|'recording'|'caption'|'cover'|'any'='any'):Promise<Original>{
 const mime=originalFileMime(file.name,file.type),name=kind==='cover'?'ct-video-cover-'+crypto.randomUUID()+'.'+(mime==='image/jpeg'?'jpg':mime?.split('/')[1]??'img'):file.name.trim();
 if(!mime||!name||name.length>255||file.size<1||file.size>originalLimit(mime)||(kind==='video'&&!mime.startsWith('video/'))||(kind==='recording'&&!/^(audio|video)\//.test(mime))||(kind==='caption'&&mime!=='text/vtt')||(kind==='cover'&&!mime.startsWith('image/')))throw Error('Unsupported file type or size. MP4/WebM and supported audio: up to 50 MiB; Images/PDF: 10 MiB; VTT: 1 MiB.');
 const {data:{user},error:authError}=await db.auth.getUser();
 if(authError||user?.id!==userId)throw Error('Session changed. Sign in again.');
 const {data,error}=await db.rpc('staff_multimedia_intake',{p_action:'reserve',p_name:name,p_mime:mime,p_bytes:file.size});
 if(error)throw Error(error.code==='P0001'?'Private media account limit reached.':error.message);
 const row=parseOriginal(data);
 if(row.owner_id!==userId||row.name!==name||row.mime!==mime||row.bytes!==file.size||row.state!=='reserved')throw Error('Invalid upload reservation.');
 const uploaded=await db.storage.from(ORIGINALS_BUCKET).upload(row.path,file,{contentType:mime,cacheControl:'0',upsert:false});
 if(uploaded.error)throw Error('Upload interrupted. Open Library to retry the existing reservation.');
 const result=await db.rpc('staff_multimedia_intake',{p_action:'finish',p_id:row.id});
 if(result.error)throw Error('File uploaded but not yet verified. Open Library to verify the reservation.');
 const saved=parseOriginal(result.data);
 if(saved.id!==row.id||saved.owner_id!==userId||saved.path!==row.path||saved.state!=='stored')throw Error('Upload not verified.');
 return saved;
}
