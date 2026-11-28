import 'server-only';
import type {SupabaseClient} from '@supabase/supabase-js';
import {createClient} from '@/lib/db/supabase-server';
import {storyTranslationsEnabled} from '@/lib/services/story-translations';
import {DRAFT_UUID} from '@/lib/permissions/assigned-draft-contract';
import {DraftHttpError} from '@/lib/permissions/assigned-draft-http';
import {parseProposalComparison,type ProposalApply} from '@/lib/permissions/translation-proposal-review-contract';
export function proposalReviewEnabled(){return storyTranslationsEnabled()&&process.env.CT_TRANSLATION_PROPOSAL_REVIEW_ENABLED==='true';}
async function client(id:string){if(!proposalReviewEnabled())throw new DraftHttpError(404);if(!DRAFT_UUID.test(id))throw new DraftHttpError(422);const db=createClient() as unknown as SupabaseClient;const {data:{user},error}=await db.auth.getUser();if(error||!user||user.is_anonymous||!user.email_confirmed_at)throw new DraftHttpError(403);return db;}
function fail(code:string|undefined):never{throw new DraftHttpError(code==='42501'?403:code==='40001'||code==='23505'||code==='40P01'?409:code==='22023'?422:503);}
export async function readProposalComparison(id:string){const db=await client(id);const {data,error}=await db.rpc('staff_read_story_proposal_comparison',{p_source:id});if(error)fail(error.code);return parseProposalComparison(data,id);}
export async function applyProposalFields(id:string,c:ProposalApply){const db=await client(id);const {data,error}=await db.rpc('staff_apply_story_proposal_fields',{p_source:id,p_request:c.requestId,p_fields:c.fields,p_reason:c.reason});if(error)fail(error.code);if(data?.applied!==true||typeof data.targetId!=='string'||!DRAFT_UUID.test(data.targetId))throw new DraftHttpError(503);return {applied:true,targetId:data.targetId};}

export function revisionProposalReviewEnabled(){return proposalReviewEnabled()&&process.env.CT_TRANSLATION_REVISION_PROPOSAL_REVIEW_ENABLED==='true';}
export async function readRevisionProposalComparison(id:string){if(!revisionProposalReviewEnabled())throw new DraftHttpError(404);const db=await client(id);const {data,error}=await db.rpc('staff_read_revision_proposal_comparison',{p_source:id});if(error)fail(error.code);return parseProposalComparison(data,id);}
export async function applyRevisionProposalFields(id:string,c:ProposalApply){if(!revisionProposalReviewEnabled())throw new DraftHttpError(404);const db=await client(id);const {data,error}=await db.rpc('staff_apply_revision_proposal_fields',{p_source:id,p_request:c.requestId,p_fields:c.fields,p_reason:c.reason});if(error)fail(error.code);if(data?.applied!==true||typeof data.targetId!=='string'||!DRAFT_UUID.test(data.targetId))throw new DraftHttpError(503);return {applied:true,targetId:data.targetId};}
