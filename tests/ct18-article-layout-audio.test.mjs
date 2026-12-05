import test from 'node:test';
import assert from 'node:assert/strict';
import {articleLayout,withArticleLayout,withoutArticleLayout,preserveArticleLayout,isArticleLayout} from '../lib/permissions/article-layout.ts';
import {audioFileProblem,validAudioDuration,audioDurationLabel,MAX_AUDIO_BYTES} from '../lib/permissions/article-audio-preflight.ts';
test('layout defaults, round trips through body snapshots and editor changes without losing content',()=>{
 const body={type:'doc',content:[{type:'paragraph',content:[{type:'text',text:'News'}]}]};
 assert.equal(articleLayout(body),'standard');
 for(const k of ['focused','wide']){
  const draft=withArticleLayout(body,k);
  assert.equal(articleLayout(JSON.parse(JSON.stringify(draft))),k);
  assert.deepEqual(withoutArticleLayout(draft),body);
  assert.equal(articleLayout(preserveArticleLayout(draft,{type:'doc',content:[]})),k);
  assert.deepEqual(withArticleLayout(draft,'standard'),body);
 }
 assert.equal(isArticleLayout('javascript:'),false);
 assert.equal(articleLayout({type:'doc',attrs:{articleLayout:'unknown'}}),'standard');
 assert.throws(()=>withArticleLayout(body,'unknown'));
});
test('audio preflight rejects oversized and unsupported files and invalid duration',()=>{
 assert.equal(audioFileProblem({type:'audio/mpeg',size:1024}),null);
 assert.equal(audioFileProblem({type:'audio/mpeg',size:MAX_AUDIO_BYTES+1}),'size');
 assert.equal(audioFileProblem({type:'text/html',size:1024}),'format');
 assert.equal(validAudioDuration(Infinity),false);
 assert.equal(validAudioDuration(0),false);
 assert.equal(validAudioDuration(65.1),true);
 assert.equal(audioDurationLabel(65.1),'1:05');
});
