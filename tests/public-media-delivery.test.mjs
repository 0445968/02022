import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {canonicalMediaStoragePath,publicMediaPresentationUrl,remapApprovedPublicBody} from '../lib/permissions/public-media-delivery.ts';
const host='https://example.supabase.co',id='00000000-0000-4000-8000-000000000001',path='uploads/2026/cover.png';
const url=host+'/storage/v1/object/public/media/'+path;
test('strictly recognize canonical public media storage paths only',()=>{
 assert.equal(canonicalMediaStoragePath(url,host),path);
 for(const invalid of [
  'https://evil.example/storage/v1/object/public/media/'+path,
  host+'/storage/v1/object/sign/media/'+path,
  host+'/storage/v1/object/public/media/../media/private.png',
  host+'/storage/v1/object/public/media/%2e%2e/private.png',
  host+'/storage/v1/object/public/media/uploads/%2fprivate.png',
  url+'?token=secret',url+'#x',
  host+'/storage/v1/object/public/media/uploads//private.png',
  host+'/storage/v1/object/public/media/'
 ])assert.equal(canonicalMediaStoragePath(invalid,host),null,invalid);
});
test('flag remains backward compatible and rejects invalid private routing',()=>{
 assert.equal(publicMediaPresentationUrl(id,url,host,false),url);
 assert.equal(publicMediaPresentationUrl(id,url,host,true),'/api/public-media/'+id);
 assert.equal(publicMediaPresentationUrl('not-an-id',url,host,true),null);
 assert.equal(publicMediaPresentationUrl(id,'https://elsewhere.invalid/cover.png',host,true),null);
});
test('remap only previously approved image nodes; never create access for unapproved',()=>{
 const image={type:'image',attrs:{src:url,alt:'Cover'}};
 const denied={type:'image',attrs:{src:host+'/storage/v1/object/public/media/private.jpg'}};
 const original={type:'doc',content:[image,denied,{type:'paragraph',content:[{type:'text',text:'copy'}]}]};
 const projected={type:'doc',content:[image,{type:'paragraph',content:[{type:'text',text:'copy'}]}]};
 const allowed=new Map([[url,id]]);
 assert.equal(remapApprovedPublicBody(projected,allowed,host,false),projected);
 assert.deepEqual(remapApprovedPublicBody(original,allowed,host,true),{
  type:'doc',content:[{type:'image',attrs:{src:'/api/public-media/'+id,alt:'Cover'}},{type:'paragraph',content:[{type:'text',text:'copy'}]}]
 });
 assert.deepEqual(remapApprovedPublicBody({type:'doc',content:[image]},new Map(),host,true),{type:'doc',content:[]});
});
test('public proxy stays disabled until cutover and uses no client-visible secrets',()=>{
 const s=readFileSync(new URL('../app/api/public-media/[id]/route.ts',import.meta.url),'utf8');
 assert.match(s,/CT_PRIVATE_PUBLIC_MEDIA_DELIVERY_ENABLED/);
 assert.match(s,/CT_PRIVATE_MEDIA_BUCKET/);
 assert.match(s,/media_public_assets/);
 assert.match(s,/privateKey=process.env.SUPABASE_SERVICE_ROLE_KEY/);
 assert.doesNotMatch(s,/createSignedUrl|redirect\(/);
 assert.match(s,/no-store/);
});

test('route rejects byte ranges and rechecks live projection on every request',()=>{
 const s=readFileSync(new URL('../app/api/public-media/[id]/route.ts',import.meta.url),'utf8');
 assert.match(s,/request\.headers\.has\('range'\)/);
 assert.match(s,/\.from\('media_public_assets'\)\.select\('id,url'\)/);
 assert.match(s,/if\(!data\)return missing\(\)/);
 assert.match(s,/export const HEAD=serve/);
});
