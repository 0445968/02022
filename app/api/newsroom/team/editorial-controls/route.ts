import {NextResponse} from 'next/server';
import {readDraftRequest,DraftHttpError} from '@/lib/permissions/assigned-draft-http';
import {parseOwnerEditorialCommand} from '@/lib/permissions/owner-editorial-controls';
import {ownerEditorialControlsEnabled,saveOwnerEditorialControls} from '@/lib/services/owner-editorial-controls';
export const dynamic='force-dynamic';
const reply=(data:unknown,status=200)=>NextResponse.json(data,{status,headers:{'Cache-Control':'private, no-store, max-age=0','Referrer-Policy':'no-referrer'}});
export async function POST(request:Request){if(!ownerEditorialControlsEnabled())return reply({error:'Not found'},404);try{const raw=await readDraftRequest(request);let c;try{c=parseOwnerEditorialCommand(raw);}catch{return reply({error:'Invalid settings'},422);}return reply(await saveOwnerEditorialControls(c));}catch(e){return reply({error:'Settings unavailable'},e instanceof DraftHttpError?e.status:503);}}
