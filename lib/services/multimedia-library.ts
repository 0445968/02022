import type {SupabaseClient} from '@supabase/supabase-js';
import {parseOriginalPage,originalId,type OriginalGroup,type Original} from '@/lib/permissions/multimedia-originals';
export async function mediaClient(userId:string){
 const {createClient}=await import('@/lib/db/supabase-client');
 const db=createClient() as unknown as SupabaseClient;
 const {data:{user},error}=await db.auth.getUser();
 if(error||user?.id!==userId)throw Error('Session changed. Sign in again.');
 return db;
}
export async function readOriginalPage(db:SupabaseClient,group:OriginalGroup='all',query='',offset=0,id:string|null=null){
 if(id!==null&&!originalId(id))throw Error('Invalid media ID');
 const {data,error}=await db.rpc('staff_multimedia_page',{p_group:group,p_query:query.trim().slice(0,120),p_offset:offset,p_id:id});
 if(error)throw Error('Library inventory unavailable. Verify the media migration.');
 return parseOriginalPage(data);
}
export async function getOriginal(db:SupabaseClient,id:string):Promise<Original>{
 const page=await readOriginalPage(db,'all','',0,id);
 const row=page.items.find(v=>v.id===id&&v.state==='stored');
 if(!row)throw Error('Selected Library file is unavailable.');
 return row;
}
