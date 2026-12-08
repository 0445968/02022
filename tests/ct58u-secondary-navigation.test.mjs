import test from 'node:test';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';
const f=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
test('authorized secondary landing pages use the same eager prefetch as the proven four in owner review',()=>{
 const s=f('components/editorial/newsroom-sidebar.tsx');
 const list=s.match(/const REVIEW_SECONDARY_PREFETCH=new Set\((\[[^\n]+\])\);/)[1];
 const paths=[...list.matchAll(/'([^']+)'/g)].map(x=>x[1]);
 assert.deepEqual(paths,['/newsroom/assignments','/newsroom/comments','/newsroom/polls','/newsroom/schedule','/newsroom/reviews','/newsroom/reports','/newsroom/ads','/newsroom/help']);
 assert.match(s,/prefetch=\{reviewNavigationExperiment&&\(REVIEW_FULL_PREFETCH.has\(item.href\)\|\|REVIEW_SECONDARY_PREFETCH.has\(item.href\)\|\|item.href==='\/newsroom\/profile'\|\|reviewVersionedEditorPrefetch&&item.href==='\/newsroom\/page-editor'\)\?true:undefined\}/);
 assert.match(s,/scopedNav\?scopedNav.map\(key=>NAV.find/);
 assert.doesNotMatch(s,/reviewWarmup|reviewVisited|router\.prefetch/);
});
test('fresh administrative pages keep gates before privileged reads',()=>{
 const team=f('app/newsroom/(shell)/team/page.tsx'),editor=f('app/newsroom/(shell)/page-editor/page.tsx'),profile=f('app/newsroom/(shell)/profile/page.tsx');
 assert.ok(team.indexOf("if(!access.allowed)redirect")<team.indexOf('const [locale,canPrivacy,controls'));
 assert.ok(editor.indexOf("requireWorkspacePage('fullHomepage')")<editor.indexOf('getHomepageSlots(),'));
 assert.match(profile,/if\(scoped&&!access\?\.allowed\)redirect/);
 assert.match(f('app/newsroom/(shell)/assignments/page.tsx'),/const \[locale,initial\]=await Promise.all\(\[newsroomLocale\(user\),readRenderWorkAssignmentPage\(mode\)\]\)/);
});