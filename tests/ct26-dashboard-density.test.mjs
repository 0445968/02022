import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const f=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
test('dashboard uses icon-only comment status and a one-line ellipsis, without comment timestamps',()=>{
 const w=f('components/editorial/dashboard/DashboardDesignWidgets.tsx');
 assert.match(w,/data-comment-status/);assert.match(w,/aria-label=\{label\}/);assert.match(w,/data-comment-excerpt[^>]*truncate/);assert.doesNotMatch(w,/i\.createdAt/);
});
test('Azure grid uses one uniform SVG with 27 columns and eight rows',()=>{
 const a=f('components/editorial/dashboard/AzureUsageDots.tsx'),c=f('app/globals.css');
 assert.match(a,/columns=27,rows=8,dotCount=columns\*rows,usedDots=Math\.round/);assert.match(a,/data-azure-monthly-grid/);assert.match(a,/cx=\{\(i%columns\)\*12\+6\} cy=\{Math\.floor\(i\/columns\)\*12\+6\} r=\{3\.25\}/);assert.match(c,/svg \.ct-azure-dot-used\s*\{[^}]*fill:/);
});
test('assignment priority and trending category/counters are compact and accessible',()=>{
 const a=f('components/editorial/dashboard/WorkAssignmentSummary.tsx'),t=f('components/editorial/dashboard/TrendingArticles.tsx');
 assert.match(a,/data-assignment-priority/);assert.match(a,/low:1,normal:2,high:3,urgent:4/);assert.match(a,/<thead className="bg-surface-muted/);assert.match(t,/data-trending-meta/);assert.doesNotMatch(t,/Last 30 days/);
});
