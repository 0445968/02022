import test from 'node:test';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';const f=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
test('batch permission lookup remains actor-bound with exact live resource scope and full editor gate',()=>{
 const b=f('lib/permissions/server.ts').split('export async function resolveRenderStoryPermissionBatch')[1];
 for(const s of ['storyIds.length>25','client.auth.getUser()',".eq('auth_user_id',user.id)",'staff_role_capabilities',".eq('story_id',storyId)",".eq('status','active').limit(1)",'resolveEffectivePermission','fresh?.id!==user.id'])assert.ok(b.includes(s),s);
 const m=f('components/editorial/dashboard/MyStories.tsx');assert.match(m,/access.allowed&&access.fullEditor&&editorKeys.every/);assert.match(m,/grants.get\(story.id\)\?\.has\('story.view_all'\)/);
});
test('dashboard widgets stream independently and assignment details reuse only authorized rows',()=>{
 const w=f('components/editorial/dashboard/DashboardDesignWidgets.tsx');assert.match(w,/async function CommentsWidget/);assert.match(w,/await queueRequest/);assert.ok((w.match(/<Suspense fallback=/g)??[]).length>=5);
 const s=f('components/editorial/dashboard/WorkAssignmentSummary.tsx');assert.match(s,/already.get\(row.id\)\?\?\(await readWorkAssignments\(chosen,0,row.id\)\)/);
});
test('aggregate cache bounded and gated, no global private page cache',()=>{
 const a=f('lib/services/newsroom-analytics.ts');assert.match(a,/aggregateCache.size>=32/);assert.match(a,/expires:Date.now\(\)\+30000/);assert.match(a,/!await readOwnerDashboard\('team'\)/);assert.match(a,/getPublishedStoryBySlug/);assert.match(f('next.config.js'),/reviewNavigationExperiment \? \{experimental:\{staleTimes:\{dynamic:0,static:120\}/);
});