import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const f=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
test('one shell prompt retains setup fields, busy guards and authorized legacy fallback',()=>{
 const prompt=f('components/editorial/NewStoryPrompt.tsx'),form=f('components/forms/new-story-form.tsx'),legacy=f('app/newsroom/(shell)/stories/new/page.tsx');
 assert.match(prompt,/Dialog\.Content/);assert.match(prompt,/Dialog\.Title/);assert.match(prompt,/onCloseAutoFocus/);assert.match(prompt,/locked\.current\)e\.preventDefault/);assert.match(prompt,/\/edit/);
 assert.match(form,/fetch\('\/api\/stories\/create'/);assert.match(form,/if\(lock\.current\)return/);assert.match(form,/articleLayout:layout/);assert.match(form,/storyTypesEnabled\?\{storyType\}/);assert.match(form,/authorId:defaultAuthorId/);
 assert.match(legacy,/requireWorkspacePage\('createStory'\)/);assert.match(legacy,/\/newsroom\/contributor\/new/);assert.match(legacy,/\?newStory=1/);
 for(const path of ['components/editorial/newsroom-top-bar.tsx','components/editorial/newsroom-page-toolbar.tsx','components/editorial/stories-dashboard.tsx','app/newsroom/(shell)/page.tsx'])assert.match(f(path),/NewStoryLink/);
 assert.match(f('app/newsroom/(shell)/layout.tsx'),/canCreateStory=\{scoped\?scoped\.createStory:await mayCreateStory\(user\)\}/);
});
test('trending is an explicit owner-team view, before story list queries, and dashboard arrow opens it',()=>{
 const page=f('app/newsroom/(shell)/stories/page.tsx'),widget=f('components/editorial/dashboard/TrendingArticles.tsx');
 assert.match(page,/showTrending=canSwitch&&mode==='team'/);assert.match(page,/trendingView=showTrending&&searchParams\.view==='trending'/);
 assert.ok(page.indexOf('if(trendingView)')<page.indexOf('listStories({'));assert.doesNotMatch(page,/<aside[^>]*><TrendingArticles/);assert.match(page,/trendingParams\.set\('view','trending'\)/);assert.match(page,/demo=\{demo\} expanded/);
 assert.match(widget,/href="\/newsroom\/stories\?view=trending"/);assert.match(widget,/data-widget-tall=\{expanded\?undefined:true\}/);
});
