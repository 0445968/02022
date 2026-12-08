import test from 'node:test';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';const f=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
test('team initial directory remains live authorized and first client fetch is skipped only with initial data',()=>{
 const page=f('app/newsroom/(shell)/team/page.tsx'),manager=f('components/editorial/team/StaffTeamManager.tsx'),dir=f('lib/services/staff-team-directory.ts');
 assert.ok(page.indexOf('if(!access.allowed)redirect')<page.indexOf('readStaffTeamDirectory(access).catch'));
 assert.match(manager,/useState<TeamDirectory\|null>\(initialDirectory\)/);assert.match(manager,/if\(hydratedQuery.current===refresh\)return/);assert.match(manager,/if\(!result.ok\)\{if\(!signal\?\.aborted\)setData\(null\)/);
 assert.match(dir,/const fresh=await getStaffTeamAccess\(\)/);assert.match(dir,/fresh.userId!==access.userId/);
});
test('notification and profile initial sections stream without caching privileged data',()=>{
 const n=f('app/newsroom/(shell)/notifications/page.tsx'),p=f('app/newsroom/(shell)/profile/page.tsx');
 assert.ok(n.indexOf('if(!access.allowed)notFound')<n.indexOf('<NotificationSources'));
 assert.match(n,/const totalsRequest=newsroomUnreadCounts\(\)/);assert.match(n,/reviewPerformanceMark\('notifications'/);
 assert.match(p,/<ProfileByline request=\{bylineRequest\}/);assert.match(p,/if\(scoped&&!access\?\.allowed\)redirect/);
 const s=f('components/editorial/newsroom-sidebar.tsx');for(const line of s.split('\n').filter(l=>l.startsWith('const REVIEW_')&&l.includes('PREFETCH=new Set')))assert.doesNotMatch(line,/\/newsroom\/(?:team|profile|page-editor|notifications)/);
});