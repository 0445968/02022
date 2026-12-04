/** Visual fixtures only. No identifiers, persistence, provider calls, or capability grants. */
export const REVIEW_BRANCH='feature/ct15-framework-rehearsal-2026-11-24';
export function dashboardReviewDemo(owner:boolean,personal:boolean,env:{VERCEL_ENV?:string;VERCEL_GIT_COMMIT_REF?:string}){
 return owner&&!personal&&env.VERCEL_ENV==='preview'&&env.VERCEL_GIT_COMMIT_REF===REVIEW_BRANCH;
}
export const DEMO_COUNTERS:Readonly<Record<string,number>>={weeklyStories:12,activeAssignments:8,pendingComments:5,users:1248,pendingArticles:6,activeAds:3,subscribers:864,siteVisitors:18320};
export function dashboardDemoUsage(now:Date){
 const start=new Date(Date.UTC(now.getUTCFullYear(),now.getUTCMonth(),1));
 const end=new Date(Date.UTC(now.getUTCFullYear(),now.getUTCMonth()+1,1));
 const days=Math.min(now.getUTCDate(),14),reserved=310000,limit=500000;
 const history=Array.from({length:days},(_,i)=>({day:new Date(Date.UTC(now.getUTCFullYear(),now.getUTCMonth(),now.getUTCDate()-days+1+i)).toISOString().slice(0,10),value:Math.floor(reserved/days)+(i===days-1?reserved%days:0)}));
 return {percentage:62,remaining:190000,reserved,limit,periodStart:start.toISOString(),periodEnd:end.toISOString(),history};
}
