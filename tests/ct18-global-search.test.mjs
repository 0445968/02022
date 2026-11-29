import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import ts from 'typescript';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const src=read('lib/permissions/newsroom-search-contract.ts').replace(/import \{DRAFT_UUID\} from '\.\/assigned-draft-contract';/,"const DRAFT_UUID=/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;");
const js=ts.transpileModule(src,{compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022}}).outputText;
const {normalizeNewsroomSearch,searchHref,parseSearchGroups}=await import('data:text/javascript;base64,'+Buffer.from(js).toString('base64'));
const id='a1500000-0000-4000-8000-000000000001';
test('global search normalizes unsafe filter grammar and permits bilingual terms',()=>{
 assert.equal(normalizeNewsroomSearch('  San Andrés '),'San Andrés');
 assert.equal(normalizeNewsroomSearch('a,_%()b'),'a b');
 assert.equal(normalizeNewsroomSearch('%_'),null);
 assert.equal(normalizeNewsroomSearch('a\n b'),null);
 assert.equal(normalizeNewsroomSearch('x'.repeat(121)),null);
});
test('search destinations are typed and reject unexpected external paths',()=>{
 const h={kind:'stories',id,title:'Story',href:searchHref('stories',id)};
 assert.equal(parseSearchGroups([{kind:'stories',items:[h],partial:false,unavailable:false}])[0].items[0].href,h.href);
 assert.throws(()=>parseSearchGroups([{kind:'stories',items:[{...h,href:'//evil.invalid'}],partial:false,unavailable:false}]));
 assert.throws(()=>parseSearchGroups([{kind:'stories',items:[{...h,href:'/newsroom/team'}],partial:false,unavailable:false}]));
});
test('shared status polling and search recheck server permission and preserve private cache settings',()=>{
 const s=read('lib/services/newsroom-search.ts'),status=read('app/api/newsroom/status/route.ts'),inbox=read('components/editorial/messages/DirectInbox.tsx');
 assert.match(s,/mayViewWorkspaceStory\(r.id\)/);assert.match(s,/resolveStaffPermissionOnServer\('media.view_all'/);
 assert.match(status,/getWorkspaceAccess/);assert.match(status,/private, no-store/);
 assert.match(inbox,/15000/);assert.match(inbox,/document.visibilityState/);assert.match(inbox,/controller\?\.abort/);
});
