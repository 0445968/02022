import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {moveQuickLink,parseQuickLinkMutation,safeQuickLogo,QUICK_LOGO_INPUT_LIMIT,QUICK_LOGO_DATA_LIMIT} from '../lib/permissions/quick-links.ts';
import {EMPTY_PREVIEW_BOOKMARKS,changePreviewBookmark,readPreviewBookmarks} from '../lib/permissions/preview-bookmarks.ts';
const ids=[1,2,3].map(n=>'12345678-1234-4123-8123-123456789ab'+n);
const create=id=>({action:'create',id,name:id,url:'https://example.com',logo:null,scope:'personal',revision:0});
test('drag and arrow moves persist order across reload and retain revision guards',()=>{
 const initial=ids.reduce((d,id)=>changePreviewBookmark(d,create(id)),EMPTY_PREVIEW_BOOKMARKS);
 const cmd=moveQuickLink(initial,ids[2],ids[0]);assert.ok(cmd);
 const changed=changePreviewBookmark(initial,cmd);assert.deepEqual(changed.items.map(i=>i.id),[ids[2],ids[0],ids[1]]);
 assert.deepEqual(readPreviewBookmarks(JSON.stringify(changed)),changed);assert.ok(changed.items.every(i=>i.revision===2));
 assert.throws(()=>changePreviewBookmark(changed,cmd));assert.throws(()=>changePreviewBookmark(initial,{...cmd,items:cmd.items.slice(0,2)}));assert.throws(()=>parseQuickLinkMutation({...cmd,items:[cmd.items[0],cmd.items[0]]}));
 assert.equal(moveQuickLink({...initial,items:[{...initial.items[0],scope:'shared'},...initial.items.slice(1)]},ids[0],ids[1]),null);
});
test('larger upload and stored PNG bounds',()=>{assert.equal(QUICK_LOGO_INPUT_LIMIT,5*1024*1024);assert.equal(QUICK_LOGO_DATA_LIMIT,100000);assert.ok(safeQuickLogo('data:image/png;base64,iVBORw0KGgo'+'A'.repeat(30000)));assert.equal(safeQuickLogo('data:image/png;base64,iVBORw0KGgo'+'A'.repeat(100000)),false);});
test('server order uses a complete scope, shared permission, transaction lock and revision checks',()=>{
 const sql=readFileSync(new URL('../supabase/staged/ct18_quick_links.sql',import.meta.url),'utf8');
 assert.match(sql,/sort_order,created_at,id/);assert.match(sql,/staff_reorder_quick_links/);assert.match(sql,/pg_advisory_xact_lock\(202611,2302\)/);assert.match(sql,/owner_id is not distinct from target/);assert.match(sql,/revision=q.revision\+1/);assert.match(sql,/length\(logo\)<=100000/);
 const editor=readFileSync(new URL('../components/editorial/quick-links/QuickLinkEditor.tsx',import.meta.url),'utf8');assert.match(editor,/onDragStart=/);assert.match(editor,/onDrop=/);assert.match(editor,/Move up:/);assert.match(editor,/ctx.drawImage/);assert.match(editor,/bitmap.close\(\)/);
});
