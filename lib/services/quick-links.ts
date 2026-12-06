import 'server-only';
import {cache} from 'react';
import type {SupabaseClient} from '@supabase/supabase-js';
import {createClient} from '@/lib/db/supabase-server';
import {isDevAuthBypass} from '@/lib/db/supabase-data';
import {getWorkspaceAccess} from '@/lib/services/newsroom-workspace';
import {DraftHttpError} from '@/lib/permissions/assigned-draft-http';
import {parseQuickLinks,type QuickLinkMutation} from '@/lib/permissions/quick-links';
export function quickLinksEnabled(){return process.env.CT_STAFF_ACCESS_V2_ENABLED==='true'&&process.env.CT_NEWSROOM_QUICK_LINKS_ENABLED==='true'&&!isDevAuthBypass();}
async function client(){if(!quickLinksEnabled())throw new DraftHttpError(404);const db=createClient() as unknown as SupabaseClient;const {data:{user},error}=await db.auth.getUser();if(error||!user||!(await getWorkspaceAccess()).allowed)throw new DraftHttpError(403);return db;}
function fail(code?:string):never{throw new DraftHttpError(code==='42501'?403:code==='40001'||code==='23505'?409:code==='22023'||code==='23514'||code==='23502'?422:503);}
export const readQuickLinks=cache(async()=>{const db=await client();const {data,error}=await db.rpc('staff_read_quick_links');if(error)fail(error.code);return parseQuickLinks(data);});
export async function changeQuickLink(c:QuickLinkMutation){const db=await client();const {data,error}=c.action==='reorder'?await db.rpc('staff_reorder_quick_links',{p_scope:c.scope,p_items:c.items}):await db.rpc('staff_change_quick_link',{p_action:c.action,p_scope:c.scope,p_id:c.id,p_revision:c.revision,p_name:c.name,p_url:c.url,p_logo:c.logo});if(error)fail(error.code);return parseQuickLinks(data);}
