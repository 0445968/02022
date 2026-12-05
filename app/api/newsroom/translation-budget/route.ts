import {NextResponse} from 'next/server';
import {DraftHttpError,readDraftRequest} from '@/lib/permissions/assigned-draft-http';
import {parseBudgetCapCommand} from '@/lib/permissions/translation-budget-contract';
import {translationBudgetControlsEnabled,readBudgetCaps,saveBudgetCaps} from '@/lib/services/translation-budget';
export const dynamic='force-dynamic';
const reply=(data:unknown,status=200)=>NextResponse.json(data,{status,headers:{'Cache-Control':'private, no-store','Referrer-Policy':'no-referrer'}});
export async function GET(){if(!translationBudgetControlsEnabled())return reply({error:'Not found'},404);try{return reply(await readBudgetCaps());}catch(e){return reply({error:'Budget unavailable'},e instanceof DraftHttpError?e.status:503);}}
export async function POST(request:Request){if(!translationBudgetControlsEnabled())return reply({error:'Not found'},404);try{const raw=await readDraftRequest(request);let command;try{command=parseBudgetCapCommand(raw);}catch{return reply({error:'Invalid limits'},422);}return reply(await saveBudgetCaps(command));}catch(e){return reply({error:'Budget unavailable'},e instanceof DraftHttpError?e.status:503);}}
