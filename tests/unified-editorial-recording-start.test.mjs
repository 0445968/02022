import test from 'node:test';
import assert from 'node:assert/strict';
import {acceptsRecording} from '../lib/permissions/story-recording-start.ts';
import {presetFor,withEditorialSpec} from '../lib/permissions/editorial-formats.ts';
import {withEditorialMedia,editorialMedia} from '../lib/permissions/editorial-media.ts';
test('Library sources match the editor upload restrictions',()=>{
 for(const fmt of ['video','short','audio'])assert.ok(acceptsRecording(fmt,'video/mp4'));
 assert.ok(acceptsRecording('audio','audio/mpeg'));
 for(const [fmt,mime] of [['video','audio/mpeg'],['audio','application/pdf'],['short','video/bogus'],['written','video/mp4']])assert.equal(acceptsRecording(fmt,mime),false);
});
test('episode starts with a private source and no assumed cover',()=>{
 const primary='00000000-0000-4000-8000-000000000001';
 const spec=presetFor('podcast_audio');
 assert.equal(spec.treatment,'episode');
 assert.deepEqual({...editorialMedia(withEditorialMedia(withEditorialSpec({type:'doc',content:[]},spec),{primary}))},{primary});
});
