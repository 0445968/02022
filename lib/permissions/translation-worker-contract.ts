/** Private worker adapter. The actor and query port must come from a trusted
 * server authentication/connection boundary, never a request body. No default
 * connection, credentials, fetch or public route. Uses isolated worker entry points.
 */
import {createAzureTranslationTransport} from './azure-translation-transport.ts';
import {executeDurableFullProposal,executeDurableIncrementalProposal,type DurableOutcome} from './translation-durable-execution.ts';
import {estimateFullTranslation,type SavedTranslationSource,type TranslationJob,type TranslationProposal} from './translation-orchestration.ts';
import {estimateIncrementalTranslation,validExplicitSelection,type ExplicitTranslationSelection,type IncrementalSnapshot,type IncrementalJob} from './translation-incremental-execution.ts';
type Target='draft'|'revision'|'poll';
type FullCommand={requestId:string;resourceId:string;sourceFingerprint:string;targetVersion:string;target:Target;mode:'full';expectedCharacters:number;confirmed:true};
type IncrementalCommand=Omit<FullCommand,'mode'|'target'>&{mode:'incremental';target:'revision';selectedBlocks:string[];selection?:ExplicitTranslationSelection};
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
 if(!uuid(raw.requestId)||!uuid(raw.resourceId)||!hash(raw.sourceFingerprint)||!hash(raw.targetVersion)||(typeof raw.target!=='string'||!['draft','revision','poll'].includes(raw.target))||raw.confirmed!==true||typeof raw.expectedCharacters!=='number'||!Number.isSafeInteger(raw.expectedCharacters)||raw.expectedCharacters<0||raw.expectedCharacters>50000)throw Error('Invalid translation command');
 if(raw.mode==='full'&&exact(raw,common)&&raw.expectedCharacters>0)return raw as unknown as FullCommand;
 if(raw.mode==='incremental'&&raw.target==='revision'&&exact(raw,[...common,'selectedBlocks',...(Object.hasOwn(raw,'selection')?['selection']:[])])&&Array.isArray(raw.selectedBlocks)&&raw.selectedBlocks.length>0&&raw.selectedBlocks.length<=100&&raw.selectedBlocks.every(x=>typeof x==='string'&&/^[a-zA-Z0-9_-]{1,100}$/.test(x))&&new Set(raw.selectedBlocks).size===raw.selectedBlocks.length&&(!Object.hasOwn(raw,'selection')||(raw.selectedBlocks.length===1&&validExplicitSelection(raw.selection))))return raw as unknown as IncrementalCommand;
 throw Error('Invalid translation command');
}
const LOAD_FULL='select ct_translation_worker_private.load_full_translation_execution($1::uuid,$2::text,$3::uuid,$4::text) as result';
const LOAD_REVISION='select ct_translation_worker_private.load_revision_translation_execution($1::uuid,$2::uuid,$3::text) as result';
const RESERVE='select ct_translation_worker_private.reserve_full_translation_execution($1::uuid,$2::uuid,$3::text,$4::uuid,$5::text,$6::text,$7::integer) as result';
// Pass already serialized JSON as text on the wire. PostgreSQL parses it once;
// a JSONB-typed driver parameter would JSON.stringify the string a second time.
const STORE='select ct_translation_worker_private.store_full_translation_execution($1::uuid,$2::uuid,$3::text,$4::text::jsonb) as result';
export const translationWorkerStatements=Object.freeze([LOAD_FULL,LOAD_REVISION,RESERVE,STORE]);
export type PreviewCommand={resourceId:string;sourceFingerprint:string;target:Target;mode:'full'}|{resourceId:string;sourceFingerprint:string;target:'revision';mode:'incremental';selectedBlocks:string[];selection?:ExplicitTranslationSelection};
export type PreviewOutcome={status:'ready';targetVersion:string;expectedCharacters:number;reusedSentences:number}|{status:'invalid'|'unavailable'|'stale'|'manual_review'|'no_send_required'};
export function parseWorkerPreview(raw:unknown):PreviewCommand{
 const common=['resourceId','sourceFingerprint','target','mode'];
 if(!record(raw)||!uuid(raw.resourceId)||!hash(raw.sourceFingerprint)||typeof raw.target!=='string'||!['draft','revision','poll'].includes(raw.target))throw Error('Invalid translation preview');
 if(raw.mode==='full'&&exact(raw,common))return raw as PreviewCommand;
 if(raw.mode==='incremental'&&raw.target==='revision'&&exact(raw,[...common,'selectedBlocks',...(Object.hasOwn(raw,'selection')?['selection']:[])])&&Array.isArray(raw.selectedBlocks)&&raw.selectedBlocks.length>0&&raw.selectedBlocks.length<=100&&raw.selectedBlocks.every(x=>typeof x==='string'&&/^[a-zA-Z0-9_-]{1,100}$/.test(x))&&new Set(raw.selectedBlocks).size===raw.selectedBlocks.length&&(!Object.hasOwn(raw,'selection')||(raw.selectedBlocks.length===1&&validExplicitSelection(raw.selection))))return raw as PreviewCommand;
 throw Error('Invalid translation preview');
}
/** Private read-only quote; no provider config, reserve, copy response or write.
 * Caller must bind a freshly verified actor and least-privilege query port.
 * Quote is not authorization; the execution path recomputes and version-checks.
 */
export function createTranslationWorkerPreview(query:QueryPort,maxCharacters:number){
 if(typeof query!=='function'||!Number.isSafeInteger(maxCharacters)||maxCharacters<1||maxCharacters>50000)throw Error('Translation preview unavailable');
 return async(actor:string,raw:unknown):Promise<PreviewOutcome>=>{
  if(!uuid(actor))return {status:'invalid'};
  let cmd:PreviewCommand;try{cmd=parseWorkerPreview(raw);}catch{return {status:'invalid'};}
  let snapshot:unknown;
  try{snapshot=cmd.mode==='incremental'?await query(LOAD_REVISION,[actor,cmd.resourceId,cmd.sourceFingerprint]):await query(LOAD_FULL,[actor,cmd.target,cmd.resourceId,cmd.sourceFingerprint]);}catch{return {status:'unavailable'};}
  if(!record(snapshot)||snapshot.resourceId!==cmd.resourceId||snapshot.sourceFingerprint!==cmd.sourceFingerprint||!hash(snapshot.targetVersion))return {status:'stale'};
  const targetVersion=snapshot.targetVersion;
  if(cmd.mode==='incremental'){
   // No request is reserved during preview; the placeholder never leaves this planner.
   const job:IncrementalJob={requestId:'00000000-0000-0000-0000-000000000000',resourceId:cmd.resourceId,kind:'story',sourceFingerprint:cmd.sourceFingerprint,targetVersion,selectedBlocks:cmd.selectedBlocks,selection:cmd.selection,expectedCharacters:0,confirmed:true};
   const result=estimateIncrementalTranslation(snapshot as unknown as IncrementalSnapshot,job,maxCharacters);
   if(result.status!=='ready')return {status:result.status};
   return {status:'ready',targetVersion,expectedCharacters:result.characters,reusedSentences:result.reused};
  }
  if(snapshot.kind!==(cmd.target==='poll'?'poll':'story'))return {status:'stale'};
  try{return {status:'ready',targetVersion,expectedCharacters:estimateFullTranslation(snapshot as unknown as SavedTranslationSource,maxCharacters),reusedSentences:0};}catch{return {status:'invalid'};}
 };
}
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
   const i:IncrementalJob={...job,kind:'story',selectedBlocks:cmd.selectedBlocks,selection:cmd.selection,expectedCharacters:cmd.expectedCharacters,confirmed:true};
   return executeDurableIncrementalProposal(i,{loadCurrent:async j=>await query(LOAD_REVISION,[actor,j.resourceId,j.sourceFingerprint]) as IncrementalSnapshot,reserve,translateBatch,store},maxCharacters);
  }
  return executeDurableFullProposal({...job,expectedCharacters:cmd.expectedCharacters,confirmed:true},{loadCurrent:async j=>await query(LOAD_FULL,[actor,cmd.target,j.resourceId,j.sourceFingerprint]) as SavedTranslationSource,reserve,translateBatch,store},maxCharacters);
 };
}
