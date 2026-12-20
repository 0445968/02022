import type {SupabaseClient} from '@supabase/supabase-js';
import {createDataClient} from '@/lib/db/supabase-data';
import {parseHomeArrangement,countArrangementChanges} from '@/lib/permissions/homepage-arrangement';
import {parseHomeVisibility,countVisibilityChanges} from '@/lib/permissions/homepage-visibility';
import {revalidatePath} from 'next/cache';
import {NextResponse} from 'next/server';
import {readVersionedHomepage,changeVersionedHomepage} from '@/lib/services/homepage-history';
import {parseLayoutCommand} from '@/lib/permissions/homepage-history-contract';
import {readDraftRequest,DraftHttpError} from '@/lib/permissions/assigned-draft-http';
const reply=(body:unknown,status=200)=>NextResponse.json(body,{status,headers:{'Cache-Control':'private, no-store'}});
const fail=(e:unknown)=>reply({error:e instanceof DraftHttpError&&e.status===409?'Layout changed or legacy placements need review. Reload before retrying.':'Layout unavailable.'},e instanceof DraftHttpError?e.status:503);
export async function GET(){try{return reply(await readVersionedHomepage());}catch(e){return fail(e);}}
export async function POST(request:Request){
 try{
  const raw=await readDraftRequest(request);
  let command;
  try{command=parseLayoutCommand(raw);}catch{return reply({error:'Invalid layout command'},422);}
  const result=await changeVersionedHomepage(command);
  const response=reply(result);
  if(command.action!=='publish')return response;
  revalidatePath('/en');revalidatePath('/es');
  // Keep the committed revision even if the reader query fails.
  if(command.arrangement&&command.visibility){
   let verified=false;
   try{
    const db=createDataClient() as unknown as SupabaseClient;
    const signal=AbortSignal.timeout(3500);
    const [layout,visibility]=await Promise.all([
     db.rpc('read_public_homepage_arrangement').abortSignal(signal),
     db.rpc('read_public_homepage_visibility').abortSignal(signal),
    ]);
    verified=!layout.error&&!visibility.error&&
     countArrangementChanges(command.arrangement,parseHomeArrangement(layout.data))===0&&
     countVisibilityChanges(command.visibility,parseHomeVisibility(visibility.data))===0;
   }catch{verified=false;}
   response.headers.set('X-Homepage-Layout',verified?'verified':'unconfirmed');
  }
  return response;
 }catch(e){return fail(e);}
}
