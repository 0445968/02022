import test from 'node:test';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';
const f=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
test('secondary landing pages warm only during the owner review experiment on intent or after a visit',()=>{
 const s=f('components/editorial/newsroom-sidebar.tsx');
 const list=s.match(/const REVIEW_SECONDARY_PREFETCH=new Set\((\[[^\n]+\])\);/)[1];
 const paths=[...list.matchAll(/'([^']+)'/g)].map(x=>x[1]);
 assert.deepEqual(paths,['/newsroom/assignments','/newsroom/comments','/newsroom/polls','/newsroom/schedule','/newsroom/reviews','/newsroom/reports','/newsroom/ads','/newsroom/help']);
 assert.match(s,/!reviewNavigationExperiment\|\|!REVIEW_SECONDARY_PREFETCH.has\(pathname\)/);
 assert.match(s,/REVIEW_SECONDARY_PREFETCH.has\(item.href\)&&reviewVisited.has\(item.href\)/);
 assert.match(s,/onMouseEnter=\{\(\)=>reviewPrefetch\(item.href\)\} onFocus=/);
 assert.match(s,/reviewNavigationExperiment&&REVIEW_SECONDARY_PREFETCH.has\(href\)&&href!==pathname/);
});
test('fresh administrative pages keep gates before privileged reads',()=>{
 const team=f('app/newsroom/(shell)/team/page.tsx'),editor=f('app/newsroom/(shell)/page-editor/page.tsx'),profile=f('app/newsroom/(shell)/profile/page.tsx');
 assert.ok(team.indexOf("if(!access.allowed)redirect")<team.indexOf('const [locale,canPrivacy,controls'));
 assert.ok(editor.indexOf("requireWorkspacePage('fullHomepage')")<editor.indexOf('getHomepageSlots(),'));
 assert.match(profile,/if\(scoped&&!access\?\.allowed\)redirect/);
 assert.match(f('app/newsroom/(shell)/assignments/page.tsx'),/const \[locale,initial\]=await Promise.all\(\[newsroomLocale\(user\),readRenderWorkAssignmentPage\(mode\)\]\)/);
});