import 'server-only';
import postgres from 'postgres';
import {parseWorkerConnection,checkedWorkerParameters,WORKER_IDENTITY_SQL} from '@/lib/permissions/translation-worker-connection';
export function openTranslationWorkerDatabase(){
 const config=parseWorkerConnection(process.env.CT_TRANSLATION_DB_URL,process.env.NEXT_PUBLIC_SUPABASE_URL,process.env.CT_TRANSLATION_DB_CA);
 const db=postgres({...config,max:1,prepare:false,fetch_types:false,connect_timeout:5,idle_timeout:5,onnotice:()=>{},debug:false});
 return {
  query:async(statement:string,parameters:readonly unknown[])=>{
   const args=checkedWorkerParameters(statement,parameters);
   return db.begin(async tx=>{
    await tx`set local statement_timeout='5s'`;
    await tx`set local lock_timeout='3s'`;
    const identity=await tx.unsafe(WORKER_IDENTITY_SQL);
    if(identity.length!==1||identity[0].allowed!==true)throw Error('Translation connection unavailable');
    const rows=await tx.unsafe(statement,args);
    if(rows.length!==1||!Object.hasOwn(rows[0],'result'))throw Error('Translation query unavailable');
    return rows[0].result as unknown;
   });
  },
  close:async()=>{try{await db.end({timeout:2});}catch{/* never log credentials or copy */}}
 };
}
