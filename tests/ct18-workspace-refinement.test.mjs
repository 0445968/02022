import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const f=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
test('workspace keeps independent sidebar and authorized navigation, bottom account controls and keyboard fallback',()=>{
 const sidebar=f('components/editorial/newsroom-sidebar.tsx'),top=f('components/editorial/newsroom-top-bar.tsx'),shell=f('components/editorial/newsroom-shell.tsx');
 assert.match(sidebar,/min-h-0.*lg:h-full/);assert.match(sidebar,/lg:overflow-y-auto lg:overscroll-contain/);assert.match(shell,/overflow-auto overscroll-contain/);
 assert.match(sidebar,/scopedNav\.map\(key=>NAV\.find\(item=>item\.key===key\)\)/);
 assert.match(sidebar,/aria-expanded=\{!collapsed\}/);assert.match(sidebar,/ct-newsroom-sidebar-v1:/);
 assert.match(sidebar,/id="newsroom-account-menu"/);assert.match(sidebar,/href="\/account\/profile"/);assert.match(sidebar,/SignOutButton/);
 assert.doesNotMatch(sidebar,/dict\.newsroom\.welcome/);
 assert.match(top,/canSearchStories=items\.some/);assert.match(top,/inbox=items\.some/);assert.match(top,/href="\/newsroom\/notifications"/);
});
test('shared toolbar leaves dashboards clear and moves actual Stories controls without cloning',()=>{
 const toolbar=f('components/editorial/newsroom-page-toolbar.tsx'),stories=f('components/editorial/stories-dashboard.tsx');
 assert.match(toolbar,/pathname==='\/newsroom'\|\|pathname==='\/newsroom\/contributor'/);
 assert.match(toolbar,/createPortal\(children,target\)/);assert.match(stories,/<NewsroomToolbarActions>/);assert.match(stories,/onDragStart/);assert.match(stories,/onDrop/);assert.match(stories,/moveColumn\(k,-1\)/);assert.match(stories,/<mark/);
});

test('D10 dashboard keeps the primary grid compact and preserves secondary details',()=>{
 const page=f('app/newsroom/(shell)/page.tsx'),widgets=f('components/editorial/dashboard/DashboardDesignWidgets.tsx'),work=f('components/editorial/dashboard/WorkAssignmentSummary.tsx'),azure=f('components/editorial/dashboard/TranslationUsage.tsx');
 assert.match(page,/data-dashboard-counter-grid/);assert.match(page,/max\(145px,calc\(\(100% - 1\.5rem\) \/ 4\)\)/);assert.doesNotMatch(page,/More dashboard details|<CalendarAlerts|dashboardDesc/);assert.match(page,/<h1 className="sr-only"/);assert.match(page,/recent\.slice/);
 assert.match(widgets,/data-dashboard-widget-grid/);assert.match(widgets,/max\(290px,calc\(\(100% - 1rem\) \/ 3\)\)/);assert.match(widgets,/items-stretch/);assert.match(work,/compact\?unavailable/);assert.match(azure,/Azure usage/);
});
test('inline quick link form stays in the shell and reuses authorized save path',()=>{
 const rail=f('components/editorial/newsroom-sidebar.tsx'),add=f('components/editorial/quick-links/QuickLinkAdd.tsx'),edit=f('components/editorial/quick-links/QuickLinkEditor.tsx'),footer=f('components/editorial/NewsroomFooter.tsx');
 assert.match(rail,/<QuickLinkAdd/);assert.match(add,/showModal\(\)/);assert.match(add,/<QuickLinkEditor/);assert.match(edit,/fetch\('\/api\/newsroom\/quick-links'/);assert.match(edit,/onSaved\?\.\(next\)/);
 assert.match(footer,/getElementById\('newsroom-main'\)/);assert.match(footer,/prefers-reduced-motion/);
});

test('CT19 launch presentation narrows authorized navigation and suppresses deferred work',()=>{
 const policy=f('lib/permissions/workspace-policy.ts'),layout=f('app/newsroom/(shell)/layout.tsx'),dashboard=f('app/newsroom/(shell)/page.tsx');
 assert.match(policy,/return nav\.filter\(key=>essential\.has\(key\)\)/);
 assert.match(layout,/ownerLaunchNavigation\(authorizedNav\)/);
 assert.match(layout,/scoped&&!ownerLaunch\?newsroomUnreadCounts/);
 assert.match(layout,/scoped&&!ownerLaunch&&directMessagesEnabled/);
 assert.match(layout,/!ownerLaunch&&!!scoped&&newsroomSearchEnabled/);
 assert.match(dashboard,/access&&!ownerLaunch&&<Suspense[\s\S]*?<DashboardDesignWidgets/);
 assert.doesNotMatch(dashboard,/More dashboard details/);
});


test('CT20 owner workspace retains content scroll isolation, useful recent stories and authorized shortcuts',()=>{
 const page=f('app/newsroom/(shell)/page.tsx'),shell=f('components/editorial/newsroom-shell.tsx'),sidebar=f('components/editorial/newsroom-sidebar.tsx');
 assert.match(page,/listStories\(\{page:1,perPage:6,sortBy:'updated_desc'\}\)/);
 assert.match(page,/allowed:!access\|\|access\.nav\.includes\('media'\)/);
 assert.match(page,/allowed:!access\|\|access\.nav\.includes\('pageEditor'\)/);
 assert.match(shell,/ownerLaunch=\{ownerLaunch\}/);
 assert.match(sidebar,/!ownerLaunch&&<aside/);
 assert.match(sidebar,/ownerLaunch&&<button type="button" onClick=\{toggle\}/);
});
test('CT20 story list keeps advanced filters discoverable and preserves query and clear behavior',()=>{
 const stories=f('components/editorial/stories-dashboard.tsx');
 assert.match(stories,/aria-controls="story-advanced-filters"/);
 assert.match(stories,/advancedCount>0/);
 assert.match(stories,/new URLSearchParams\(intendedParams.current\)/);
 assert.match(stories,/timer.current=null;intendedParams.current=new URLSearchParams/);
 assert.match(stories,/workspaceMode==='personal'\)\?\{mode:'personal'\}/);
 assert.match(stories,/view==='cards'\?\{view:'cards'\}/);
 assert.match(stories,/updateFilter\('search','',true\)/);
 assert.match(stories,/onDragStart/);
 assert.match(stories,/<mark/);
});
