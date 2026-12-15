export type StoryDashboardView='list'|'cards'|'dashboard'|'shorts'|'videos';
export function storyDashboardView(value:unknown,canDashboard:boolean,canShorts=false,canVideos=false):StoryDashboardView{return value==='videos'&&canVideos?'videos':value==='shorts'&&canShorts?'shorts':value==='cards'?'cards':canDashboard&&(value==='dashboard'||value==='trending')?'dashboard':'list';}
export function storyDashboardWeek(value:unknown){return typeof value==='string'&&/^[0-7]$/.test(value)?Number(value):0;}
export function storyWeekRange(now:Date,offset:number){
 const day=86400000,local=new Date(now.getTime()-5*3600000);
 const monday=Date.UTC(local.getUTCFullYear(),local.getUTCMonth(),local.getUTCDate()-(local.getUTCDay()+6)%7)+5*3600000;
 const start=monday-offset*7*day,end=Math.min(start+7*day,now.getTime());
 return {since:new Date(start).toISOString(),until:new Date(end).toISOString()};
}
export type AudienceSegment={key:string;pageviews:number};
export function parseAudienceSegments(raw:unknown,dimension:'deviceType'|'referrerHostname'):AudienceSegment[]|null{
 if(!raw||typeof raw!=='object')return null;
 const r=raw as {version?:unknown;data?:unknown};
 if(r.version!==1||!Array.isArray(r.data)||r.data.length>101)return null;
 const groups=new Map<string,number>(),seen=new Set<string>();
 for(const row of r.data){
  if(!row||typeof row!=='object'||!Number.isSafeInteger(row.pageviews)||row.pageviews<0)return null;
  const value=row[dimension];if(value!==null&&typeof value!=='string')return null;
  const v=String(value??'').toLowerCase();if(v.length>255||seen.has(v))return null;seen.add(v);
  let key='other';
  if(dimension==='deviceType'){if(['mobile','desktop','tablet'].includes(v))key=v;}
  else if(!v||v==='direct'||v==='(direct)'||v==='(none)')key='direct';
  else if(v==='google.com'||v.endsWith('.google.com')||v==='google.com.co'||v.endsWith('.google.com.co'))key='google';
  else if(v==='facebook.com'||v.endsWith('.facebook.com')||v==='fb.com')key='facebook';
  else if(v==='instagram.com'||v.endsWith('.instagram.com'))key='instagram';
  else if(['x.com','twitter.com','t.co'].includes(v)||v.endsWith('.twitter.com')||v.endsWith('.x.com'))key='x';
  else if(v==='bing.com'||v.endsWith('.bing.com'))key='bing';
  else if(v==='linkedin.com'||v.endsWith('.linkedin.com'))key='linkedin';
  const sum=(groups.get(key)??0)+row.pageviews;if(!Number.isSafeInteger(sum))return null;groups.set(key,sum);
 }
 return [...groups].filter(([,n])=>n>0).map(([key,pageviews])=>({key,pageviews})).sort((a,b)=>b.pageviews-a.pageviews||a.key.localeCompare(b.key));
}
