'use strict';
const assert=require('node:assert/strict');
const {flags,assertHostedRelease,verifyHostedKeys}=require('./pcr-production-hosted-gate.cjs');
const env={...flags,VERCEL:'1',VERCEL_ENV:'production',VERCEL_TARGET_ENV:'production',VERCEL_GIT_COMMIT_REF:'release/pcr-modern-owner-2026-12-08',PCR_MODERN_PRODUCTION_APPROVED:'true',NEXT_PUBLIC_SUPABASE_URL:'https://yqqzohrlhiitctwacdad.supabase.co',NEXT_PUBLIC_SUPABASE_ANON_KEY:'sb_publishable_synthetic',SUPABASE_SERVICE_ROLE_KEY:'sb_secret_synthetic'};
assert.equal(assertHostedRelease({}),false);
assert.equal(assertHostedRelease(env),true);
for(const override of [{VERCEL_ENV:'preview'},{VERCEL_TARGET_ENV:'preview'},{VERCEL_GIT_COMMIT_REF:'main'},{PCR_MODERN_PRODUCTION_APPROVED:'false',PCR_PRODUCTION_BUILD_APPROVED:'true'},{NEXT_PUBLIC_SUPABASE_URL:'https://review.supabase.co'},{DEV_AUTH_BYPASS:'true'},{CT_OWNER_LAUNCH_MODE:'true'},{CT_NEWSLETTER_SEND_ENABLED:'true'},{CT_READER_ACCOUNT_ENABLED:undefined},{CT_MEDIA_PRIVATE_DRAFTS_ENABLED:undefined},{CT_MEDIA_PRIVATE_DRAFTS_ENABLED:'false'},{CT_PODCAST_DISTRIBUTION_ENABLED:'true'},{NEXT_PUBLIC_SUPABASE_ANON_KEY:'sb_secret_bad'},{SUPABASE_SERVICE_ROLE_KEY:'sb_publishable_bad'}])assert.throws(()=>assertHostedRelease({...env,...override}));
assert.equal(assertHostedRelease({...env,CT_UNIFIED_EDITORIAL_DRAFTS_ENABLED:'true'}),true);
assert.throws(()=>assertHostedRelease({...env,CT_UNIFIED_RECORDING_PUBLICATION_ENABLED:'true'}));
let count=1;
const calls=[];
const mock=(origin,key)=>{assert.equal(origin,env.NEXT_PUBLIC_SUPABASE_URL);if(key===env.NEXT_PUBLIC_SUPABASE_ANON_KEY){return {from(t){assert.equal(t,'stories');return {select(c,options){assert.deepEqual(options,{count:"exact"});assert.equal(c,'id');return {eq(k,v){assert.equal(k,'status');assert.equal(v,'published');return {async limit(n){assert.equal(n,1);calls.push('public');return {count,data:count===1?[{id:'synthetic'}]:[],error:null};}};}};}};}}}return {auth:{admin:{async listUsers(p){assert.deepEqual(p,{page:1,perPage:1});calls.push('admin');return {data:{users:[{}]},error:null};}}}};};
(async()=>{await verifyHostedKeys(env,mock);assert.deepEqual(calls,['public','admin']);count=0;await verifyHostedKeys(env,mock);count=undefined;await assert.rejects(()=>verifyHostedKeys(env,mock));await assert.rejects(()=>verifyHostedKeys(env,()=>({from(){throw Error('synthetic provider detail');}})),/read-only public and privileged Auth checks failed/);console.log('PCR production hosted gate regression tests passed');})().catch(e=>{console.error(e.message);process.exitCode=1;});

const release={...env,CT_UNIFIED_EDITORIAL_DRAFTS_ENABLED:'true',CT_UNIFIED_OWNER_RELEASE_ENABLED:'true',CT_UNIFIED_RECORDING_PUBLICATION_ENABLED:'true'};
assert.equal(assertHostedRelease(release),true);
assert.throws(()=>assertHostedRelease({...release,CT_UNIFIED_EDITORIAL_DRAFTS_ENABLED:'false'}));
assert.throws(()=>assertHostedRelease({...release,CT_UNIFIED_RECORDING_PUBLICATION_ENABLED:'false',CT_UNIFIED_STRUCTURED_PUBLICATION_ENABLED:'true',CT_UNIFIED_RECORDING_REVISION_ENABLED:'true'}));

for(const key of ['CT_UNIFIED_VIDEO_DIRECTORY_ENABLED','CT_UNIFIED_PODCAST_DIRECTORY_ENABLED']){
 assert.throws(()=>assertHostedRelease({...env,[key]:'true'}));
 assert.equal(assertHostedRelease({...release,[key]:'true'}),true);
}
