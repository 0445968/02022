import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
test('article-context comments preview uses only exact public published article and preserves audited moderation',()=>{
 const page=read('app/newsroom/(shell)/comments/page.tsx'),ui=read('components/editorial/comments/CommentsWorkspace.tsx');
 assert.match(page,/article\?\.publicPath\?await getPublishedStoryBySlug/);assert.match(page,/preview\.id===article\.storyId&&preview\.accessLevel==='public'/);assert.doesNotMatch(page,/getStoryForEditing|getStoryBySlugForPreview/);
 assert.match(ui,/xl:grid-cols-\[minmax\(0,1fr\)_minmax\(0,1fr\)\]/);assert.match(ui,/availableCommentActions\(parsed\.comment\)\.includes\(requestedAction\)/);assert.match(ui,/revision:detail\.comment\.revision,action,reason/);assert.match(ui,/!confirm\|\|!availableCommentActions/);
});
test('masthead preserves current brand and utilities with independent navigation and Colombia date',()=>{
 const h=read('components/layout/header.tsx'),n=read('components/navigation/desktop-nav.tsx');
 for(const token of ['<Masthead','<DesktopNav','<AccountButton','<LanguageSwitcher','<SearchMegaMenu','<MobileNav','America/Bogota'])assert.ok(h.includes(token),token);
 assert.match(n,/localizedPath\(locale,'\/'\)/);assert.match(n,/aria-current=\{active\?'page':undefined\}/);
});
