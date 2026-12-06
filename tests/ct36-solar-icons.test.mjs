import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const f=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
test('Ads and Page Editor use distinct Solar glyphs and attribution is retained',()=>{
 const nav=f('components/editorial/newsroom-sidebar.tsx'),icons=f('components/icons/solar-icons.tsx');
 assert.match(nav,/key:'ads',icon:Megaphone/);assert.match(nav,/key:'pageEditor',icon:Newspaper/);
 assert.match(icons,/export const Megaphone=solar\(\{"name":"megaphone-linear"/);assert.match(icons,/export const Newspaper=solar\(\{"name":"notebook-linear"/);
 assert.match(f('public/credits/solar-icons.txt'),/CC BY 4.0/);
 assert.match(f('components/layout/footer.tsx'),/credits\/solar-icons.txt/);
});
test('primary shell and dashboard use bundled Solar icons',()=>{
 const files=['components/editorial/newsroom-sidebar.tsx','components/editorial/newsroom-top-bar.tsx','components/editorial/dashboard/WidgetArrow.tsx','components/editorial/dashboard/MyStoryActions.tsx','components/editorial/stories-dashboard.tsx','components/layout/header.tsx','components/editorial/article/ArticleActions.tsx'];
 for(const p of files)assert.match(f(p),/from ['"]@\/components\/icons\/solar-icons['"]/);
 assert.doesNotMatch(f('components/icons/solar-icons.tsx'),/\bfetch\(/);
});
