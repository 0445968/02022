import 'server-only';
import {cache} from 'react';
import {readRenderOwnerDashboard as readOwnerDashboard} from '@/lib/services/newsroom-dashboard';
import {isDevAuthBypass} from '@/lib/db/supabase-data';
import {getPublishedStoryBySlug} from '@/lib/services/stories';
import {parseVisitors,parseArticleRanks} from '@/lib/permissions/newsroom-analytics-contract';
import {parseAudienceSegments,storyWeekRange,type AudienceSegment} from '@/lib/permissions/story-dashboard-contract';
export type TrendingArticle={id:string;headline:string;pageviews:number;author:string|null;categoryEn:string|null;categoryEs:string|null;imageUrl:string|null};
export type NewsroomAnalytics={visitors:number|null;trending:TrendingArticle[]|null};
const noData:NewsroomAnalytics={visitors:null,trending:null};
const BASE='https://api.vercel.com/v1/query/web-analytics/visits/';
async function query(kind:'count'|'aggregate',params:URLSearchParams,token:string):Promise<unknown>{
 try{
  const r=await fetch(BASE+kind+'?'+params.toString(),{headers:{Authorization:'Bearer '+token,Accept:'application/json'},cache:'no-store',signal:AbortSignal.timeout(4500),redirect:'error'});
  if(!r.ok)return null;
  return await r.json();
 }catch{return null;}
}
export const readNewsroomAnalytics=cache(async():Promise<NewsroomAnalytics>=>{
 if(process.env.CT_NEWSROOM_ANALYTICS_ENABLED!=='true'||isDevAuthBypass())return noData;
 const token=process.env.CT_VERCEL_ANALYTICS_TOKEN,project=process.env.CT_VERCEL_ANALYTICS_PROJECT_ID,team=process.env.CT_VERCEL_ANALYTICS_TEAM_ID;
 if(!token||!project||!/^prj_[A-Za-z0-9]+$/.test(project)||!team||!/^team_[A-Za-z0-9]+$/.test(team))return noData;
 // The existing owner dashboard RPC verifies indefinite owner, real identity and story access.
 if(!await readOwnerDashboard('team'))return noData;
 const now=new Date(),since=new Date(now.getTime()-30*86400000).toISOString(),until=now.toISOString();
 const common={projectId:project,teamId:team,since,until};
 // Measure only allowlisted public content routes. No account/auth/newsroom paths.
 const publicFilter="environment eq 'production' and (requestPath eq '/en' or requestPath eq '/es' or requestPath eq '/' or requestPath eq '/en/' or requestPath eq '/es/' or startswith(requestPath, '/en/article/') or startswith(requestPath, '/es/article/') or startswith(requestPath, '/en/category/') or startswith(requestPath, '/es/category/'))";
 const articleFilter="environment eq 'production' and (startswith(requestPath, '/en/article/') or startswith(requestPath, '/es/article/'))";
 const [count,aggregate]=await Promise.all([
  query('count',new URLSearchParams({...common,filter:publicFilter}),token),
  query('aggregate',new URLSearchParams({...common,filter:articleFilter,by:'requestPath',limit:'100'}),token),
 ]);
 const visitors=parseVisitors(count),ranked=parseArticleRanks(aggregate);
 if(ranked===null)return {visitors,trending:null};
 const items:TrendingArticle[]=[];
 // Resolve bounded candidates through public publication and access checks; never surface raw provider paths.
 for(let i=0;i<Math.min(40,ranked.length)&&items.length<10;i+=4){
  const batch=await Promise.all(ranked.slice(i,Math.min(i+4,40)).map(async row=>{
   try{const s=await getPublishedStoryBySlug(row.slug);return s&&s.accessLevel==='public'&&s.slug===row.slug?{id:s.id,headline:s.headline,pageviews:row.pageviews,author:s.author?.name??null,categoryEn:s.primaryCategory?.nameEn??null,categoryEs:s.primaryCategory?.nameEs??null,imageUrl:s.featuredImage?.url??null}:null;}catch{return null;}
  }));
  for(const x of batch)if(x&&items.length<10&&!items.some(y=>y.id===x.id))items.push(x);
 }
 return {visitors,trending:items};
});

export type StoryAudienceAnalytics={trending:TrendingArticle[]|null;devices:AudienceSegment[]|null;sources:AudienceSegment[]|null};
export const readStoryAudienceAnalytics=cache(async(offset:number):Promise<StoryAudienceAnalytics>=>{
 const empty={trending:null,devices:null,sources:null};
 if(!Number.isInteger(offset)||offset<0||offset>7||process.env.CT_NEWSROOM_ANALYTICS_ENABLED!=='true'||isDevAuthBypass())return empty;
 const token=process.env.CT_VERCEL_ANALYTICS_TOKEN,project=process.env.CT_VERCEL_ANALYTICS_PROJECT_ID,team=process.env.CT_VERCEL_ANALYTICS_TEAM_ID;
 if(!token||!project||!/^prj_[A-Za-z0-9]+$/.test(project)||!team||!/^team_[A-Za-z0-9]+$/.test(team)||!await readOwnerDashboard('team'))return empty;
 const common={projectId:project,teamId:team,...storyWeekRange(new Date(),offset),filter:"environment eq 'production' and (startswith(requestPath, '/en/article/') or startswith(requestPath, '/es/article/'))",limit:'100'};
 const [rankRaw,deviceRaw,sourceRaw]=await Promise.all(['requestPath','deviceType','referrerHostname'].map(by=>query('aggregate',new URLSearchParams({...common,by}),token)));
 const ranked=parseArticleRanks(rankRaw),items:TrendingArticle[]=[];
 if(ranked)for(let i=0;i<Math.min(40,ranked.length)&&items.length<10;i+=4){
  const batch=await Promise.all(ranked.slice(i,i+4).map(async row=>{try{const s=await getPublishedStoryBySlug(row.slug);return s&&s.accessLevel==='public'&&s.slug===row.slug?{id:s.id,headline:s.headline,pageviews:row.pageviews,author:s.author?.name??null,categoryEn:s.primaryCategory?.nameEn??null,categoryEs:s.primaryCategory?.nameEs??null,imageUrl:s.featuredImage?.url??null}:null;}catch{return null;}}));
  for(const x of batch)if(x&&items.length<10&&!items.some(y=>y.id===x.id))items.push(x);
 }
 return {trending:ranked===null?null:items,devices:parseAudienceSegments(deviceRaw,'deviceType'),sources:parseAudienceSegments(sourceRaw,'referrerHostname')};
});
