import 'server-only';
import {createClient} from '@/lib/db/supabase-server';
import type {SupabaseClient} from '@supabase/supabase-js';
import {isDevAuthBypass} from '@/lib/db/supabase-data';
import {DraftHttpError} from '@/lib/permissions/assigned-draft-http';
import {parseOwnerEditorialControls,type OwnerEditorialCommand} from '@/lib/permissions/owner-editorial-controls';
export function ownerEditorialControlsEnabled(){return process.env.CT_STAFF_ACCESS_V2_ENABLED==='true'&&process.env.CT_POLL_REVIEW_TOOLS_ENABLED==='true'&&!isDevAuthBypass();}
async function client(){if(!ownerEditorialControlsEnabled())throw new DraftHttpError(404);const db=createClient() as unknown as SupabaseClient;const {data:{user},error}=await db.auth.getUser();if(error||!user||user.is_anonymous||!user.email_confirmed_at)throw new DraftHttpError(403);return db;}
function fail(code?:string):never{throw new DraftHttpError(code==='42501'?403:code==='40001'||code==='40P01'||code==='23505'?409:code==='22023'?422:503);}
export async function readOwnerEditorialControls(){const db=await client(),{data,error}=await db.rpc('staff_read_owner_editorial_controls');if(error)fail(error.code);try{return parseOwnerEditorialControls(data);}catch{throw new DraftHttpError(503);}}
export async function saveOwnerEditorialControls(c:OwnerEditorialCommand){const db=await client(),{data,error}=await db.rpc('staff_save_owner_editorial_controls',{p_expected:c.expectedRevision,p_editorial:c.editorialEnabled,p_poll:c.pollBypassEnabled,p_reason:c.reason});if(error)fail(error.code);try{const next=parseOwnerEditorialControls(data);if(next.revision!==c.expectedRevision+1||next.editorialEnabled!==c.editorialEnabled||next.pollBypassEnabled!==c.pollBypassEnabled)throw Error();return next;}catch{throw new DraftHttpError(503);}}
