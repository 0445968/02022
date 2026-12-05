import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {articleOutline} from '../lib/permissions/article-outline.ts';
const heading=(level,text)=>({type:'heading',attrs:{level},content:[{type:'text',text}]});
const doc=(...content)=>({type:'doc',content});
test('outline uses top-level nonempty H2 and H3, keeps order and distinguishes duplicates',()=>{
 const body=doc(heading(3,'Opening'),{type:'paragraph'},heading(2,'Introducción'),heading(3,'Details'),heading(3,'Details'),heading(2,'  '),heading(4,'Ignored'),heading(2,'Next'),{type:'blockquote',content:[heading(2,'Not top level')]});
 const result=articleOutline(body);
 assert.deepEqual(result.map(x=>[x.index,x.title,x.depth]),[[0,'Opening',0],[2,'Introducción',0],[3,'Details',1],[4,'Details',1],[7,'Next',0]]);
 assert.equal(new Set(result.map(x=>x.id)).size,result.length);
 assert.equal(result[1].id,'article-section-2-introduccion');
 assert.deepEqual(articleOutline(JSON.parse(JSON.stringify(body))),result);
});
test('outline treats headings as plain text and never trusts stored IDs',()=>{
 const result=articleOutline(doc({type:'heading',attrs:{level:2,id:'evil'},content:[{type:'text',text:'<script>',marks:[{type:'bold'}]},{type:'hardBreak'},{type:'text',text:'中文'}]}));
 assert.equal(result[0].title,'<script> 中文');
 assert.match(result[0].id,/^article-section-[a-z0-9-]+$/);
 assert.deepEqual(articleOutline(null),[]);
 assert.deepEqual(articleOutline(doc({type:'paragraph'})),[]);
});
test('editor and public render use shared outline, native links and heading controls',()=>{
 const f=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
 const editor=f('components/editorial/story-editor/StorySectionOutline.tsx'),body=f('components/editorial/article/ArticleBody.tsx'),nav=f('components/editorial/article/ArticleOutline.tsx'),view=f('components/editorial/article/ArticleView.tsx');
 assert.match(editor,/articleOutline\(editor\.getJSON\(\)\)/);
 assert.match(editor,/setHeading\(\{level:2\}\)/);assert.match(editor,/setHeading\(\{level:3\}\)/);
 assert.match(body,/anchors\.get\(index\)/);assert.match(body,/<h[23] id=\{anchor\}/);
 assert.match(nav,/href=\{'#'\+item\.id\}/);assert.match(nav,/aria-current/);
 assert.match(view,/outline\.length>0&&<ArticleOutline/);
});
