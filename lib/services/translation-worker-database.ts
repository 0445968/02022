import 'server-only';
import postgres from 'postgres';
import {parseWorkerConnection} from '@/lib/permissions/translation-worker-connection';
import {createWorkerQuery} from '@/lib/permissions/translation-worker-query';
export function openTranslationWorkerDatabase(){
 const config=parseWorkerConnection(process.env.CT_TRANSLATION_DB_URL,process.env.NEXT_PUBLIC_SUPABASE_URL,process.env.CT_TRANSLATION_DB_CA);
 const db=postgres({...config,max:1,prepare:false,fetch_types:false,connect_timeout:5,idle_timeout:5,onnotice:()=>{},debug:false});
 return {query:createWorkerQuery(db),close:async()=>{try{await db.end({timeout:2});}catch{/* never log credentials or copy */}}};
}
