import test from 'node:test';import assert from 'node:assert/strict';
import {prepareTranslation,applyTranslationResult} from '../lib/permissions/story-translation-contract.ts';
const fp='a'.repeat(64),copy={headline:'Island news',shortTitle:'News',subheadline:null,summary:'Summary',seoTitle:'SEO title',seoDescription:'SEO desc',imageCaption:'Caption',body:{type:'doc',content:[{type:'paragraph',content:[{type:'text',text:'Read this',marks:[{type:'link',attrs:{href:'https://example.test/secret'}}]}]},{type:'codeBlock',content:[{type:'text',text:'unchanged_code'}]},{type:'image',attrs:{src:'https://private.test/photo',mediaAssetId:'asset-id',credit:'Photographer',alt:'Beach',description:'Island'}}]}};
test('translation exports text only, no URLs, media IDs, credits, code or markup',()=>{const request=prepareTranslation(copy,'en',fp);assert.equal(request.targetLocale,'es');const json=JSON.stringify(request);for(const secret of ['example.test','private.test','asset-id','Photographer','unchanged_code','marks'])assert.ok(!json.includes(secret));assert.ok(request.segments.some(x=>x.text==='Beach'));assert.ok(request.segments.some(x=>x.text==='SEO title'));});
test('translation response preserves exact markup and original source',()=>{const request=prepareTranslation(copy,'en',fp);const response={sourceFingerprint:fp,targetLocale:'es',segments:request.segments.map(s=>({id:s.id,text:'ES '+s.text})).reverse()};const before=JSON.stringify(copy),translated=applyTranslationResult(copy,request,response);assert.equal(translated.headline,'ES Island news');assert.equal(translated.body.content[0].content[0].marks[0].attrs.href,'https://example.test/secret');assert.equal(translated.body.content[1].content[0].text,'unchanged_code');assert.equal(translated.body.content[2].attrs.credit,'Photographer');assert.equal(translated.body.content[2].attrs.alt,'ES Beach');assert.equal(JSON.stringify(copy),before);});
test('missing, duplicate, injected, stale or wrong-locale segments fail closed',()=>{const request=prepareTranslation(copy,'es',fp),response={sourceFingerprint:fp,targetLocale:'en',segments:request.segments};for(const patch of [{sourceFingerprint:'b'.repeat(64)},{targetLocale:'es'},{segments:response.segments.slice(1)},{segments:[...response.segments.slice(1),response.segments[1]]},{segments:[{...response.segments[0],html:'<script>'},...response.segments.slice(1)]}])assert.throws(()=>applyTranslationResult(copy,request,{...response,...patch}));assert.throws(()=>applyTranslationResult({...copy,headline:'Changed'},request,response));});

const structured={...copy,body:{type:'doc',attrs:{editorial:{version:1,format:'audio',treatment:'episode'},editorialMedia:{version:1,primary:'b1a7b1f2-1212-4312-8123-123456789abc'},editorialBlocks:{version:1,items:[
{id:'11111111-1111-4111-8111-111111111111',kind:'transcript',fields:{speaker:'PRESERVE SPEAKER',time:'00:03:00',text:'Spoken words'}},
{id:'22222222-2222-4222-8222-222222222222',kind:'qa',fields:{question:'What happened?',speaker:'PRESERVE GUEST',answer:'The answer'}},
{id:'33333333-3333-4333-8333-333333333333',kind:'chart',fields:{label:'Residents',value:'1799.5',unit:'People'}},
{id:'44444444-4444-4444-8444-444444444444',kind:'source',fields:{name:'PRESERVE SOURCE',citation:'https://example.test/reference'}}
]}},content:[]}};
test('structured translation exports editorial prose only, preserving block IDs, recording IDs, names, citations and timecodes',()=>{
 const request=prepareTranslation(structured,'en',fp),texts=request.segments.map(x=>x.text);
 for(const text of ['Spoken words','What happened?','The answer','Residents','People'])assert.ok(texts.includes(text));
 for(const secret of ['PRESERVE SPEAKER','PRESERVE GUEST','00:03:00','1799.5','PRESERVE SOURCE','example.test','b1a7b1f2','11111111'])assert.ok(!JSON.stringify(request).includes(secret));
 const before=JSON.stringify(structured),result=applyTranslationResult(structured,request,{sourceFingerprint:fp,targetLocale:'es',segments:request.segments.map(s=>({id:s.id,text:'ES '+s.text}))});
 const attrs=result.body.attrs,items=attrs.editorialBlocks.items;
 assert.deepEqual(attrs.editorialMedia,structured.body.attrs.editorialMedia);assert.deepEqual(attrs.editorial,structured.body.attrs.editorial);
 assert.deepEqual(items[0],{...structured.body.attrs.editorialBlocks.items[0],fields:{speaker:'PRESERVE SPEAKER',time:'00:03:00',text:'ES Spoken words'}});
 assert.equal(items[2].fields.value,'1799.5');assert.equal(items[2].fields.label,'ES Residents');assert.deepEqual(items[3],structured.body.attrs.editorialBlocks.items[3]);
 assert.equal(JSON.stringify(structured),before);
});
test('structured translation rejects malformed blocks, stale prose, and overlong translated fields',()=>{
 const invalid=structuredClone(structured);invalid.body.attrs.editorialBlocks.items[0].fields.extra='unexpected';assert.throws(()=>prepareTranslation(invalid,'en',fp));
 const request=prepareTranslation(structured,'en',fp),response={sourceFingerprint:fp,targetLocale:'es',segments:request.segments};
 const stale=structuredClone(structured);stale.body.attrs.editorialBlocks.items[0].fields.text='Changed recording transcript';assert.throws(()=>applyTranslationResult(stale,request,response));
 assert.throws(()=>applyTranslationResult(structured,request,{...response,segments:request.segments.map(s=>s.text==='What happened?'?{...s,text:'x'.repeat(501)}:s)}));
});
