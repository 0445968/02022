import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {syntheticWav,recordingPublishedAt,runRecordingAcceptance} from '../scripts/pcr-unified-recording-acceptance.mjs';
import {mediaSignature,parsePublicStoryVideo} from '../lib/permissions/story-video-release.ts';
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

test('preparation uses distinct PL/pgSQL source record and qualified projected original',()=>{
 const sql=readFileSync(new URL('../supabase/staged/unified_recording_preparation_consistency.sql',import.meta.url),'utf8');
 assert.match(sql,/source_original newsroom_private.multimedia_originals%rowtype/);
 assert.match(sql,/sourcePath',src_media.path/);
 assert.match(sql,/join newsroom_private.multimedia_originals src_media on src_media.id=f.source_id/);
 assert.doesNotMatch(sql,/#variable_conflict|grant usage|grant select/i);
 assert.match(sql,/fmt in \('video','short'\) and source_original.mime in \('video\/mp4','video\/webm'\)/);
 assert.match(sql,/fmt='audio' and source_original.mime in \('audio\/mpeg','audio\/wav','audio\/x-wav','audio\/mp4'\)/);
 assert.ok(sql.includes("fmt='audio' or not exists"));
});
test('public manifest rejects mismatched primary format in both directions',()=>{
 const storyId='00000000-0000-4000-8000-000000000001',releaseId='00000000-0000-4000-8000-000000000002',path=storyId+'/'+releaseId+'/';
 const cover={role:'cover',path:path+'cover.jpg',mime:'image/jpeg'},video={role:'primary',path:path+'video.webm',mime:'video/webm'},audio={role:'primary',path:path+'audio.wav',mime:'audio/wav'};
 const base={storyId,releaseId,language:'en'};
 assert.equal(parsePublicStoryVideo({...base,format:'audio',files:[audio,cover]}).format,'audio');
 assert.equal(parsePublicStoryVideo({...base,format:'video',files:[video,cover]}).format,'video');
 assert.throws(()=>parsePublicStoryVideo({...base,format:'audio',files:[video,cover]}),/format/);
 for(const format of ['video','short'])assert.throws(()=>parsePublicStoryVideo({...base,format,files:[audio,cover]}),/format/);
});

test('recording publication time is passed as a psql command argument, with nonempty timestamp',()=>{
 const id='00000000-0000-4000-8000-000000000001',time='2026-12-18 11:00:00.123456+00';
 const calls=[];
 const uuid=value=>{assert.equal(value,id);return "'"+id+"'::uuid";};
 const sql=(...args)=>{calls.push(args);return time;};
 assert.equal(recordingPublishedAt(sql,uuid,id),time);
 assert.equal(calls.length,1);assert.equal(calls[0].length,2);
 assert.deepEqual(calls[0][1],['-Atc',"select published_at::text from public.stories where id='"+id+"'::uuid"]);
 assert.throws(()=>recordingPublishedAt(()=>'',uuid,id),/missing or invalid/);
 const source=readFileSync(new URL('../scripts/pcr-unified-recording-acceptance.mjs',import.meta.url),'utf8');
 assert.doesNotMatch(source,/\['-Atc'\],/);
 assert.equal((source.match(/recordingPublishedAt\(sql,uuid,first.id\)/g)??[]).length,2);
});
