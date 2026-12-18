import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {syntheticWav,runRecordingAcceptance} from '../scripts/pcr-unified-recording-acceptance.mjs';
import {mediaSignature} from '../lib/permissions/story-video-release.ts';
test('synthetic recording fixture is a real PCM WAV with consistent header and samples',()=>{
 const bytes=syntheticWav();
 assert.ok(mediaSignature('audio/wav',bytes));
 assert.equal(bytes.readUInt32LE(4),bytes.length-8);
 assert.equal(bytes.readUInt16LE(20),1);assert.equal(bytes.readUInt16LE(22),1);
 assert.equal(bytes.readUInt32LE(24),8000);assert.equal(bytes.readUInt32LE(28),16000);
 assert.equal(bytes.readUInt16LE(34),16);assert.equal(bytes.readUInt32LE(40),16000);
 assert.equal(bytes.length,16044);assert.ok(bytes.subarray(44).some(b=>b!==0));
});
test('recording integration rejects non-CI and non-loopback before touching clients',async()=>{
 const saved={CI:process.env.CI,PCR_UNIFIED_HISTORICAL_ACCEPTANCE:process.env.PCR_UNIFIED_HISTORICAL_ACCEPTANCE};
 try{
  delete process.env.CI;await assert.rejects(runRecordingAcceptance({}),/Expected values/);
  process.env.CI='true';process.env.PCR_UNIFIED_HISTORICAL_ACCEPTANCE='yes';
  await assert.rejects(runRecordingAcceptance({appOrigin:'http://localhost:3016',apiOrigin:'https://example.test'}),/regular expression/);
  await assert.rejects(runRecordingAcceptance({appOrigin:'https://example.test',apiOrigin:'http://127.0.0.1:54321'}),/Expected values/);
 }finally{for(const [key,v] of Object.entries(saved)){if(v===undefined)delete process.env[key];else process.env[key]=v;}}
});

test('recording RPC boundary correction prebinds only three existing helpers without exposing the private schema',()=>{
 const sql=readFileSync(new URL('../supabase/staged/unified_recording_rpc_boundaries.sql',import.meta.url),'utf8');
 assert.equal((sql.match(/create or replace function public\./g)??[]).length,3);
 for(const helper of ['read_story_video(p_story)','read_story_recording_context(p_story)','prepare_story_video(p_story,p_rights)'])assert.ok(sql.includes('return newsroom_private.'+helper));
 assert.equal((sql.match(/security invoker set search_path=''/g)??[]).length,3);
 assert.doesNotMatch(sql,/grant (?:usage|select|all)|security definer|alter table|create policy/i);
 assert.match(sql,/grant execute on function public.staff_prepare_story_video\(uuid,boolean\) to authenticated;/);
 assert.match(sql,/grant execute on function public.read_public_story_video\(uuid\),public.read_public_story_recording_context\(uuid\) to anon,authenticated;/);
});
