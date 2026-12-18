import test from 'node:test';
import assert from 'node:assert/strict';
import {assertForwardCatalog,POST_CUTOVER,CANDIDATE,verifyCandidate,verifyExtension,EXTENSION,verifyFeedExtension,FEED_EXTENSION,verifyRpcExtension,RPC_EXTENSION,verifyPreparationExtension,PREPARATION_EXTENSION,applyUnifiedSyntheticSchema} from '../scripts/pcr-unified-local-schema.mjs';
import {readFileSync,readdirSync} from 'node:fs';

const manifest=readFileSync('docs/clear-talks/CT15_FORWARD_MIGRATION_MANIFEST.md','utf8');
const forward=[...manifest.matchAll(/^\d+\. \x60(supabase\/migrations\/20(?:2611|2612)[^\x60]+\.sql)\x60(?: —.*)?$/gm)].map(m=>m[1]);
const actual=readdirSync('supabase/migrations').filter(x=>/^20(?:2611|2612).*\.sql$/.test(x)).sort().map(x=>'supabase/migrations/'+x);
test('exact 60 legacy and 13 post-cutover inventory',()=>{
 assert.equal(POST_CUTOVER.length,13);
 assertForwardCatalog(forward,actual,true);
 assertForwardCatalog(forward,forward,false);
 assert.throws(()=>assertForwardCatalog(forward,actual,false));
 assert.throws(()=>assertForwardCatalog(forward,actual.slice(1),true));
 assert.throws(()=>assertForwardCatalog(forward,[...actual,'supabase/migrations/20261219999999_unknown.sql'],true));
});
test('all ten candidate digests match verified receipt and reject drift',()=>{
 assert.equal(CANDIDATE.length,10);
 verifyCandidate();
 assert.throws(()=>verifyCandidate(path=>Buffer.concat([readFileSync(path),Buffer.from('changed')])),/digest drift/);
});
test('separately staged Shorts digest validates without changing the ten-file receipt',()=>{assert.equal(CANDIDATE.length,10);assert.equal(EXTENSION[0],'supabase/staged/unified_homepage_shorts_playlist.sql');verifyExtension();assert.throws(()=>verifyExtension(()=>Buffer.from('changed')),/extension digest drift/);});
test('local schema application refuses execution without explicit isolated CI flag',()=>{
 const previous=process.env.PCR_UNIFIED_HISTORICAL_ACCEPTANCE;
 process.env.PCR_UNIFIED_HISTORICAL_ACCEPTANCE='no';
 try{
  let applied=0;
  assert.throws(()=>applyUnifiedSyntheticSchema({apply:()=>applied++,check:()=>{},fingerprint:()=>''}));
  assert.equal(applied,0);
 }finally{if(previous===undefined)delete process.env.PCR_UNIFIED_HISTORICAL_ACCEPTANCE;else process.env.PCR_UNIFIED_HISTORICAL_ACCEPTANCE=previous;}
});

test('feed extension is independently pinned and refuses digest drift before any apply',()=>{
 assert.equal(CANDIDATE.length,10);assert.notEqual(FEED_EXTENSION[0],EXTENSION[0]);
 verifyFeedExtension();assert.throws(()=>verifyFeedExtension(()=>Buffer.from('changed')),/feed extension digest drift/);
 const old=Object.fromEntries(['CI','PCR_MODERN_OWNER_ACCEPTANCE','PCR_UNIFIED_HISTORICAL_ACCEPTANCE'].map(key=>[key,process.env[key]]));
 try{
  Object.assign(process.env,{CI:'true',PCR_MODERN_OWNER_ACCEPTANCE:'yes',PCR_UNIFIED_HISTORICAL_ACCEPTANCE:'yes'});
  let applied=0;assert.throws(()=>applyUnifiedSyntheticSchema({apply:()=>applied++,check:()=>{},fingerprint:()=>'',read:path=>path===FEED_EXTENSION[0]?Buffer.from('changed'):readFileSync(path)}),/feed extension digest drift/);
  assert.equal(applied,0);
 }finally{for(const [key,value] of Object.entries(old))if(value===undefined)delete process.env[key];else process.env[key]=value;}
});

test('recording RPC boundary extension is independently pinned and rejects drift before any SQL',()=>{
 assert.equal(CANDIDATE.length,10);assert.ok(![EXTENSION[0],FEED_EXTENSION[0]].includes(RPC_EXTENSION[0]));
 verifyRpcExtension();assert.throws(()=>verifyRpcExtension(()=>Buffer.from('changed')),/recording RPC extension digest drift/);
 const old=Object.fromEntries(['CI','PCR_MODERN_OWNER_ACCEPTANCE','PCR_UNIFIED_HISTORICAL_ACCEPTANCE'].map(key=>[key,process.env[key]]));
 try{
  Object.assign(process.env,{CI:'true',PCR_MODERN_OWNER_ACCEPTANCE:'yes',PCR_UNIFIED_HISTORICAL_ACCEPTANCE:'yes'});
  let applied=0;assert.throws(()=>applyUnifiedSyntheticSchema({apply:()=>applied++,check:()=>{},fingerprint:()=>'',read:path=>path===RPC_EXTENSION[0]?Buffer.from('changed'):readFileSync(path)}),/recording RPC extension digest drift/);
  assert.equal(applied,0);
 }finally{for(const [key,value] of Object.entries(old))if(value===undefined)delete process.env[key];else process.env[key]=value;}
});

test('preparation fix is independently pinned and rejects drift before applying anything',()=>{
 assert.equal(CANDIDATE.length,10);
 assert.ok(![EXTENSION[0],FEED_EXTENSION[0],RPC_EXTENSION[0]].includes(PREPARATION_EXTENSION[0]));
 verifyPreparationExtension();assert.throws(()=>verifyPreparationExtension(()=>Buffer.from('changed')),/preparation extension digest drift/);
 const old=Object.fromEntries(['CI','PCR_MODERN_OWNER_ACCEPTANCE','PCR_UNIFIED_HISTORICAL_ACCEPTANCE'].map(key=>[key,process.env[key]]));
 try{
  Object.assign(process.env,{CI:'true',PCR_MODERN_OWNER_ACCEPTANCE:'yes',PCR_UNIFIED_HISTORICAL_ACCEPTANCE:'yes'});
  let applied=0;assert.throws(()=>applyUnifiedSyntheticSchema({apply:()=>applied++,check:()=>{},fingerprint:()=>'',read:path=>path===PREPARATION_EXTENSION[0]?Buffer.from('changed'):readFileSync(path)}),/preparation extension digest drift/);
  assert.equal(applied,0);
 }finally{for(const [key,value] of Object.entries(old))if(value===undefined)delete process.env[key];else process.env[key]=value;}
});
