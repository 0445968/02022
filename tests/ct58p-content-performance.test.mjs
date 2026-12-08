import test from 'node:test';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';
const f=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
test('core access is independent of optional navigation discovery and resource checks remain',()=>{
 const s=f('lib/services/newsroom-workspace.ts'),core=s.split('export const getWorkspaceCoreAccess=')[1].split('export const getWorkspaceAccess=')[0];
 assert.match(core,/resolveGlobalStaffPermissionsOnServer\(WORKSPACE_CAPABILITIES\)/);assert.doesNotMatch(core,/canEnter|canStartWriterDraft\(/);
 assert.match(s,/const access=\{\.\.\.core,nav:\[\.\.\.core.nav\]\}/);
 assert.match(s,/requireWorkspacePage[\s\S]*?await getWorkspaceCoreAccess\(\);[\s\S]*?if\(!access.allowed\|\|!access\[key\]\)redirect/);
 assert.match(s,/resolveStoryStaffPermissionsOnServer\(storyId,/);
 for(const p of ['app/newsroom/(shell)/stories/page.tsx','app/newsroom/(shell)/media/page.tsx','app/account/layout.tsx','lib/services/dashboard-metrics.ts'])assert.match(f(p),/getWorkspaceCoreAccess\(\)/);
 assert.match(f('app/newsroom/(shell)/layout.tsx'),/getWorkspaceAccess\(\)/);
});
test('render owner data reuse and streamed widget boundary do not replace identity checks',()=>{
 const d=f('lib/services/newsroom-dashboard.ts');assert.match(d,/readRenderOwnerDashboard=cache\(readOwnerDashboard\)/);assert.match(d,/fresh\?\.id!==user.id/);assert.match(f('app/newsroom/(shell)/page.tsx'),/<Suspense fallback=/);assert.match(f('next.config.js'),/reviewNavigationExperiment \? \{experimental:\{staleTimes:\{dynamic:0,static:120\}/);
});