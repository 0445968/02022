import test from 'node:test';
import assert from 'node:assert/strict';
import {shortExtension,shortAssetPath,canPublishShort,shortPublicationIssues,SHORT_VIDEO_LIMIT,SHORT_COVER_LIMIT} from '../lib/permissions/video-shorts-contract.ts';
import {storyDashboardView} from '../lib/permissions/story-dashboard-contract.ts';
test('Shorts tab requires access',()=>{assert.equal(storyDashboardView('shorts',true,false),'list');assert.equal(storyDashboardView('shorts',false,true),'shorts');});
test('asset type and limits',()=>{assert.equal(shortExtension('video/mp4','video',SHORT_VIDEO_LIMIT),'mp4');assert.equal(shortExtension('video/mp4','video',SHORT_VIDEO_LIMIT+1),null);assert.equal(shortExtension('image/svg+xml','cover',100),null);assert.equal(shortExtension('image/jpeg','cover',SHORT_COVER_LIMIT),'jpg');assert.equal(shortExtension('image/jpeg','cover',0),null);});
test('only immutable per-short paths',()=>{const id='00000000-0000-4000-8000-000000000001',n='00000000-0000-4000-8000-000000000002';assert.equal(shortAssetPath(id,'cover',n,'jpg'),id+'/cover-'+n+'.jpg');assert.throws(()=>shortAssetPath(id,'video','../bad','mp4'));assert.throws(()=>shortAssetPath(id,'cover',n,'mp4'));});
test('publication requires title, video and cover without extra confirmation',()=>{const row={title:'Title',video_path:'v',cover_path:'c'};assert.equal(canPublishShort(row),true);assert.deepEqual(shortPublicationIssues({title:' ',video_path:null,cover_path:null}),{title:true,video:true,cover:true});assert.equal(canPublishShort({...row,cover_path:null}),false);});

import {parseShortDisplayPosition} from '../lib/permissions/video-shorts-contract.ts';
test('explicit homepage positions are bounded or automatic',()=>{assert.equal(parseShortDisplayPosition(''),null);assert.equal(parseShortDisplayPosition('1'),1);assert.equal(parseShortDisplayPosition('999'),999);for(const value of ['0','1000','1.5','-1','a'])assert.throws(()=>parseShortDisplayPosition(value));});
