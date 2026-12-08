import 'server-only';
import type {SupabaseClient} from '@supabase/supabase-js';
import {createClient} from '@/lib/db/supabase-server';
import {isDevAuthBypass} from '@/lib/db/supabase-data';
import {getWorkspaceCoreAccess} from '@/lib/services/newsroom-workspace';
export type StorageInventory={bucket:'media'|'media-drafts'|'article-audio';objectCount:number;knownCount:number;knownBytes:number};
export type LibraryMetrics={assetCount:number;knownBytes:number;knownCount:number;unknownCount:number;inventory:StorageInventory[]};
export type DashboardMetrics={weeklyStories:number|null;activeAssignments:number|null;pendingComments:number|null;users:number|null;pendingArticles:number|null;activeAds:null;subscribers:number|null;siteVisitors:null;library:LibraryMetrics|null};
const nonnegative=(v:unknown):v is number=>typeof v==='number'&&Number.isSafeInteger(v)&&v>=0;
export async function readDashboardMetrics(mode:'team'|'personal'):Promise<DashboardMetrics|null>{
 if(process.env.CT_NEWSROOM_DASHBOARD_METRICS_ENABLED!=='true'||isDevAuthBypass())return null;
 try{
  const access=await getWorkspaceCoreAccess();if(!access.allowed||!access.viewStories)return null;
  const db=createClient() as unknown as SupabaseClient;
  const {data:{user},error:authError}=await db.auth.getUser();if(authError||!user)return null;
  const {data,error}=await db.rpc('staff_read_dashboard_metrics',{p_mode:mode});
  if(error||!data||Object.keys(data).length!==9||!['weeklyStories','activeAssignments','pendingComments','users','pendingArticles','subscribers'].every(k=>data[k]===null||nonnegative(data[k]))||data.activeAds!==null||data.siteVisitors!==null)return null;
  const l=data.library;
  if(l!==null&&(!l||Object.keys(l).length!==5||!['assetCount','knownBytes','knownCount','unknownCount'].every(k=>nonnegative(l[k]))||l.knownCount+l.unknownCount!==l.assetCount||!Array.isArray(l.inventory)||l.inventory.length>3||new Set(l.inventory.map((b:StorageInventory)=>b?.bucket)).size!==l.inventory.length||!l.inventory.every((b:StorageInventory)=>b&&['media','media-drafts','article-audio'].includes(b.bucket)&&nonnegative(b.objectCount)&&nonnegative(b.knownCount)&&nonnegative(b.knownBytes)&&b.knownCount<=b.objectCount)))return null;
  if(mode==='personal'&&(data.pendingComments!==null||data.users!==null||data.subscribers!==null||l!==null))return null;
  return data as DashboardMetrics;
 }catch{return null;}
}

export type DashboardAcquisition={usersTotal:number;usersNew:number;subscribersTotal:number;subscribersNew:number};
export async function readDashboardAcquisition():Promise<DashboardAcquisition|null>{
 if(process.env.CT_NEWSROOM_DASHBOARD_METRICS_ENABLED!=='true'||isDevAuthBypass())return null;
 try{const access=await getWorkspaceCoreAccess();if(!access.allowed||!access.viewStories)return null;
 const db=createClient() as unknown as SupabaseClient;const {data:{user},error:authError}=await db.auth.getUser();if(authError||!user||user.is_anonymous||!user.email_confirmed_at)return null;
 const {data,error}=await db.rpc('staff_read_dashboard_acquisition');if(error||!data||Object.keys(data).length!==4||!['usersTotal','usersNew','subscribersTotal','subscribersNew'].every(k=>nonnegative(data[k]))||data.usersNew>data.usersTotal||data.subscribersNew>data.subscribersTotal)return null;
 return data as DashboardAcquisition;}catch{return null;}
}
