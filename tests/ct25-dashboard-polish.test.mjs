import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
test('dashboard uses explicit dot colors, row stretch and accessible arrow',()=>{
 const dots=read('components/editorial/dashboard/AzureUsageChart.tsx'),css=read('app/globals.css'),widgets=read('components/editorial/dashboard/DashboardDesignWidgets.tsx');
 assert.match(dots,/data-azure-donut/);assert.match(dots,/strokeLinecap="round"/);assert.match(dots,/stroke="hsl\(var\(--color-deep\)\)"/);
 assert.match(widgets,/items-stretch/);assert.match(widgets,/ct-storage-progress/);assert.match(read('components/editorial/dashboard/WidgetArrow.tsx'),/aria-label=\{label\}/);
});
test('trending widget reused in Stories with owner team scope and missing engagement represented distinctly',()=>{
 const trending=read('components/editorial/dashboard/TrendingArticles.tsx'),stories=read('app/newsroom/(shell)/stories/page.tsx');
 assert.match(trending,/counts\(s.pageviews,null,null,null,es\?s.categoryEs:s.categoryEn\)/);assert.match(trending,/counts\(s.views,s.bookmarks,s.favorites,s.comments,es\?s.categoryEs:s.category\)/);
 assert.match(stories,/canDashboard=canSwitch&&mode==='team'/);assert.match(stories,/<StoryPerformanceDashboard/);
 assert.match(read('components/editorial/stories/StoryPerformanceDashboard.tsx'),/<TrendingArticles/);
});
