import 'server-only';
import type {SupabaseClient} from '@supabase/supabase-js';
import {createClient} from '@/lib/db/supabase-server';
import {isDevAuthBypass} from '@/lib/db/supabase-data';
import {getWorkspaceAccess} from '@/lib/services/newsroom-workspace';
import {DraftHttpError} from '@/lib/permissions/assigned-draft-http';
import {parseActionReceipt,parseActionReceipts,receiptKey,type ActionKey,type ActionCommand,type ActionSource} from '@/lib/permissions/action-notification-contract';
export function actionReceiptsEnabled(){return process.env.CT_STAFF_ACCESS_V2_ENABLED==='true'&&process.env.CT_NEWSROOM_NOTIFICATION_RECEIPTS_ENABLED==='true'&&!isDevAuthBypass();}
async function client(){
 if(!actionReceiptsEnabled())throw new DraftHttpError(404);
 const db=createClient() as unknown as SupabaseClient;
 const {data:{user},error}=await db.auth.getUser();
 if(error||!user||user.is_anonymous||!user.email_confirmed_at||!(await getWorkspaceAccess()).allowed)throw new DraftHttpError(403);
 return db;
}
function fail(code:string|undefined):never{throw new DraftHttpError(code==='42501'?403:code==='22023'?422:code==='40001'||code==='40P01'?409:503);}
export async function readActionReceipts(items:ActionKey[]){
 if(items.length>50)throw new DraftHttpError(422);
 const db=await client();
 const {data,error}=await db.rpc('staff_read_action_notification_receipts',{p_items:items});if(error)fail(error.code);
 try{return parseActionReceipts(data,items);}catch{throw new DraftHttpError(503);}
}
export async function markActionRead(c:ActionCommand){
 const db=await client();
 const {data,error}=await db.rpc('staff_mark_action_notification_read',{p_source:c.source,p_id:c.id,p_revision:c.revision});if(error)fail(error.code);
 try{const r=parseActionReceipt(data);if(receiptKey(r)!==receiptKey(c)||r.revision!==c.revision||r.readAt===null)throw Error();return r;}catch{throw new DraftHttpError(503);}
}

export type NotificationCounts={polls:number;comments:number;work:number;feedback:number;total:number};
export async function readNotificationCounts(sources:('polls'|'comments'|'work'|'feedback')[]):Promise<NotificationCounts>{
 const db=await client();
 const {data,error}=await db.rpc('staff_count_action_notifications',{p_sources:sources});if(error)fail(error.code);
 if(!data||Object.keys(data).length!==5||!['polls','comments','work','feedback','total'].every(k=>Number.isSafeInteger(data[k])&&data[k]>=0)||data.total!==data.polls+data.comments+data.work+data.feedback)throw new DraftHttpError(503);
 return data as NotificationCounts;
}

export async function readNotificationHistory(sources:ActionSource[],page:number){
 if(!Number.isSafeInteger(page)||page<0||page>200)throw new DraftHttpError(422);
 const db=await client();const {data,error}=await db.rpc('staff_read_action_notification_history',{p_sources:sources,p_page:page});if(error)fail(error.code);
 try{
  if(!Array.isArray(data)||data.length>51)throw Error();
  const seen=new Set<string>();
  const rows=data.map(v=>{const r=parseActionReceipt(v),k=receiptKey(r)+':'+r.revision;if(r.readAt===null||!sources.includes(r.source)||seen.has(k))throw Error();seen.add(k);return r;});
  return {items:rows.slice(0,50),hasMore:rows.length===51&&page<200};
 }catch{throw new DraftHttpError(503);}
}
