import 'server-only';
import {NextResponse} from 'next/server';
import {DraftHttpError,readDraftRequest} from '@/lib/permissions/assigned-draft-http';
import {createTranslationWorker,createTranslationWorkerPreview} from '@/lib/permissions/translation-worker-contract';
import {bindVerifiedWorkerQuery} from '@/lib/permissions/translation-worker-query';
import {openTranslationWorkerDatabase} from '@/lib/services/translation-worker-database';
import {createVerifiedTranslationEditor,translationWorkerEnabled,translationProviderApproved,verifiedTranslationActor} from '@/lib/services/translation-editor-boundary';
const reply=(data:unknown,status=200)=>NextResponse.json(data,{status,headers:{'Cache-Control':'private, no-store','Referrer-Policy':'no-referrer'}});
export async function handleTranslationWorkerRequest(request:Request,kind:'story'|'poll',id:string,action:string){
 if(!translationWorkerEnabled(kind))return reply({error:'Not found'},404);
 if(action!=='preview'&&action!=='execute')return reply({error:'Not found'},404);
 if(action==='execute'&&!translationProviderApproved())return reply({error:'Not found'},404);
 let db:ReturnType<typeof openTranslationWorkerDatabase>|undefined;
 try{
  const body=await readDraftRequest(request);
  // Lazy connection: malformed, anonymous and cross-origin requests never connect.
  const query=(s:string,p:readonly unknown[])=>{db??=openTranslationWorkerDatabase();return db.query(s,p);};
  const limit=20000;
  const preview=async(actor:string,raw:unknown)=>createTranslationWorkerPreview(bindVerifiedWorkerQuery(query,actor,verifiedTranslationActor),limit)(actor,raw);
  const started=Date.now();
  const execute=async(actor:string,raw:unknown)=>{
   const run=createTranslationWorker(bindVerifiedWorkerQuery(query,actor,verifiedTranslationActor),{approved:translationProviderApproved(),resourceName:process.env.CT_TRANSLATION_AZURE_RESOURCE??'',region:process.env.CT_TRANSLATION_AZURE_REGION??'',key:process.env.CT_TRANSLATION_AZURE_KEY??'',timeoutMs:8000},async(url,init)=>{
    if(await verifiedTranslationActor()!==actor||!translationProviderApproved())throw Error('Translation session unavailable');
    if(Date.now()-started>35000)throw Error('Translation request deadline exceeded');
    return fetch(url,init);
   },limit);
   return run(actor,raw);
  };
  const handler=createVerifiedTranslationEditor(preview,execute,kind);
  const result=await handler({kind,resourceId:id},action,body);
  return reply(result.data,result.status);
 }catch(e){return reply({error:'Translation unavailable'},e instanceof DraftHttpError?e.status:503);}
 finally{if(db)await db.close();}
}
