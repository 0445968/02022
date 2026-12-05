import 'server-only';
import type {SupabaseClient} from '@supabase/supabase-js';
import {createClient} from '@/lib/db/supabase-server';
import {isDevAuthBypass} from '@/lib/db/supabase-data';
import {getWorkspaceAccess} from '@/lib/services/newsroom-workspace';
import {DraftHttpError} from '@/lib/permissions/assigned-draft-http';
import {parseDirectInbox,type DirectCommand} from '@/lib/permissions/direct-messages';
export function directMessagesEnabled(){return process.env.CT_STAFF_ACCESS_V2_ENABLED==='true'&&process.env.CT_NEWSROOM_DIRECT_MESSAGES_ENABLED==='true'&&!isDevAuthBypass();}
async function client(){if(!directMessagesEnabled())throw new DraftHttpError(404);const db=createClient() as unknown as SupabaseClient;const {data:{user},error}=await db.auth.getUser();if(error||!user||!(await getWorkspaceAccess()).allowed)throw new DraftHttpError(403);return db;}
function fail(code?:string):never{throw new DraftHttpError(code==='42501'?403:code==='23505'?409:code==='22023'||code==='23514'?422:503);}
export async function readDirectInbox(id:string|null=null,before:string|null=null,beforeId:string|null=null){const db=await client();const {data,error}=await db.rpc('staff_read_direct_inbox',{p_conversation:id,p_before:before,p_before_id:beforeId});if(error)fail(error.code);return parseDirectInbox(data);}
export async function changeDirectInbox(c:DirectCommand){const db=await client();const {data,error}=await db.rpc('staff_change_direct_inbox',{p_action:c.action,p_id:c.id,p_peer:c.peer,p_message:c.message,p_body:c.body,p_pinned:c.pinned,p_read_message:c.readMessage});if(error)fail(error.code);return parseDirectInbox(data);}
