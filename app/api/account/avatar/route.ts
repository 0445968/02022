import {NextResponse} from 'next/server';
import {avatarStatus,submitAvatar} from '@/lib/services/reader-avatar';
import {readDraftRequest,DraftHttpError} from '@/lib/permissions/assigned-draft-http';
const reply=(v:unknown,status=200)=>NextResponse.json(v,{status,headers:{'Cache-Control':'private, no-store','Referrer-Policy':'no-referrer'}});
const fail=(e:unknown)=>reply({error:'Avatar unavailable.'},e instanceof DraftHttpError?e.status:503);
export async function GET(){try{return reply(await avatarStatus());}catch(e){return fail(e);}}
export async function POST(request:Request){try{const v=await readDraftRequest(request) as {payload?:unknown}|null;return reply(await submitAvatar(v?.payload));}catch(e){return fail(e);}}
