/**
 * Trusted-port incremental proposal execution. No browser-provided copy,
 * credentials, network or database mutation here. Persist only via a
 * version-bound private proposal writer, never directly to editorial rows.
 */
import {prepareTranslation,type TranslationCopy,type TranslationLocale,type TranslationRequest} from './story-translation-contract.ts';
import {planTranslation,parseProviderResults} from './translation-provider-contract.ts';
import {planVerifiedPlainBlock,type VerifiedStoredPair} from './translation-memory-reuse-contract.ts';
import {splitEditorialSentences,type SentencePlanItem} from './incremental-translation-contract.ts';
import type {TranslationJob,TranslationPorts} from './translation-orchestration.ts';
const fields=['headline','shortTitle','subheadline','summary','seoTitle','seoDescription','imageCaption'] as const;
type Field=typeof fields[number];
type Path=[Field]|['body','content',0,'content',0];
type AlignedRow={blockId:string;path:Path;currentSource:string;previousSource:string;previousTarget:string;pairs:VerifiedStoredPair[]};
type PlannedBlock={path:Path;items:SentencePlanItem[];row:AlignedRow;explicitSeparators?:string[]};
export type ExplicitTranslationSelection={sentenceIndex:number|null};
export function validExplicitSelection(raw:unknown):raw is ExplicitTranslationSelection{
 if(!raw||typeof raw!=='object'||Array.isArray(raw)||Object.keys(raw).length!==1||!Object.hasOwn(raw,'sentenceIndex'))return false;
 const n=(raw as Record<string,unknown>).sentenceIndex;return n===null||(typeof n==='number'&&Number.isSafeInteger(n)&&n>=0&&n<100);
}
export type IncrementalSnapshot={resourceId:string;sourceFingerprint:string;targetVersion:string;sourceLocale:TranslationLocale;source:TranslationCopy;target:TranslationCopy;memory:{sourceFingerprint:string;rows:AlignedRow[]}};
export type IncrementalJob=TranslationJob&{kind:'story';selectedBlocks:string[];selection?:ExplicitTranslationSelection;expectedCharacters:number;confirmed:true};
export type IncrementalPorts={loadCurrent:(job:IncrementalJob)=>Promise<IncrementalSnapshot>;reserve:TranslationPorts['reserve'];translateBatch:TranslationPorts['translateBatch']};
export type IncrementalOutcome={status:'ready';copy:TranslationCopy;reservedCharacters:number;reused:number}|{status:'invalid'|'unavailable'|'stale'|'manual_review'|'no_send_required'|'estimate_changed'|'duplicate'|'budget_denied'|'provider_failed';reservedCharacters:number}|{status:'reservation_uncertain';reservedCharacters:null};
const uuid=(v:unknown)=>typeof v==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(v);
const hash=(v:unknown)=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v);
const blockId=(v:unknown)=>typeof v==='string'&&/^[a-zA-Z0-9_-]{1,100}$/.test(v);
const validPath=(p:unknown):p is Path=>Array.isArray(p)&&((p.length===1&&fields.includes(p[0]))||JSON.stringify(p)==='["body","content",0,"content",0]');
function at(c:TranslationCopy,p:Path):string|null{
 if(p.length===1)return c[p[0]];
 const nodes=c.body.content;
 if(!Array.isArray(nodes)||nodes.length!==1)return null;
 const n=nodes[0];if(!n||n.type!=='paragraph'||Object.keys(n).length!==2||!Array.isArray(n.content)||n.content.length!==1)return null;
 const t=n.content[0];return t&&t.type==='text'&&Object.keys(t).length===2&&typeof t.text==='string'?t.text:null;
}
function set(c:TranslationCopy,p:Path,value:string){
 if(p.length===1)c[p[0]]=value;
 else {const nodes=c.body.content as {content:{text:string}[]}[];nodes[0].content[0].text=value;}
}
const matches=(s:IncrementalSnapshot,j:IncrementalJob)=>!!s&&s.resourceId===j.resourceId&&s.sourceFingerprint===j.sourceFingerprint&&s.targetVersion===j.targetVersion;
function build(s:IncrementalSnapshot,j:IncrementalJob){
 const source=prepareTranslation(s.source,s.sourceLocale,s.sourceFingerprint);
 prepareTranslation(s.target,source.targetLocale,s.sourceFingerprint);
 if(s.memory?.sourceFingerprint!==j.sourceFingerprint||!Array.isArray(s.memory.rows)||s.memory.rows.length>100)throw Error('Unverified memory');
 const seenIds=new Set<string>(),seenPaths=new Set<string>();
 for(const r of s.memory.rows){
  if(!r||!blockId(r.blockId)||!validPath(r.path)||seenIds.has(r.blockId)||seenPaths.has(JSON.stringify(r.path)))throw Error('Invalid alignment');
  seenIds.add(r.blockId);seenPaths.add(JSON.stringify(r.path));
 }
 if(j.selection!==undefined&&(!validExplicitSelection(j.selection)||j.selectedBlocks.length!==1))throw Error('Invalid explicit selection');
 const blocks:PlannedBlock[]=[];const segments:TranslationRequest['segments']=[];let reused=0,review=0;
 for(const id of j.selectedBlocks){
  const row=s.memory.rows.find(r=>r.blockId===id);
  if(!row||at(s.source,row.path)!==row.currentSource||at(s.target,row.path)!==row.previousTarget)throw Error('Unverified current target');
  const {plan}=planVerifiedPlainBlock(id,row.previousSource,row.previousTarget,row.currentSource,s.sourceLocale==='es'?'es-CO':'en',s.sourceLocale==='es'?'en':'es-CO',row.pairs,50000);
  if(j.selection!==undefined){
   // A deliberate whole-field proposal may replace selected human text, but
   // the current target must still equal its independently approved baseline.
   // Single-sentence replacement requires exact positional correspondence of
   // every OTHER sentence and unique source wording. Never guess after moves,
   // additions, deletions, duplicate matches or unselected changes.
   const index=j.selection.sentenceIndex;
   let items:SentencePlanItem[],explicitSeparators:string[];
   if(index===null){items=[{blockId:id,index:0,source:row.currentSource,separator:'',mode:'translate',translation:null}];explicitSeparators=[''];}
   else{
    const current=splitEditorialSentences(row.currentSource,s.sourceLocale==='es'?'es-CO':'en');
    if(current.length!==row.pairs.length||index>=current.length||new Set(current.map(x=>x.source)).size!==current.length||new Set(row.pairs.map(x=>x.source)).size!==row.pairs.length||current.some((v,i)=>i!==index&&(v.source!==row.pairs[i].source||v.separator!==row.pairs[i].sourceSeparator)))throw Error('Ambiguous sentence selection');
    items=current.map((v,i)=>({blockId:id,index:i,source:v.source,separator:v.separator,mode:i===index?'translate':'reuse',translation:i===index?null:row.pairs[i].translation}));
    explicitSeparators=row.pairs.map(p=>p.targetSeparator);reused+=current.length-1;
   }
   blocks.push({path:row.path,items,row,explicitSeparators});
   for(const item of items)if(item.mode==='translate')segments.push({id:String(segments.length),text:item.source});
   continue;
  }
  blocks.push({path:row.path,items:plan.items,row});
  reused+=plan.reused;review+=plan.reviewRequired;
  // Removing a sentence is a manual operation until zero-cost proposal storage
  // and deletion review exist. No silent loss of human-written material.
  if(plan.removedSentences>0&&plan.items.every(i=>i.mode==='reuse'))review++;
  for(const item of plan.items)if(item.mode==='translate')segments.push({id:String(segments.length),text:item.source});
 }
 const request:TranslationRequest={sourceLocale:source.sourceLocale,targetLocale:source.targetLocale,sourceFingerprint:source.sourceFingerprint,segments};
 return {blocks,request,reused,review};
}
/** Read-only estimate and review gate, sharing the exact execution planner. */
export function estimateIncrementalTranslation(snapshot:IncrementalSnapshot,job:IncrementalJob,maxCharacters:number):{status:'ready';characters:number;reused:number}|{status:'manual_review'|'no_send_required'|'invalid'}{
 let prepared:ReturnType<typeof build>;
 try{prepared=build(snapshot,job);}catch{return {status:'manual_review'};}
 if(prepared.review)return {status:'manual_review'};
 if(!prepared.request.segments.length)return {status:'no_send_required'};
 try{return {status:'ready',characters:planTranslation(prepared.request,maxCharacters).characters,reused:prepared.reused};}catch{return {status:'invalid'};}
}
export async function executeIncrementalProposal(job:IncrementalJob,ports:IncrementalPorts,maxCharacters:number):Promise<IncrementalOutcome>{
 const fail=(status:Exclude<IncrementalOutcome['status'],'ready'|'reservation_uncertain'>,reservedCharacters=0):IncrementalOutcome=>({status,reservedCharacters});
 if(!job||job.kind!=='story'||!uuid(job.requestId)||!uuid(job.resourceId)||!hash(job.sourceFingerprint)||typeof job.targetVersion!=='string'||!job.targetVersion.length||job.targetVersion.length>128||job.confirmed!==true||!Array.isArray(job.selectedBlocks)||job.selectedBlocks.length<1||job.selectedBlocks.length>100||!job.selectedBlocks.every(blockId)||new Set(job.selectedBlocks).size!==job.selectedBlocks.length||(job.selection!==undefined&&(!validExplicitSelection(job.selection)||job.selectedBlocks.length!==1))||!Number.isSafeInteger(job.expectedCharacters)||job.expectedCharacters<0||!Number.isSafeInteger(maxCharacters)||maxCharacters<1||maxCharacters>50000)return fail('invalid');
 let snapshot:IncrementalSnapshot;
 try{snapshot=await ports.loadCurrent(job);}catch{return fail('unavailable');}
 if(!matches(snapshot,job))return fail('stale');
 let prepared:ReturnType<typeof build>;
 try{prepared=build(snapshot,job);}catch{return fail('manual_review');}
 if(prepared.review)return fail('manual_review');
 if(!prepared.request.segments.length)return fail('no_send_required');
 let plan:ReturnType<typeof planTranslation>;
 try{plan=planTranslation(prepared.request,maxCharacters);}catch{return fail('invalid');}
 if(plan.characters!==job.expectedCharacters)return fail('estimate_changed');
 let reservation:Awaited<ReturnType<IncrementalPorts['reserve']>>;
 try{reservation=await ports.reserve(job,plan.characters);}catch{return {status:'reservation_uncertain',reservedCharacters:null};}
 if(reservation==='duplicate')return fail('duplicate');
 if(reservation!=='reserved')return fail('budget_denied');
 const reserved=plan.characters;
 const baseline=JSON.stringify(snapshot);
 async function current(){try{const next=await ports.loadCurrent(job);return matches(next,job)&&JSON.stringify(next)===baseline;}catch{return false;}}
 const responses:unknown[]=[];
 for(const batch of plan.batches){
  if(!await current())return fail('stale',reserved);
  try{responses.push(await ports.translateBatch({body:batch.body},plan.sourceLocale,plan.targetLocale));}catch{return fail('provider_failed',reserved);}
 }
 if(!await current())return fail('stale',reserved);
 try{
  const output=parseProviderResults(prepared.request,maxCharacters,responses);
  const result=structuredClone(snapshot.target);let cursor=0;
  for(const b of prepared.blocks){
   const text=b.items.map((item,i)=>{
    const value=item.mode==='reuse'?item.translation:output.segments[cursor++]?.text;
    if(typeof value!=='string'||!value.trim())throw Error('Incomplete incremental result');
    // Preserve approved sentence text exactly. Preserve original target spacing
    // where the source boundary is unchanged; new boundaries use source spacing.
    const prior=b.row.pairs.find(p=>p.source===item.source&&p.translation===item.translation);
    const separator=b.explicitSeparators?b.explicitSeparators[i]:prior&&prior.sourceSeparator===item.separator&&((i===b.items.length-1)===(!prior.sourceSeparator))?prior.targetSeparator:item.separator;
    return value+separator;
   }).join('');
   set(result,b.path,text);
  }
  if(cursor!==output.segments.length)throw Error('Incomplete result');
  prepareTranslation(result,plan.targetLocale,job.sourceFingerprint);
  return {status:'ready',copy:result,reservedCharacters:reserved,reused:prepared.reused};
 }catch{return fail('provider_failed',reserved);}
}
