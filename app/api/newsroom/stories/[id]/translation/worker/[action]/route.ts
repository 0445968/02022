import {handleTranslationWorkerRequest} from '@/lib/services/translation-worker-http';
export const dynamic='force-dynamic';
export const runtime='nodejs';
export const maxDuration=60;
export async function POST(request:Request,props:{params:Promise<{id:string;action:string}>}){const {id,action}=await props.params;return handleTranslationWorkerRequest(request,'story',id,action);}
