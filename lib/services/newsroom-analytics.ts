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
const aggregateCache=new Map<string,{expires:number;value:unknown}>();
const pendingAggregates=new Map<string,Promise<unknown>>();
const minuteNow=()=>new Date(Math.floor(Date.now()/60000)*60000);
async function query(kind:'count'|'aggregate',params:URLSearchParams,token:string):Promise<unknown>{
 // Called only after the existing fresh owner authorization. Provider results
 // contain public-route aggregate statistics, not staff/session/content data.
 // Warm-process cache, bounded and short lived; no failures or token keys stored.
 const key=kind+'?'+params.toString();
 const cached=aggregateCache.get(key);
 if(cached&&cached.expires>Date.now())return cached.value;
 const pending=pendingAggregates.get(key);if(pending)return pending;
 const request=(async()=>{
  try{
   const r=await fetch(BASE+kind+'?'+params.toString(),{headers:{Authorization:'Bearer '+token,Accept:'application/json'},cache:'no-store',signal:AbortSignal.timeout(4500),redirect:'error'});
   if(!r.ok)return null;
   const value:unknown=await r.json();
   if(value!==null&&typeof value==='object'){
    if(aggregateCache.size>=32)aggregateCache.delete(aggregateCache.keys().next().value!);
    aggregateCache.set(key,{expires:Date.now()+30000,value});
   }
   return value;
  }catch{return null;}
 })();
 if(pendingAggregates.size<32)pendingAggregates.set(key,request);
 try{return await request;}finally{if(pendingAggregates.get(key)===request)pendingAggregates.delete(key);}
}
export const readNewsroomAnalytics=cache(async():Promise<NewsroomAnalytics>=>{
 if(process.env.CT_NEWSROOM_ANALYTICS_ENABLED!=='true'||isDevAuthBypass())return noData;
 const token=process.env.CT_VERCEL_ANALYTICS_TOKEN,project=process.env.CT_VERCEL_ANALYTICS_PROJECT_ID,team=process.env.CT_VERCEL_ANALYTICS_TEAM_ID;
 if(!token||!project||!/^prj_[A-Za-z0-9]+$/.test(project)||!team||!/^team_[A-Za-z0-9]+$/.test(team))return noData;
 // The existing owner dashboard RPC verifies indefinite owner, real identity and story access.
 if(!await readOwnerDashboard('team'))return noData;
 const now=minuteNow(),since=new Date(now.getTime()-30*86400000).toISOString(),until=now.toISOString();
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
 const common={projectId:project,teamId:team,...storyWeekRange(minuteNow(),offset),filter:"environment eq 'production' and (startswith(requestPath, '/en/article/') or startswith(requestPath, '/es/article/'))",limit:'100'};
 const [rankRaw,deviceRaw,sourceRaw]=await Promise.all(['requestPath','deviceType','referrerHostname'].map(by=>query('aggregate',new URLSearchParams({...common,by}),token)));
 const ranked=parseArticleRanks(rankRaw),items:TrendingArticle[]=[];
 if(ranked)for(let i=0;i<Math.min(40,ranked.length)&&items.length<10;i+=4){
  const batch=await Promise.all(ranked.slice(i,i+4).map(async row=>{try{const s=await getPublishedStoryBySlug(row.slug);return s&&s.accessLevel==='public'&&s.slug===row.slug?{id:s.id,headline:s.headline,pageviews:row.pageviews,author:s.author?.name??null,categoryEn:s.primaryCategory?.nameEn??null,categoryEs:s.primaryCategory?.nameEs??null,imageUrl:s.featuredImage?.url??null}:null;}catch{return null;}}));
  for(const x of batch)if(x&&items.length<10&&!items.some(y=>y.id===x.id))items.push(x);
 }
 return {trending:ranked===null?null:items,devices:parseAudienceSegments(deviceRaw,'deviceType'),sources:parseAudienceSegments(sourceRaw,'referrerHostname')};
});

import {createDataClient} from '@/lib/db/supabase-data';
import type {SupabaseClient} from '@supabase/supabase-js';
import type {MostReadStory} from '@/components/editorial/home/MostReadBlock';
/** Public projection: aggregate ranks only, resolve against anonymous published public stories. */
export const readPublicMostRead=cache(async(locale:'en'|'es'):Promise<MostReadStory[]|null>=>{if(isDevAuthBypass())return null;const token=process.env.CT_VERCEL_ANALYTICS_TOKEN,project=process.env.CT_VERCEL_ANALYTICS_PROJECT_ID,team=process.env.CT_VERCEL_ANALYTICS_TEAM_ID;if(!token||!project||!/^prj_[A-Za-z0-9]+$/.test(project)||!team||!/^team_[A-Za-z0-9]+$/.test(team))return null;const now=minuteNow(),common={projectId:project,teamId:team,since:new Date(now.getTime()-7*86400000).toISOString(),until:now.toISOString(),filter:"environment eq 'production' and startswith(requestPath, '/"+locale+"/article/')",by:'requestPath',limit:'100'};try{const ranked=parseArticleRanks(await query('aggregate',new URLSearchParams(common),token));if(!ranked)return null;const slugs=ranked.slice(0,100).map(x=>x.slug);if(!slugs.length)return [];const db=createDataClient() as unknown as SupabaseClient;const {data,error}=await db.from('stories').select('id,slug,headline').eq('status','published').eq('access_level','public').eq('language',locale).lte('published_at',now.toISOString()).in('slug',slugs);if(error)return null;const bySlug=new Map((data??[]).map(row=>[row.slug,row as MostReadStory]));return slugs.flatMap(slug=>{const story=bySlug.get(slug);return story?[story]:[];}).slice(0,5);}catch{return null;}});
