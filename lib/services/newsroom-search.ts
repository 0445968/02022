import 'server-only';
import type {SupabaseClient} from '@supabase/supabase-js';
import {createClient} from '@/lib/db/supabase-server';
import {isDevAuthBypass} from '@/lib/db/supabase-data';
import {getWorkspaceAccess,mayViewWorkspaceStory,scopedNewsroomEnabled} from '@/lib/services/newsroom-workspace';
import {resolveStaffPermissionOnServer} from '@/lib/permissions/server';
import {workAssignmentModes,workSearchEnabled,searchWorkAssignments} from '@/lib/services/work-assignments';
import {readCommentQueue} from '@/lib/services/comment-moderation';
import {DraftHttpError} from '@/lib/permissions/assigned-draft-http';
import {DRAFT_UUID} from '@/lib/permissions/assigned-draft-contract';
import {searchHref,type SearchKind,type SearchGroup,type SearchHit} from '@/lib/permissions/newsroom-search-contract';
export function newsroomSearchEnabled(){return scopedNewsroomEnabled()&&process.env.CT_NEWSROOM_GLOBAL_SEARCH_ENABLED==='true'&&!isDevAuthBypass();}
export async function searchNewsroom(q:string):Promise<SearchGroup[]>{
 if(!newsroomSearchEnabled())throw new DraftHttpError(404);
 const db=createClient() as unknown as SupabaseClient;
 const {data:{user},error}=await db.auth.getUser();if(error||!user||user.is_anonymous||!user.email_confirmed_at)throw new DraftHttpError(403);
 const access=await getWorkspaceAccess();if(!access.allowed)throw new DraftHttpError(403);
 const tasks:Promise<SearchGroup>[]=[];
 function add(kind:SearchKind,fn:()=>Promise<{items:SearchHit[];partial:boolean}>){tasks.push((async()=>{try{const r=await fn();return {kind,items:r.items.slice(0,5),partial:r.partial||r.items.length>5,unavailable:false};}catch{return {kind,items:[],partial:false,unavailable:true};}})());}
 const hit=(kind:SearchKind,id:string,title:string,href:string):SearchHit=>{if(!DRAFT_UUID.test(id)||typeof title!=='string'||!title.trim())throw Error('Invalid row');return {kind,id,title:title.trim().slice(0,500),href};};
 // The query uses a restricted normalized grammar. RLS public visibility is not editorial permission.
 if(access.allowed)add('stories',async()=>{
  const {data,error}=await db.from('stories').select('id,headline').or('headline.ilike.%'+q+'%,slug.ilike.%'+q+'%').order('updated_at',{ascending:false}).order('id').limit(26);
  if(error||!data)throw Error('Unavailable');
  const visible=await Promise.all(data.slice(0,25).map(async r=>await mayViewWorkspaceStory(r.id)?hit('stories',r.id,r.headline,searchHref('stories',r.id)):null));
  return {items:visible.filter((v):v is SearchHit=>v!==null),partial:data.length>25};
 });
 if(access.fullMedia)add('media',async()=>{
  const {data,error}=await db.from('media_assets').select('id,title,file_name').or('file_name.ilike.%'+q+'%,title.ilike.%'+q+'%,caption.ilike.%'+q+'%,credit.ilike.%'+q+'%').order('id').limit(16);
  if(error||!data)throw Error('Unavailable');
  const visible=await Promise.all(data.slice(0,15).map(async r=>(await resolveStaffPermissionOnServer('media.view_all',{kind:'media',mediaId:r.id})).allowed?hit('media',r.id,r.title||r.file_name,searchHref('media',r.id,undefined,undefined,q)):null));
  return {items:visible.filter((v):v is SearchHit=>v!==null),partial:data.length>15};
 });
 if(access.nav.includes('workAssignments')&&workSearchEnabled())add('assignments',async()=>{
  const modes=await workAssignmentModes(),mode=modes.team?'team':modes.personal?'personal':null;if(!mode)throw Error('Unavailable');
  const result=await searchWorkAssignments(mode,0,null,q,null,null);
  return {items:result.items.map(r=>hit('assignments',r.id,r.title,searchHref('assignments',r.id,undefined,mode))),partial:result.hasMore};
 });
 if(access.nav.includes('comments'))add('comments',async()=>{
  const result=await readCommentQueue('all',null,q,0);
  return {items:result.items.map(r=>hit('comments',r.id,r.headline,searchHref('comments',r.id,r.storyId))),partial:result.hasMore};
 });
 const result=await Promise.all(tasks);
 const {data:{user:fresh},error:freshError}=await db.auth.getUser();if(freshError||fresh?.id!==user.id)throw new DraftHttpError(403);
 return result;
}
