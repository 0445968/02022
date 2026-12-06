import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const f=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
test('dashboard lists use independent scroll areas and bounded record limits',()=>{
 const widgets=f('components/editorial/dashboard/DashboardDesignWidgets.tsx'),trend=f('components/editorial/dashboard/TrendingArticles.tsx'),work=f('components/editorial/dashboard/WorkAssignmentSummary.tsx'),analytics=f('lib/services/newsroom-analytics.ts');
 assert.match(widgets,/slice\(0,20\)/);assert.match(widgets,/20-\(queue\?\.items.length/);assert.match(trend,/slice\(0,10\)/);assert.match(work,/data.items.slice\(0,15\)/);assert.match(analytics,/items.length<10/);
 for(const s of [widgets,work])assert.match(s,/<WidgetScrollArea/);assert.match(trend,/expanded\?ExpandedTrendingArea:WidgetScrollArea/);
});
test('scrollbars are revealed by scrolling, not hover; cards retain fixed height',()=>{
 const scroll=f('components/editorial/dashboard/WidgetScrollArea.tsx'),css=f('app/globals.css');
 assert.match(scroll,/onScroll=\{reveal\}/);assert.match(scroll,/setTimeout\(\(\)=>setScrolling\(false\),850\)/);
 assert.match(css,/height: 316px/);assert.match(css,/scrollbar-color: transparent transparent/);assert.match(css,/data-scrolling="true"/);assert.match(css,/thead \{ position: sticky/);
});

test('preview labels are visually removed while fixture markers and row radius remain',()=>{
 const widgets=f('components/editorial/dashboard/DashboardDesignWidgets.tsx'),trend=f('components/editorial/dashboard/TrendingArticles.tsx'),work=f('components/editorial/dashboard/WorkAssignmentSummary.tsx'),usage=f('components/editorial/dashboard/TranslationUsage.tsx'),counter=f('components/editorial/dashboard/DashboardCounter.tsx'),css=f('app/globals.css');
 for(const source of [widgets,trend,work,usage,counter]){assert.doesNotMatch(source,/['"](?:Sample|Ejemplo)(?: · [^'"]*)?['"]/);assert.match(source,/data-review-sample/);}
 assert.match(css,/padding-inline: 1.5rem 1rem/);
 assert.match(css,/\.ct-widget-table-row > td:first-child \{ border-radius: 6px 0 0 6px/);
 assert.match(css,/\.ct-widget-table-row > td:last-child \{ border-radius: 0 6px 6px 0/);
 assert.match(css,/tbody > tr \+ tr \{ background-image: linear-gradient/);
 assert.doesNotMatch(css,/\.ct-widget-table-row::before/);
});
