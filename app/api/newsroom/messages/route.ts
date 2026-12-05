import {NextResponse} from 'next/server';
import {readDraftRequest,DraftHttpError} from '@/lib/permissions/assigned-draft-http';
import {parseDirectCommand} from '@/lib/permissions/direct-messages';
import {DRAFT_UUID} from '@/lib/permissions/assigned-draft-contract';
import {readDirectInbox,changeDirectInbox} from '@/lib/services/direct-messages';
export const dynamic='force-dynamic';
const reply=(data:unknown,status=200)=>NextResponse.json(data,{status,headers:{'Cache-Control':'private, no-store'}});
function fail(e:unknown){return reply({error:'Conversation unavailable. Refresh before retrying.'},e instanceof DraftHttpError?e.status:503);}
export async function GET(request:Request){try{const u=new URL(request.url),id=u.searchParams.get('id'),before=u.searchParams.get('before'),beforeId=u.searchParams.get('beforeId');if((id&&!DRAFT_UUID.test(id))||(before!==null)!==(beforeId!==null)||(before!==null&&(!Number.isFinite(Date.parse(before))||!beforeId||!DRAFT_UUID.test(beforeId))))return reply({error:'Invalid cursor'},422);return reply(await readDirectInbox(id,before,beforeId));}catch(e){return fail(e);}}
export async function POST(request:Request){try{const raw=await readDraftRequest(request);let c;try{c=parseDirectCommand(raw);}catch{return reply({error:'Invalid message action'},422);}return reply(await changeDirectInbox(c));}catch(e){return fail(e);}}
