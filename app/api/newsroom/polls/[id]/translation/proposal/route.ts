import {NextResponse} from 'next/server';
import {DraftHttpError,readDraftRequest} from '@/lib/permissions/assigned-draft-http';
import {parsePollProposalApplication} from '@/lib/permissions/poll-translation-contract';
import {pollProposalReviewEnabled,applyPollProposal} from '@/lib/services/poll-translations';
export const dynamic='force-dynamic';
const reply=(v:unknown,status=200)=>NextResponse.json(v,{status,headers:{'Cache-Control':'private, no-store','Referrer-Policy':'no-referrer'}});
export async function POST(request:Request,props:{params:Promise<{id:string}>}){if(!pollProposalReviewEnabled())return reply({error:'Not found'},404);try{const raw=await readDraftRequest(request);let c;try{c=parsePollProposalApplication(raw);}catch{return reply({error:'Invalid proposal'},422);}return reply(await applyPollProposal((await props.params).id,c));}catch(e){return reply({error:'Proposal unavailable'},e instanceof DraftHttpError?e.status:503);}}
