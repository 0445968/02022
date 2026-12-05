import test from 'node:test';import assert from 'node:assert/strict';
import {createTranslationWorker,parseWorkerCommand,createTranslationWorkerPreview,parseWorkerPreview} from '../lib/permissions/translation-worker-contract.ts';
const actor='a1500000-0000-4000-8000-000000000001',cmd={requestId:'b1500000-0000-4000-8000-000000000001',resourceId:'b1500000-0000-4000-8000-000000000002',sourceFingerprint:'a'.repeat(64),targetVersion:'b'.repeat(64),target:'poll',mode:'full',expectedCharacters:19,confirmed:true};
const config={approved:true,resourceName:'ct-test-resource',region:'eastus',key:'synthetic_not_a_real_secret_1234',timeoutMs:1000};
function fixture(){const calls=[];const query=async(sql,params)=>{assert.ok(!sql.includes(actor));if(sql.includes('load_full')){calls.push('load');assert.deepEqual(params,[actor,'poll',cmd.resourceId,cmd.sourceFingerprint]);return {kind:'poll',resourceId:cmd.resourceId,sourceFingerprint:cmd.sourceFingerprint,targetVersion:cmd.targetVersion,sourceLocale:'en',copy:{question:'Which option?',options:['One','Two']}};}if(sql.includes('reserve_full')){calls.push('reserve');assert.deepEqual(params,[cmd.requestId,actor,'poll',cmd.resourceId,cmd.sourceFingerprint,cmd.targetVersion,19]);return {reserved:true,alreadyReserved:false};}if(sql.includes('store_full')){calls.push('store');assert.match(sql,/\$4::text::jsonb/);assert.deepEqual(params.slice(0,3),[cmd.requestId,actor,'poll']);assert.deepEqual(JSON.parse(params[3]),{question:'¿Cuál opción?',options:['Uno','Dos']});return true;}throw Error('Unexpected SQL');};const fetchPort=async(url,init)=>{calls.push('send');assert.equal(new URL(url).hostname,'ct-test-resource.cognitiveservices.azure.com');assert.equal(init.redirect,'error');assert.deepEqual(JSON.parse(init.body),[{Text:'Which option?'},{Text:'One'},{Text:'Two'}]);return new Response(JSON.stringify(['¿Cuál opción?','Uno','Dos'].map(text=>({translations:[{text,to:'es'}]}))),{headers:{'content-type':'application/json'}});};return {calls,query,fetchPort};}
test('strict command excludes actor, arbitrary copy, keys, URLs and unconfirmed requests',()=>{assert.deepEqual(parseWorkerCommand(cmd),cmd);for(const extra of [{actor},{copy:'text'},{url:'https://invalid.example'},{confirmed:false},{targetVersion:'bad'},{mode:'incremental',selectedBlocks:['x']}])assert.throws(()=>parseWorkerCommand({...cmd,...extra}));});
test('trusted worker uses fixed SQL parameters and offline Azure transport in correct order',async()=>{const {calls,query,fetchPort}=fixture();const run=createTranslationWorker(query,config,fetchPort,100);assert.deepEqual(await run(actor,cmd),{status:'stored',reservedCharacters:19});assert.deepEqual(calls,['load','reserve','load','send','load','store']);});
test('disabled config, changed estimate and uncertain database result cannot transmit',async()=>{const {calls,query,fetchPort}=fixture();assert.throws(()=>createTranslationWorker(query,{...config,approved:false},fetchPort,100));const run=createTranslationWorker(query,config,fetchPort,100);assert.equal((await run(actor,{...cmd,expectedCharacters:18})).status,'estimate_changed');assert.deepEqual(calls,['load']);const uncertain=createTranslationWorker(async(s,p)=>s.includes('reserve_full')?null:query(s,p),config,fetchPort,100);assert.deepEqual(await uncertain(actor,cmd),{status:'reservation_uncertain',reservedCharacters:null});assert.ok(!calls.includes('send'));});

test('private preview uses same full-copy estimate, binds actor, exposes no copy and never reserves or sends',async()=>{
 const {calls,query}=fixture();const preview=createTranslationWorkerPreview(query,100);
 const input={resourceId:cmd.resourceId,sourceFingerprint:cmd.sourceFingerprint,target:'poll',mode:'full'};
 assert.deepEqual(await preview(actor,input),{status:'ready',targetVersion:cmd.targetVersion,expectedCharacters:19,reusedSentences:0});
 assert.deepEqual(calls,['load']);
 for(const extra of [{actor},{confirmed:true},{targetVersion:cmd.targetVersion},{copy:'text'},{target:['poll']},{selectedBlocks:['x']}])assert.throws(()=>parseWorkerPreview({...input,...extra}));
 assert.equal((await preview('bad',input)).status,'invalid');
 assert.deepEqual(await createTranslationWorkerPreview(async()=>null,100)(actor,input),{status:'stale'});
 assert.deepEqual(await createTranslationWorkerPreview(async()=>{throw Error('offline');},100)(actor,input),{status:'unavailable'});
});
test('malformed target and missing database snapshot fail closed before provider send',async()=>{
 assert.throws(()=>parseWorkerCommand({...cmd,target:['poll']}));
 const {fetchPort,calls}=fixture();
 const run=createTranslationWorker(async()=>null,config,fetchPort,100);
 assert.deepEqual(await run(actor,cmd),{status:'stale',reservedCharacters:0});
 assert.deepEqual(calls,[]);
});

test('incremental quote and execution share exact changed sentence with reviewed target preservation',async()=>{
 const old='The council met. The vote was five.',target='El concejo se reunió. La votación fue de cinco.',changed='The vote was six.';
 const copy=(headline,text)=>({headline,shortTitle:null,subheadline:null,summary:null,seoTitle:null,seoDescription:null,imageCaption:null,body:{type:'doc',content:[{type:'paragraph',content:[{type:'text',text}]}]}});
 const pairs=[{source:'The council met.',translation:'El concejo se reunió.',sourceSeparator:' ',targetSeparator:' ',reviewed:true,manuallyEdited:true},{source:'The vote was five.',translation:'La votación fue de cinco.',sourceSeparator:'',targetSeparator:'',reviewed:true,manuallyEdited:false}];
 const snap={resourceId:cmd.resourceId,sourceFingerprint:cmd.sourceFingerprint,targetVersion:cmd.targetVersion,sourceLocale:'en',source:copy('Source headline','The council met. '+changed),target:copy('Titular humano',target),memory:{sourceFingerprint:cmd.sourceFingerprint,rows:[{blockId:'body0',path:['body','content',0,'content',0],previousSource:old,previousTarget:target,currentSource:'The council met. '+changed,pairs}]}};
 const calls=[];const query=async(sql,params)=>{
  assert.match(sql,/^select ct_translation_worker_private\./);
  if(sql.includes('load_revision')){calls.push('load');assert.deepEqual(params,[actor,cmd.resourceId,cmd.sourceFingerprint]);return structuredClone(snap);}
  if(sql.includes('reserve_full')){calls.push('reserve');assert.equal(params[2],'revision');assert.equal(params[6],changed.length);return {reserved:true,alreadyReserved:false};}
  if(sql.includes('store_full')){calls.push('store');const c=JSON.parse(params[3]);assert.equal(c.headline,'Titular humano');assert.equal(c.body.content[0].content[0].text,'El concejo se reunió. La votación fue de seis.');return true;}
  throw Error('Unexpected SQL');
 };
 const input={resourceId:cmd.resourceId,sourceFingerprint:cmd.sourceFingerprint,target:'revision',mode:'incremental',selectedBlocks:['body0']};
 const preview=createTranslationWorkerPreview(query,100);const estimate=await preview(actor,input);
 assert.deepEqual(estimate,{status:'ready',targetVersion:cmd.targetVersion,expectedCharacters:changed.length,reusedSentences:1});assert.deepEqual(calls,['load']);
 const run=createTranslationWorker(query,config,async(_,init)=>{calls.push('send');assert.deepEqual(JSON.parse(init.body),[{Text:changed}]);return new Response(JSON.stringify([{translations:[{text:'La votación fue de seis.',to:'es'}]}]),{headers:{'content-type':'application/json'}});},100);
 assert.deepEqual(await run(actor,{...input,requestId:cmd.requestId,targetVersion:estimate.targetVersion,expectedCharacters:estimate.expectedCharacters,confirmed:true}),{status:'stored',reservedCharacters:changed.length});
 assert.deepEqual(calls,['load','load','reserve','load','send','load','store']);
});

test('explicit selection requires a single verified revision block and strict bounded index',()=>{
 const input={resourceId:cmd.resourceId,sourceFingerprint:cmd.sourceFingerprint,target:'revision',mode:'incremental',selectedBlocks:['body'],selection:{sentenceIndex:1}};
 assert.deepEqual(parseWorkerPreview(input),input);assert.equal(parseWorkerPreview({...input,selection:{sentenceIndex:null}}).selection.sentenceIndex,null);
 for(const bad of [{selection:{sentenceIndex:-1}},{selection:{sentenceIndex:100}},{selection:{sentenceIndex:1,source:'arbitrary copy'}},{selectedBlocks:['body','headline']},{target:'poll'},{selection:null}])assert.throws(()=>parseWorkerPreview({...input,...bad}));
 assert.deepEqual(parseWorkerCommand({...input,requestId:cmd.requestId,targetVersion:cmd.targetVersion,expectedCharacters:19,confirmed:true}).selection,{sentenceIndex:1});
});
