import 'server-only';
import {createClient,type SupabaseClient} from '@supabase/supabase-js';
import {createDataClient} from '@/lib/db/supabase-data';
import {canonicalMediaStoragePath,publicMediaId} from '@/lib/permissions/public-media-delivery';
export const dynamic='force-dynamic';
export const runtime='nodejs';
const headers={'Cache-Control':'private, no-store, max-age=0','Pragma':'no-cache','X-Content-Type-Options':'nosniff'};
const allowedTypes=new Set(['image/jpeg','image/png','image/webp','image/gif','image/avif']);
const maxBytes=10*1024*1024;
const missing=()=>new Response(null,{status:404,headers});
async function serve(request:Request,props:{params:Promise<{id:string}>}){
 // This route does nothing until the separately approved PRIVATE bucket cutover.
 if(process.env.CT_PRIVATE_PUBLIC_MEDIA_DELIVERY_ENABLED!=='true'||
    process.env.CT_PRIVATE_MEDIA_BUCKET!=='media-origin'||
    process.env.DEV_AUTH_BYPASS==='true')return missing();
 const {id}=await props.params;
 if(!publicMediaId(id))return missing();
 if(request.headers.has('range'))return new Response(null,{status:416,headers});
 const base=process.env.NEXT_PUBLIC_SUPABASE_URL;
 const anonKey=process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
 const privateKey=process.env.SUPABASE_SERVICE_ROLE_KEY;
 if(!base||!anonKey||!privateKey)return new Response(null,{status:503,headers});
 // Approval must be checked through the anon client and live public projection,
 // never through a service-role read of the editorial media_assets table.
 const db=createDataClient() as unknown as SupabaseClient;
 const {data,error}=await db.from('media_public_assets').select('id,url').eq('id',id).maybeSingle();
 if(error)return new Response(null,{status:503,headers});
 if(!data)return missing();
 const path=canonicalMediaStoragePath(data.url,base);
 if(!path)return missing();
 // Service-role storage access is limited to the server. Do not redirect to a
 // signed/public Storage URL: every request must recheck public eligibility.
 const storage=createClient(base,privateKey,{auth:{persistSession:false,autoRefreshToken:false}});
 const download=await storage.storage.from('media-origin').download(path);
 if(download.error||!download.data)return missing();
 const blob=download.data;
 const mime=blob.type.split(';',1)[0].toLowerCase();
 if(!allowedTypes.has(mime)||!blob.size||blob.size>maxBytes)return missing();
 return new Response(request.method==='HEAD'?null:blob,{
  status:200,headers:{...headers,'Content-Type':mime,'Content-Length':String(blob.size)}
 });
}
export const GET=serve;
export const HEAD=serve;
