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
 const weights=Array.from({length:days},(_,i)=>[4,7,12,8,15,9,6][i%7]),total=weights.reduce((n,w)=>n+w,0);
 let assigned=0;
 const history=weights.map((w,i)=>{const value=i===days-1?reserved-assigned:Math.floor(reserved*w/total);assigned+=value;return {day:new Date(Date.UTC(now.getUTCFullYear(),now.getUTCMonth(),now.getUTCDate()-days+1+i)).toISOString().slice(0,10),value};});
 return {percentage:62,remaining:190000,reserved,limit,periodStart:start.toISOString(),periodEnd:end.toISOString(),history};
}

/** Preview-only prior periods. Current sample budget remains internally consistent. */
export function dashboardDemoHistory(now:Date){
 const current=dashboardDemoUsage(now),start=new Date(Date.UTC(now.getUTCFullYear(),now.getUTCMonth()-3,1));
 const today=now.toISOString().slice(0,10),currentStart=current.periodStart.slice(0,10);
 const days=Math.round((Date.parse(today+'T00:00:00Z')-start.getTime())/86400000)+1;
 const values=new Map(current.history.map(p=>[p.day,p.value]));
 return Array.from({length:days},(_,i)=>{const day=new Date(start.getTime()+i*86400000).toISOString().slice(0,10);return {day,value:day>=currentStart?values.get(day)??0:[7100,12800,20300,9600,15600,4300,8900][(i+Math.floor(i/7))%7]};});
}
