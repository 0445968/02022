import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {transcriptSeconds,validRecordingSeek,recordingSeekSupported} from '../lib/permissions/transcript-timecode.ts';
test('valid elapsed transcript labels map to fractional playback seconds',()=>{
 for(const [label,seconds] of [['0:00',0],['2:05',125],[' 1:03:05 ',3785],['00:00:01.250',1.25],['120:45',7245]])assert.equal(transcriptSeconds(label),seconds);
});
test('ambiguous, invalid, range, negative and prose time labels are not interactive',()=>{
 for(const label of ['1:2','0:60','1:60:00','1:2:00','-1:00','00:00–00:10','12pm','Opening remarks','1:00:00.9999',null])assert.equal(transcriptSeconds(label),null);
});
test('never silently clamp timecodes beyond the actual duration',()=>{
 assert.equal(validRecordingSeek(4,5),true);assert.equal(validRecordingSeek(5,5),true);
 assert.equal(validRecordingSeek(6,5),false);assert.equal(validRecordingSeek(-1,5),false);
 assert.equal(validRecordingSeek(2,Infinity),true);assert.equal(validRecordingSeek(NaN,5),false);
 assert.equal(recordingSeekSupported(2,Infinity,[]),false);assert.equal(recordingSeekSupported(2,Infinity,[[0,4]]),true);
 assert.equal(recordingSeekSupported(8,Infinity,[[0,4]]),false);assert.equal(recordingSeekSupported(4,5,[]),true);
});
test('scope makes only public recording articles interactive and uses existing release signing path',()=>{
 const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
 const a=read('components/editorial/article/ArticleView.tsx'),b=read('components/editorial/article/EditorialBlocksView.tsx'),c=read('components/editorial/article/StoryVideoPlayer.tsx'),d=read('components/editorial/article/RecordingSeekContext.tsx');
 assert.match(a,/const video=!isPreview&&story\.accessLevel==='public'/);assert.match(a,/return video\?<RecordingSeekProvider/);
 assert.match(b,/<TranscriptTimestamp label=\{x.fields.time\}/);
 assert.match(d,/seconds===null\|\|!control\?\.available/);
 assert.match(c,/fresh\.releaseId!==release\.releaseId/);assert.match(c,/else if\(!lock.current\)void play\(\)/);
 assert.match(c,/onLoadedMetadata=\{applySeek\}/);assert.match(c,/el\.currentTime=seconds/);
});
