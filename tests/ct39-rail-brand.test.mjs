import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const f=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
test('rail bookmarks are compact 32px squares with edge-to-edge logos and matching controls',()=>{
 const sidebar=f('components/editorial/newsroom-sidebar.tsx'),add=f('components/editorial/quick-links/QuickLinkAdd.tsx');
 for(const [source,marker] of [[sidebar,'data-rail-bookmark'],[sidebar,'data-rail-bookmark-overflow'],[add,'data-rail-bookmark-add']]){
  const classes=source.match(new RegExp(marker+' className="([^"]+)"'))?.[1]??'';
  assert.ok(classes.includes('h-8 w-8'));assert.ok(classes.includes('rounded-[4px]'));assert.ok(classes.includes('focus-visible:ring-2'));
 }
 assert.match(sidebar,/width=\{32\} height=\{32\} className="h-full w-full object-cover"/);
 const tile=sidebar.match(/data-rail-bookmark className="([^"]+)"/)?.[1]??"";
 assert.doesNotMatch(tile,/(?:^|\s)(?:p[xytrblse]?-[^\s]+|border(?:-[^\s]+)?)(?:\s|$)/);
 assert.match(sidebar,/target="_blank" rel="noopener noreferrer"/);
});
test('newsroom brand artwork is reduced without reducing its clickable target',()=>{
 const source=f('components/editorial/newsroom-top-bar.tsx');
 assert.match(source,/aria-label=\{BRAND_NAME\} className="inline-flex h-10 w-10 shrink-0 items-center justify-center[^"]*"><Image data-newsroom-brand-icon/);
 assert.match(source,/width=\{32\} height=\{32\} priority className="h-8 w-8 object-contain"/);
});
