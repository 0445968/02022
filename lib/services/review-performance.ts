import 'server-only';
/** Review-only coarse stage timings. No identities, queries, content or URLs. */
type Stage='shell'|'stories-list'|'dashboard'|'assignments'|'comments'|'polls'|'schedule'|'reviews'|'team'|'ads'|'page-editor'|'profile'|'reports'|'help'|'notifications';
type Timings=Record<string,number>;
export function reviewPerformanceMark(stage:Stage,timings:Timings){
 if(process.env.VERCEL_ENV!=='preview'||process.env.VERCEL_GIT_COMMIT_REF!=='feature/ct15-framework-rehearsal-2026-11-24')return;
 const rounded=Object.fromEntries(Object.entries(timings).map(([key,value])=>[key,Math.max(0,Math.round(value))]));
 console.info('CT_REVIEW_PERF '+JSON.stringify({stage,...rounded}));
}

/** Diagnostic clock only, not a render input or authorization timestamp. */
export function reviewPerformanceNow(){return performance.now();}
