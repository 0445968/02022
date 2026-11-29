import {NextResponse} from 'next/server';
import {readDraftRequest,DraftHttpError} from '@/lib/permissions/assigned-draft-http';
import {normalizeNewsroomSearch} from '@/lib/permissions/newsroom-search-contract';
import {searchNewsroom} from '@/lib/services/newsroom-search';
export const dynamic='force-dynamic';
const reply=(data:unknown,status=200)=>NextResponse.json(data,{status,headers:{'Cache-Control':'private, no-store'}});
export async function POST(request:Request){
 try{const raw=await readDraftRequest(request);if(!raw||typeof raw!=='object'||Array.isArray(raw)||Object.keys(raw).length!==1||!('query' in raw))return reply({error:'Invalid query'},422);const q=normalizeNewsroomSearch(raw.query);if(!q)return reply({error:'Invalid query'},422);return reply(await searchNewsroom(q));}
 catch(e){return reply({error:'Search unavailable'},e instanceof DraftHttpError?e.status:503);}
}
