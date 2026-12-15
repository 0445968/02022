import {NextResponse} from 'next/server';
import {getCurrentUser} from '@/lib/auth/session';
import {mayViewMedia} from '@/lib/permissions/media-route-gates';
import {getDataClient} from '@/lib/db/supabase-data-access';
import type {SupabaseClient} from '@supabase/supabase-js';
const DRAFT_UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const dynamic='force-dynamic';
const headers={'Cache-Control':'private, no-store'};
export async function GET(_:Request,{params}:{params:Promise<{id:string}>}){
 const {id}=await params;
 if(process.env.CT_STAFF_ACCESS_V2_ENABLED!=='true'||!DRAFT_UUID.test(id))return NextResponse.json({error:'Usage unavailable'},{status:404,headers});
 const user=await getCurrentUser();if(!user||!(await mayViewMedia(user,id)))return NextResponse.json({error:'Forbidden'},{status:403,headers});
 const db=await getDataClient() as unknown as SupabaseClient;
 const {data,error}=await db.rpc('staff_media_usage_summary',{p_id:id});
 if(error||!data||data.id!==id||data.deletionAllowed!==false)return NextResponse.json({error:'Usage unavailable'},{status:error?.code==='42501'?403:503,headers});
 return NextResponse.json(data,{headers});
}
