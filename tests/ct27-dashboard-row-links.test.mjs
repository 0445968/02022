import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const f=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
test('real comment, trending, authored stories and assignment rows link to existing authorized destinations',()=>{
 const w=f('components/editorial/dashboard/DashboardDesignWidgets.tsx'),t=f('components/editorial/dashboard/TrendingArticles.tsx'),a=f('components/editorial/dashboard/WorkAssignmentSummary.tsx'),c=f('app/globals.css');
 assert.match(w,/data-widget-row-link href=\{'\/newsroom\/comments\?/);
 assert.match(f('components/editorial/dashboard/MyStories.tsx'),/data-widget-row-link className="block min-w-0 flex-1/);
 assert.match(t,/data-widget-row-link href=\{'\/newsroom\/stories\//);
 assert.match(a,/ct-widget-table-link-row/);assert.match(c,/\.ct-widget-table-link::after\s*\{[^}]*inset: 0/);
 assert.match(c,/\.ct-widget-row:hover/);
});
test('trending rank movement is not invented for live rows',()=>{
 const t=f('components/editorial/dashboard/TrendingArticles.tsx');
 assert.match(t,/rank\(index\+1\)/);assert.match(t,/movement\(null\)/);assert.match(t,/movement\(s.movement\)/);assert.match(t,/24-hour rank change unavailable/);
});
