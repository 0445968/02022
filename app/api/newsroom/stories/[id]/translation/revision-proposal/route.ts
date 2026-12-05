import {NextResponse} from 'next/server';
import {DraftHttpError,readDraftRequest} from '@/lib/permissions/assigned-draft-http';
import {parseProposalApply} from '@/lib/permissions/translation-proposal-review-contract';
import {revisionProposalReviewEnabled,applyRevisionProposalFields} from '@/lib/services/translation-proposal-review';
export const dynamic='force-dynamic';
const reply=(data:unknown,status=200)=>NextResponse.json(data,{status,headers:{'Cache-Control':'private, no-store','Referrer-Policy':'no-referrer'}});
export async function POST(request:Request,props:{params:Promise<{id:string}>}){if(!revisionProposalReviewEnabled())return reply({error:'Not found'},404);try{const raw=await readDraftRequest(request);let command;try{command=parseProposalApply(raw);}catch{return reply({error:'Invalid proposal application'},422);}return reply(await applyRevisionProposalFields((await props.params).id,command));}catch(e){return reply({error:'Proposal unavailable'},e instanceof DraftHttpError?e.status:503);}}
