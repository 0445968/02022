import test from 'node:test';
import assert from 'node:assert/strict';
import {dashboardReviewDemo,dashboardDemoUsage,REVIEW_BRANCH} from '../lib/permissions/dashboard-review-demo.ts';
const preview={VERCEL_ENV:'preview',VERCEL_GIT_COMMIT_REF:REVIEW_BRANCH};
test('visual fixtures require exact preview branch and owner team scope',()=>{
 assert.equal(dashboardReviewDemo(true,false,preview),true);
 for(const env of [{},{...preview,VERCEL_ENV:'production'},{...preview,VERCEL_GIT_COMMIT_REF:'main'}])assert.equal(dashboardReviewDemo(true,false,env),false);
 assert.equal(dashboardReviewDemo(false,false,preview),false);
 assert.equal(dashboardReviewDemo(true,true,preview),false);
});
test('sample usage has internally consistent totals and UTC dates',()=>{
 const x=dashboardDemoUsage(new Date('2026-12-03T21:00:00Z'));
 assert.equal(x.reserved+x.remaining,x.limit);
 assert.equal(x.reserved/x.limit*100,x.percentage);
 assert.equal(x.history.reduce((n,p)=>n+p.value,0),x.reserved);
 assert.equal(x.periodStart,'2026-12-01T00:00:00.000Z');
 assert.equal(x.periodEnd,'2027-01-01T00:00:00.000Z');
});
