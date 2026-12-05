import {NextResponse} from 'next/server';
import {readDraftRequest,DraftHttpError} from '@/lib/permissions/assigned-draft-http';
import {parseActionCommand} from '@/lib/permissions/action-notification-contract';
import {markActionRead} from '@/lib/services/action-notifications';
export const dynamic='force-dynamic';
const reply=(data:unknown,status=200)=>NextResponse.json(data,{status,headers:{'Cache-Control':'private, no-store'}});
export async function POST(request:Request){
 try{const raw=await readDraftRequest(request);let command;try{command=parseActionCommand(raw);}catch{return reply({error:'Invalid acknowledgement'},422);}
 return reply(await markActionRead(command));}catch(e){return reply({error:'Notification unavailable. Refresh before retrying.'},e instanceof DraftHttpError?e.status:503);}
}
