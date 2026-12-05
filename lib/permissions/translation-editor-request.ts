/** Editor command boundary; no credential, network, database connection or HTTP route.
 * Route kind and resource are server-selected, actor comes only from verified Auth.
 */
import {parseWorkerPreview,parseWorkerCommand,type PreviewCommand,type PreviewOutcome,type WorkerCommand} from './translation-worker-contract.ts';
import type {DurableOutcome} from './translation-durable-execution.ts';
type Route={kind:'story'|'poll';resourceId:string};
type Ports={enabled:()=>boolean;targetEnabled?:(target:PreviewCommand['target'])=>boolean;verifiedActor:()=>Promise<string|null>;preview:(actor:string,command:PreviewCommand)=>Promise<PreviewOutcome>;execute:(actor:string,command:WorkerCommand)=>Promise<DurableOutcome>};
const uuid=(v:unknown):v is string=>typeof v==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(v);
const reject=(status:403|404|422|503)=>({status,data:{error:'Translation unavailable'}});
export function createTranslationEditorBoundary(ports:Ports){
 return async(route:Route,action:'preview'|'execute',raw:unknown)=>{
  try{
   if(!ports.enabled())return reject(404);
   if(!route||!uuid(route.resourceId)||!['story','poll'].includes(route.kind)||!['preview','execute'].includes(action))return reject(422);
   const actor=await ports.verifiedActor();
   if(!uuid(actor))return reject(403);
   let command:PreviewCommand|WorkerCommand;
   try{command=action==='preview'?parseWorkerPreview(raw):parseWorkerCommand(raw);}catch{return reject(422);}
   if(command.resourceId!==route.resourceId||(route.kind==='poll')!==(command.target==='poll'))return reject(422);
   if(ports.targetEnabled&&!ports.targetEnabled(command.target))return reject(404);
   const data=action==='preview'?await ports.preview(actor,command as PreviewCommand):await ports.execute(actor,command as WorkerCommand);
   return {status:200,data};
  }catch{return reject(503);}
 };
}
