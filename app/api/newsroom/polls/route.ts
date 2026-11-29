import {NextResponse} from 'next/server';
import {readDraftRequest,DraftHttpError} from '@/lib/permissions/assigned-draft-http';
import {parsePollCommand} from '@/lib/permissions/polls-contract';
import {parsePollBypass} from '@/lib/permissions/poll-review-tools';
import {staffPollsEnabled,changePoll,publishPollWithoutReview} from '@/lib/services/polls';
export const dynamic='force-dynamic';
const reply=(data:unknown,status=200)=>NextResponse.json(data,{status,headers:{'Cache-Control':'private, no-store, max-age=0','Referrer-Policy':'no-referrer'}});
export async function POST(request:Request){
 if(!staffPollsEnabled())return reply({error:'Not found'},404);
 try{const raw=await readDraftRequest(request);
 if(raw&&typeof raw==='object'&&'action' in raw&&raw.action==='publish_without_review'){let bypass;try{bypass=parsePollBypass(raw);}catch{return reply({error:'Invalid bypass'},422);}return reply(await publishPollWithoutReview(bypass));}
 let c;try{c=parsePollCommand(raw);}catch{return reply({error:'Invalid poll'},422);}return reply(await changePoll(c));}
 catch(e){return reply({error:'Poll action unavailable'},e instanceof DraftHttpError?e.status:503);}
}
