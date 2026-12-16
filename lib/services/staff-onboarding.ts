import 'server-only';
import {cache} from 'react';
import {randomUUID} from 'node:crypto';
import {createClient as createServiceClient} from '@supabase/supabase-js';
import {createClient} from '@/lib/db/supabase-server';
import {isDevAuthBypass} from '@/lib/db/supabase-data';
import {resolveStaffPermissionOnServer} from '@/lib/permissions/server';
import {INVITE_UUID} from '@/lib/permissions/staff-invite-http';
import type {StaffOnboardingInput} from '@/lib/permissions/staff-onboarding-input';
import {ownBylineStatus,type OwnByline} from '@/lib/permissions/staff-profile-contract';
import type {StaffOnboardingState} from '@/lib/permissions/staff-onboarding-types';

export function staffOnboardingEnabled(){
  return process.env.CT_STAFF_ACCESS_V2_ENABLED==='true'&&
    process.env.CT_STAFF_ONBOARDING_ENABLED==='true'&&!isDevAuthBypass();
}
export class StaffOnboardingError extends Error{
  constructor(public readonly status:number){super('Staff onboarding unavailable');}
}
async function verifiedActor(){
  if(!staffOnboardingEnabled())throw new StaffOnboardingError(404);
  const {data:{user},error}=await createClient().auth.getUser();
  if(error||!user||!INVITE_UUID.test(user.id)||!user.email||!user.email_confirmed_at||
    !Number.isFinite(Date.parse(user.email_confirmed_at))||
    Date.parse(user.email_confirmed_at)>Date.now()||user.is_anonymous!==false)
    throw new StaffOnboardingError(403);
  if(!(await resolveStaffPermissionOnServer('newsroom.access')).allowed)
    throw new StaffOnboardingError(403);
  const {data:{user:fresh},error:freshError}=await createClient().auth.getUser();
  if(freshError||fresh?.id!==user.id||fresh.is_anonymous!==false||
    !fresh.email||!fresh.email_confirmed_at)throw new StaffOnboardingError(403);
  const url=process.env.NEXT_PUBLIC_SUPABASE_URL,key=process.env.SUPABASE_SERVICE_ROLE_KEY;
  if(!url||!key)throw new StaffOnboardingError(503);
  return {actor:fresh.id,db:createServiceClient(url,key,{auth:{persistSession:false,autoRefreshToken:false}})};
}
function rpcError(code:string|undefined):never{
  throw new StaffOnboardingError(code==='42501'?403:code==='40001'?409:code==='22023'?422:503);
}
function state(raw:unknown):StaffOnboardingState{
  if(!raw||typeof raw!=='object'||Array.isArray(raw))throw new StaffOnboardingError(503);
  const r=raw as StaffOnboardingState;
  if(!['employee','contractor','freelancer'].includes(r.memberType)||!Array.isArray(r.roles)||
    r.roles.some(x=>typeof x.key!=='string'||typeof x.nameEn!=='string'||typeof x.nameEs!=='string')||
    (r.profile!==null&&(!r.profile||typeof r.profile.displayName!=='string'||
      !['en','es'].includes(r.profile.locale)||!Number.isInteger(r.profile.revision)||
      r.profile.acknowledgedVersion!==1||typeof r.profile.bylineRequested!=='boolean')))
    throw new StaffOnboardingError(503);
  return r;
}
export async function readStaffOnboarding():Promise<StaffOnboardingState>{
  const {actor,db}=await verifiedActor();
  // Isolated review can read its own existing profile without a privileged key.
  // The RPC derives the actor from auth.uid(); no actor argument is accepted.
  const review=process.env.VERCEL_ENV==='preview'&&process.env.VERCEL_GIT_COMMIT_REF==='review/multimedia-2026-12-15'&&process.env.NEXT_PUBLIC_SUPABASE_URL==='https://mfyxyyclygeeklvbhawi.supabase.co'&&process.env.SUPABASE_SERVICE_ROLE_KEY==='preview-disabled';
  const {data,error}=review?await (createClient() as unknown as import('@supabase/supabase-js').SupabaseClient).rpc('read_own_staff_onboarding_review'):await db.rpc('staff_read_onboarding',{p_actor:actor});
  if(error)rpcError(error.code);
  return state(data);
}
/** Render-only deduplication, including typed denial/error; write path stays fresh. */
export const readRenderStaffOnboarding=cache(readStaffOnboarding);
export async function saveStaffOnboarding(input:StaffOnboardingInput):Promise<StaffOnboardingState>{
  const {actor,db}=await verifiedActor();
  const {data,error}=await db.rpc('staff_save_onboarding',{
    p_actor:actor,p_expected_revision:input.expectedRevision,p_display_name:input.displayName,
    p_locale:input.locale,p_byline_requested:input.bylineRequested,
    p_acknowledged_version:input.acknowledgedVersion,p_request_id:randomUUID()});
  if(error)rpcError(error.code);
  return state(data);
}

/** Own profile only: no caller-supplied actor, membership or byline ID.
 * Reuse the service-only verified membership resolver and approved association.
 * Do not expose other candidate profiles, actor IDs, private review reasons or author editing.
 */
export async function readOwnByline():Promise<OwnByline>{
 const {actor,db}=await verifiedActor();
 const {data:member,error:memberError}=await db.rpc('staff_onboarding_actor_membership',{p_actor:actor});
 if(memberError||typeof member!=='string'||!INVITE_UUID.test(member))throw new StaffOnboardingError(403);
 const {data:raw,error:stateError}=await db.rpc('staff_read_onboarding',{p_actor:actor});
 if(stateError)rpcError(stateError.code);
 const profile=state(raw).profile;
 if(!profile)throw new StaffOnboardingError(403);
 const {data:review,error}=await db.from('staff_byline_reviews').select('status,reviewed_profile_revision,editorial_profile_id').eq('membership_id',member).maybeSingle();
 if(error)rpcError(error.code);
 let eligible=false,name:unknown=null;
 if(review?.status==='approved'){
  if(typeof review.editorial_profile_id!=='string'||!INVITE_UUID.test(review.editorial_profile_id))throw new StaffOnboardingError(503);
  const {data:allowed,error:allowedError}=await db.rpc('staff_byline_candidate_allowed',{p_member:member,p_byline:review.editorial_profile_id});
  if(allowedError)rpcError(allowedError.code);
  eligible=allowed===true;
  if(eligible){
   const {data:byline,error:bylineError}=await db.from('editorial_profiles').select('byline_name,account_id').eq('id',review.editorial_profile_id).maybeSingle();
   if(bylineError)rpcError(bylineError.code);
   eligible=!!byline&&(byline.account_id===null||byline.account_id===actor);
   name=eligible?byline?.byline_name:null;
  }
 }
 const {data:current,error:currentError}=await db.rpc('staff_onboarding_actor_membership',{p_actor:actor});
 if(currentError||current!==member)throw new StaffOnboardingError(403);
 const {data:check,error:checkError}=await db.from('staff_byline_reviews').select('status,reviewed_profile_revision,editorial_profile_id').eq('membership_id',member).maybeSingle();
 if(checkError||JSON.stringify(check)!==JSON.stringify(review))throw new StaffOnboardingError(409);
 return ownBylineStatus(profile.bylineRequested,profile.revision,review,eligible,name);
}
