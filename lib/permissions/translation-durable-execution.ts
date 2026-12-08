/** Trusted orchestration and durable proposal boundary. Still injected ports:
 * no API/service role grants, environment activation or default provider calls.
 */
import {prepareTranslationProposal,type TranslationJob,type TranslationPorts,type TranslationProposal,type TranslationOutcome} from './translation-orchestration.ts';
import {executeIncrementalProposal,type IncrementalJob,type IncrementalPorts} from './translation-incremental-execution.ts';
type Confirmation={confirmed:true;expectedCharacters:number};
type Store=(job:TranslationJob,proposal:TranslationProposal)=>Promise<'stored'|'duplicate'|'stale'>;
export type DurableOutcome={status:'stored'|'already_stored'|'storage_stale'|'storage_uncertain'|'estimate_changed'|'invalid'|'unavailable'|'duplicate'|'budget_denied'|'stale'|'provider_failed'|'reservation_uncertain'|'manual_review'|'no_send_required';reservedCharacters:number|null};
async function persist(job:TranslationJob,proposal:TranslationProposal,reservedCharacters:number,store:Store):Promise<DurableOutcome>{
 try{const state=await store(job,proposal);return {status:state==='stored'?'stored':state==='duplicate'?'already_stored':state==='stale'?'storage_stale':'storage_uncertain',reservedCharacters};}catch{return {status:'storage_uncertain',reservedCharacters};}
}
export async function executeDurableFullProposal(job:TranslationJob&Confirmation,ports:TranslationPorts&{store:Store},maxCharacters:number):Promise<DurableOutcome>{
 if(job?.confirmed!==true||!Number.isSafeInteger(job.expectedCharacters)||job.expectedCharacters<1||job.expectedCharacters>50000)return {status:'invalid',reservedCharacters:0};
 let estimateChanged=false;
 const guarded:TranslationPorts={loadCurrent:j=>ports.loadCurrent(j),translateBatch:(b,f,t)=>ports.translateBatch(b,f,t),reserve:(j,n)=>{if(n!==job.expectedCharacters){estimateChanged=true;return Promise.resolve('denied');}return ports.reserve(j,n);}};
 const result:TranslationOutcome=await prepareTranslationProposal(job,guarded,maxCharacters);
 if(estimateChanged)return {status:'estimate_changed',reservedCharacters:0};
 if(result.status!=='ready')return {status:result.status,reservedCharacters:result.reservedCharacters};
 return persist(job,result.proposal,result.reservedCharacters,ports.store);
}
export async function executeDurableIncrementalProposal(job:IncrementalJob,ports:IncrementalPorts&{store:Store},maxCharacters:number):Promise<DurableOutcome>{
 const result=await executeIncrementalProposal(job,ports,maxCharacters);
 if(result.status!=='ready')return {status:result.status,reservedCharacters:result.reservedCharacters};
 return persist(job,{kind:'story',copy:result.copy},result.reservedCharacters,ports.store);
}
