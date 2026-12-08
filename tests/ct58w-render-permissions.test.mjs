import test from 'node:test';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';const f=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
test('global discovery reuses only verified request-local grants with isolated result sets',()=>{
 const s=f('lib/permissions/render-global.ts');
 assert.match(s,/readRenderGlobalGrants=cache\(async\(\)=>resolveGlobalStaffPermissionsOnServer\(CAPABILITY_KEYS\)\)/);
 assert.match(s,/return new Set\(keys.filter\(key=>key!=='reader.personal'&&grants.has\(key\)\)\)/);
 assert.doesNotMatch(s,/new Map|unstable_cache|localStorage|service_role/);
 const m=f('lib/services/comment-moderation.ts');
 assert.match(m,/const g=await resolveRenderGlobalStaffPermissions/);
 assert.match(m,/await resolveGlobalStaffPermissionsOnServer\(\['newsroom.access'\]\)/);
 assert.match(m,/resolveStoryStaffPermissionsOnServer\(String\(story.id\),keys\)/);
 const r=f('lib/services/comment-reports.ts');
 assert.doesNotMatch(r,/resolveRenderGlobalStaffPermissions/);
 assert.match(r,/staff_resolve_comment_report/);
});
test('report and comment render remain gated and report details independently verified',()=>{
 for(const name of ['reports','comments']){
 const s=f('app/newsroom/(shell)/'+name+'/page.tsx');
 assert.match(s,/if\(!user\)redirect/);assert.match(s,/if\(!allowed\)notFound/);
 assert.ok(s.indexOf('if(!allowed)notFound()')<s.indexOf('const dataStarted='));
 assert.match(s,/gateMs:gateReady-started/);
 }
 const r=f('app/newsroom/(shell)/reports/page.tsx');
 assert.match(r,/Promise.all\(\[readReportQueue\(status,storyId,page\),id\?readReportDetail\(id\):Promise.resolve\(null\)\]\)/);
 assert.match(r,/if\(detail&&storyId&&detail.report.storyId!==storyId\)notFound/);
});