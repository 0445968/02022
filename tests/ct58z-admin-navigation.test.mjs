import test from 'node:test';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';const f=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
test('own settings and versioned editor prefetch only in verified owner review, never legacy editor',()=>{
 const s=f('components/editorial/newsroom-sidebar.tsx'),l=f('app/newsroom/(shell)/layout.tsx');
 assert.match(s,/reviewNavigationExperiment&&\(/);
 assert.match(s,/item.href==='\/newsroom\/profile'\|\|reviewVersionedEditorPrefetch&&item.href==='\/newsroom\/page-editor'/);
 assert.match(l,/reviewVersionedEditorPrefetch=\{!!scoped\?\.fullHomepage&&homepageHistoryEnabled\(\)\}/);
 assert.match(l,/reviewNavigationExperiment=\{!!scoped\?\.allowed&&dashboardReviewDemo/);
 assert.match(s,/changedLayout.current=false;\s*router.refresh\(\)/);
 assert.match(f('components/editorial/page-editor/front-page/FrontPageController.tsx'),/versionRef.current=state.revision;window.dispatchEvent\(new Event\('ct-review-layout-saved'\)\)/);
 assert.match(f('components/editorial/team/StaffOnboardingForm.tsx'),/router.refresh\(\)/);
});
test('editor independent reads overlap after gate but before mounting; notifications stay live',()=>{
 const p=f('app/newsroom/(shell)/page-editor/page.tsx'),n=f('app/newsroom/(shell)/notifications/page.tsx');
 assert.ok(p.indexOf("requireWorkspacePage('fullHomepage')")<p.indexOf('const versionRequest='));
 assert.ok(p.indexOf('if(versioned?.legacyBlocked)return')<p.indexOf('<PageEditorClient'));
 assert.match(n,/getWorkspaceCoreAccess\(\)/);assert.match(n,/const access=await getWorkspaceAccess\(\);\s*if\(!access.allowed\)notFound/);
});