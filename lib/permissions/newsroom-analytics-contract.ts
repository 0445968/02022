/** Provider aggregates only. No raw URLs with query strings, user IDs or tracking data. */
export type RankedPath={slug:string;pageviews:number};
const nonnegative=(v:unknown):v is number=>typeof v==='number'&&Number.isSafeInteger(v)&&v>=0;
function record(v:unknown):Record<string,unknown>|null{return v&&typeof v==='object'&&!Array.isArray(v)?v as Record<string,unknown>:null;}
export function parseVisitors(raw:unknown):number|null{
 const r=record(raw),d=record(r?.data);
 return r?.version===1&&d&&nonnegative(d.visitors)&&nonnegative(d.pageviews)&&d.visitors<=d.pageviews?d.visitors:null;
}
export function articleSlug(path:unknown):string|null{
 if(typeof path!=='string'||path.length>300)return null;
 const m=/^\/(?:en|es)\/article\/([A-Za-z0-9_%.-]+)\/?$/.exec(path);
 if(!m)return null;
 try{const slug=decodeURIComponent(m[1]);return /^[\p{L}\p{N}][\p{L}\p{N}._-]{0,199}$/u.test(slug)&&slug!=='.'&&slug!=='..'?slug:null;}catch{return null;}
}
export function parseArticleRanks(raw:unknown):RankedPath[]|null{
 const r=record(raw);if(r?.version!==1||!Array.isArray(r.data)||r.data.length>101)return null;
 const totals=new Map<string,number>(),seen=new Set<string>();
 for(const row of r.data){
  const v=record(row);if(!v||!nonnegative(v.pageviews)||!nonnegative(v.visitors)||v.visitors>v.pageviews)return null;
  if(v.requestPath==='Others')continue;
  if(typeof v.requestPath!=='string'||seen.has(v.requestPath))return null;
  seen.add(v.requestPath);const slug=articleSlug(v.requestPath);
  if(!slug||v.pageviews===0)continue;
  const sum=(totals.get(slug)??0)+v.pageviews;if(!Number.isSafeInteger(sum))return null;totals.set(slug,sum);
 }
 return [...totals].map(([slug,pageviews])=>({slug,pageviews})).sort((a,b)=>b.pageviews-a.pageviews||a.slug.localeCompare(b.slug));
}
