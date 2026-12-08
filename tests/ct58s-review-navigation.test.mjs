import test from 'node:test';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';
const f=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
test('review-only router experiment has narrow route allowlist and no general dynamic cache',()=>{
 const config=f('next.config.js'),side=f('components/editorial/newsroom-sidebar.tsx'),layout=f('app/newsroom/(shell)/layout.tsx');
 assert.match(config,/process.env.VERCEL_ENV === 'preview'/);assert.match(config,/process.env.VERCEL_GIT_COMMIT_REF === 'feature\/ct15-framework-rehearsal-2026-11-24'/);
 assert.match(config,/staleTimes:\{dynamic:0,static:120\}/);assert.match(side,/new Set\(\['\/newsroom','\/newsroom\/stories','\/newsroom\/authors','\/newsroom\/media'\]\)/);
 assert.match(side,/reviewNavigationExperiment&&\(REVIEW_FULL_PREFETCH.has\(item.href\)\|\|REVIEW_SECONDARY_PREFETCH.has\(item.href\)&&reviewVisited.has\(item.href\)\)\?true:undefined/);
 assert.match(side,/if\(reviewNavigationExperiment&&REVIEW_SECONDARY_PREFETCH.has\(href\)&&href!==pathname\)router.prefetch\(href\)/);
 assert.match(layout,/reviewNavigationExperiment=\{!!scoped\?\.allowed&&dashboardReviewDemo/);
 assert.match(f('components/editorial/sign-out-button.tsx'),/window.location.replace/);
});
test('review timing only reports fixed stages and elapsed milliseconds',()=>{
 const p=f('lib/services/review-performance.ts');assert.match(p,/VERCEL_ENV!=='preview'/);assert.match(p,/CT_REVIEW_PERF/);assert.match(p,/Math.round\(value\)/);
 assert.doesNotMatch(p,/cookies\(|getCurrentUser|searchParams|auth.getUser/);
});