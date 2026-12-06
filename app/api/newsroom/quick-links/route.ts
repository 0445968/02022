import {NextResponse} from 'next/server';
import {readDraftRequest,DraftHttpError} from '@/lib/permissions/assigned-draft-http';
import {parseQuickLinkMutation} from '@/lib/permissions/quick-links';
import {changeQuickLink} from '@/lib/services/quick-links';
export const dynamic='force-dynamic';
const reply=(data:unknown,status=200)=>NextResponse.json(data,{status,headers:{'Cache-Control':'private, no-store'}});
export async function POST(request:Request){try{const raw=await readDraftRequest(request);let c;try{c=parseQuickLinkMutation(raw);}catch{return reply({error:'Invalid link'},422);}return reply(await changeQuickLink(c));}catch(e){return reply({error:'Link unavailable. Refresh before retrying.'},e instanceof DraftHttpError?e.status:503);}}
