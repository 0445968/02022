import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {EMPTY_PREVIEW_BOOKMARKS,readPreviewBookmarks,changePreviewBookmark} from '../lib/permissions/preview-bookmarks.ts';
const f=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
test('preview bookmark create, reload, edit and delete keep personal scope',()=>{
 const c={id:'12345678-1234-4123-8123-123456789abc',name:'Example',url:'https://example.com',logo:null,scope:'personal',revision:0,action:'create'};
 const created=changePreviewBookmark(EMPTY_PREVIEW_BOOKMARKS,c);
 assert.equal(created.items.length,1);assert.equal(created.items[0].revision,1);
 const restored=readPreviewBookmarks(JSON.stringify(created));
 const edited=changePreviewBookmark(restored,{...restored.items[0],name:'Updated',action:'update'});
 assert.equal(edited.items[0].revision,2);
 assert.equal(changePreviewBookmark(edited,{...edited.items[0],action:'delete'}).items.length,0);
 assert.throws(()=>changePreviewBookmark(EMPTY_PREVIEW_BOOKMARKS,{...c,scope:'shared'}));
 assert.throws(()=>changePreviewBookmark(EMPTY_PREVIEW_BOOKMARKS,{...c,url:'javascript:alert(1)'}));
});
test('top menus use own trigger and bookmark fallback is exact review owner only',()=>{
 const top=f('components/editorial/newsroom-top-bar.tsx'),layout=f('app/newsroom/(shell)/layout.tsx'),rail=f('components/editorial/newsroom-sidebar.tsx'),editor=f('components/editorial/quick-links/QuickLinkEditor.tsx');
 assert.doesNotMatch(top,/<Popover.Anchor/);assert.match(top,/ct-newsroom-search-input/);
 assert.match(layout,/!quickLinks&&dashboardReviewDemo/);assert.match(layout,/roles.some\(r=>r.key==='owner'\)/);
 assert.match(rail,/Quick Access Rail/);assert.match(rail,/Navigation Sidebar/);assert.match(rail,/ct-review-bookmarks-v1:/);
 assert.match(editor,/if\(previewSave\)/);assert.match(editor,/fetch\('\/api\/newsroom\/quick-links'/);
});
