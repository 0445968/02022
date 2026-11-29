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
