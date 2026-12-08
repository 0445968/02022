import test from 'node:test';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';
const f=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
test('warmup is owner review only, permitted routes, spaced, cancellable and not persistent',()=>{
 const s=f('components/editorial/newsroom-sidebar.tsx');
 for(const token of ['if(!reviewNavigationExperiment||!scopedNav)return','scopedNav.includes(item.key)&&REVIEW_SECONDARY_PREFETCH.has(item.href)',"document.visibilityState!=='visible'",'reviewWarmup.current.paths.add(href)','router.prefetch(href)','timer=setTimeout(tick,1500)','timer=setTimeout(tick,1800)','return()=>clearTimeout(timer)'])assert.ok(s.includes(token),token);
 assert.match(s,/actor!==user.id/);
});
test('each slow landing page reports review-only timings and fresh admin read gates remain',()=>{
 for(const name of ['assignments','comments','polls','schedule','reviews','team','ads','page-editor','profile','reports','help']){
 const s=f('app/newsroom/(shell)/'+name+'/page.tsx');assert.ok(s.includes("reviewPerformanceMark('"+name+"',{totalMs:"));
 }
 const p=f('app/newsroom/(shell)/profile/page.tsx');assert.match(p,/readRenderStaffOnboarding\(\)/);assert.match(p,/StaffOnboardingError&&e.status===403/);assert.match(p,/readOwnByline\(\).catch/);
 assert.match(f('lib/services/staff-onboarding.ts'),/readRenderStaffOnboarding=cache\(readStaffOnboarding\)/);
});