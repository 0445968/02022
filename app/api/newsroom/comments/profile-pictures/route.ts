import {NextResponse} from 'next/server';
import {reviewAvatar} from '@/lib/services/reader-avatar';
import {readDraftRequest,DraftHttpError} from '@/lib/permissions/assigned-draft-http';
export async function POST(request:Request){try{return NextResponse.json(await reviewAvatar(await readDraftRequest(request)),{headers:{'Cache-Control':'private, no-store'}});}catch(e){return NextResponse.json({error:'Avatar decision unavailable.'},{status:e instanceof DraftHttpError?e.status:503,headers:{'Cache-Control':'private, no-store'}});}}
