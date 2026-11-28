/** Private worker adapter. The actor and query port must come from a trusted
 * server authentication/connection boundary, never a request body. No default
 * connection, credentials, fetch, public route or database role grants.
 */
import {createAzureTranslationTransport} from './azure-translation-transport.ts';
import {executeDurableFullProposal,executeDurableIncrementalProposal,type DurableOutcome} from './translation-durable-execution.ts';
import type {SavedTranslationSource,TranslationJob,TranslationProposal} from './translation-orchestration.ts';
import type {IncrementalSnapshot,IncrementalJob} from './translation-incremental-execution.ts';
type Target='draft'|'revision'|'poll';
type FullCommand={requestId:string;resourceId:string;sourceFingerprint:string;targetVersion:string;target:Target;mode:'full';expectedCharacters:number;confirmed:true};
type IncrementalCommand=Omit<FullCommand,'mode'|'target'>&{mode:'incremental';target:'revision';selectedBlocks:string[]};
export type WorkerCommand=FullCommand|IncrementalCommand;
type QueryPort=(statement:string,parameters:readonly unknown[])=>Promise<unknown>;
type Config=Parameters<typeof createAzureTranslationTransport>[0];
type FetchPort=Parameters<typeof createAzureTranslationTransport>[1];
const uuid=(x:unknown):x is string=>typeof x==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(x);
const hash=(x:unknown):x is string=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
const record=(x:unknown):x is Record<string,unknown>=>!!x&&typeof x==='object'&&!Array.isArray(x);
const exact=(x:Record<string,unknown>,keys:string[])=>Object.keys(x).length===keys.length&&keys.every(k=>Object.hasOwn(x,k));
export function parseWorkerCommand(raw:unknown):WorkerCommand{
 if(!record(raw))throw Error('Invalid translation command');
 const common=['requestId','resourceId','sourceFingerprint','targetVersion','target','mode','expectedCharacters','confirmed'];
 if(!uuid(raw.requestId)||!uuid(raw.resourceId)||!hash(raw.sourceFingerprint)||!hash(raw.targetVersion)||!['draft','revision','poll'].includes(String(raw.target))||raw.confirmed!==true||typeof raw.expectedCharacters!=='number'||!Number.isSafeInteger(raw.expectedCharacters)||raw.expectedCharacters<0||raw.expectedCharacters>50000)throw Error('Invalid translation command');
 if(raw.mode==='full'&&exact(raw,common)&&raw.expectedCharacters>0)return raw as unknown as FullCommand;
 if(raw.mode==='incremental'&&raw.target==='revision'&&exact(raw,[...common,'selectedBlocks'])&&Array.isArray(raw.selectedBlocks)&&raw.selectedBlocks.length>0&&raw.selectedBlocks.length<=100&&raw.selectedBlocks.every(x=>typeof x==='string'&&/^[a-zA-Z0-9_-]{1,100}$/.test(x))&&new Set(raw.selectedBlocks).size===raw.selectedBlocks.length)return raw as unknown as IncrementalCommand;
 throw Error('Invalid translation command');
}
const LOAD_FULL='select newsroom_private.load_full_translation_execution($1::uuid,$2::text,$3::uuid,$4::text) as result';
const LOAD_REVISION='select newsroom_private.load_revision_translation_execution($1::uuid,$2::uuid,$3::text) as result';
const RESERVE='select newsroom_private.reserve_full_translation_execution($1::uuid,$2::uuid,$3::text,$4::uuid,$5::text,$6::text,$7::integer) as result';
const STORE='select newsroom_private.store_full_translation_execution($1::uuid,$2::uuid,$3::text,$4::jsonb) as result';
/** The query port returns the single result column, not a driver-specific row.
 * Database exceptions after reservation/storage remain uncertain; never retry.
 * A fresh authenticated actor must be bound by the trusted caller for each job.
 */
export function createTranslationWorker(query:QueryPort,config:Config,fetchPort:FetchPort,maxCharacters:number){
 if(typeof query!=='function'||!Number.isSafeInteger(maxCharacters)||maxCharacters<1||maxCharacters>50000)throw Error('Translation worker unavailable');
 const translateBatch=createAzureTranslationTransport(config,fetchPort);
 return async(actor:string,raw:unknown):Promise<DurableOutcome>=>{
  if(!uuid(actor))return {status:'invalid',reservedCharacters:0};
  let cmd:WorkerCommand;try{cmd=parseWorkerCommand(raw);}catch{return {status:'invalid',reservedCharacters:0};}
  const job:TranslationJob={requestId:cmd.requestId,resourceId:cmd.resourceId,sourceFingerprint:cmd.sourceFingerprint,targetVersion:cmd.targetVersion,kind:cmd.target==='poll'?'poll':'story'};
  const reserve=async(j:TranslationJob,n:number):Promise<'reserved'|'duplicate'|'denied'>=>{
   const r=await query(RESERVE,[j.requestId,actor,cmd.target,j.resourceId,j.sourceFingerprint,j.targetVersion,n]);
   if(record(r)&&r.reserved===true&&r.alreadyReserved===false)return 'reserved';
   if(record(r)&&r.reserved===false&&r.alreadyReserved===true)return 'duplicate';
   // Unexpected return is uncertain; never claim no charge.
   throw Error('Reservation unverified');
  };
  const store=async(j:TranslationJob,p:TranslationProposal):Promise<'stored'|'duplicate'|'stale'>=>{
   if(p.kind!==job.kind)throw Error('Proposal kind mismatch');
   const r=await query(STORE,[j.requestId,actor,cmd.target,JSON.stringify(p.copy)]);
   if(r===true)return 'stored';
   if(r===false)return 'duplicate';
   throw Error('Storage unverified');
  };
  if(cmd.mode==='incremental'){
   const i:IncrementalJob={...job,kind:'story',selectedBlocks:cmd.selectedBlocks,expectedCharacters:cmd.expectedCharacters,confirmed:true};
   return executeDurableIncrementalProposal(i,{loadCurrent:async j=>await query(LOAD_REVISION,[actor,j.resourceId,j.sourceFingerprint]) as IncrementalSnapshot,reserve,translateBatch,store},maxCharacters);
  }
  return executeDurableFullProposal({...job,expectedCharacters:cmd.expectedCharacters,confirmed:true},{loadCurrent:async j=>await query(LOAD_FULL,[actor,cmd.target,j.resourceId,j.sourceFingerprint]) as SavedTranslationSource,reserve,translateBatch,store},maxCharacters);
 };
}
