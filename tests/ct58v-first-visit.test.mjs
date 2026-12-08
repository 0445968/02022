import test from 'node:test';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';
const f=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
test('review-only eager prefetch does not retain a timer queue or warm team and inbox paths',()=>{
 const s=f('components/editorial/newsroom-sidebar.tsx');
 assert.doesNotMatch(s,/reviewWarmup|reviewVisited|setTimeout\(tick/);
 for(const line of s.split('\n').filter(l=>l.startsWith('const REVIEW_')&&l.includes('PREFETCH=new Set')))assert.doesNotMatch(line,/\/newsroom\/(?:team|profile|page-editor|notifications|messages|stories\/new)/);
 assert.match(f('app/newsroom/(shell)/layout.tsx'),/reviewNavigationExperiment=\{!!scoped\?\.allowed&&dashboardReviewDemo/);
});
test('each slow landing page reports review-only timings and fresh admin read gates remain',()=>{
 for(const name of ['assignments','comments','polls','schedule','reviews','team','ads','page-editor','profile','reports','help']){
 const s=f('app/newsroom/(shell)/'+name+'/page.tsx');assert.ok(s.includes("reviewPerformanceMark('"+name+"',{totalMs:"));
 }
 const p=f('app/newsroom/(shell)/profile/page.tsx');assert.match(p,/readRenderStaffOnboarding\(\)/);assert.match(p,/StaffOnboardingError&&e.status===403/);assert.match(p,/readOwnByline\(\).catch/);
 assert.match(f('lib/services/staff-onboarding.ts'),/readRenderStaffOnboarding=cache\(readStaffOnboarding\)/);
});