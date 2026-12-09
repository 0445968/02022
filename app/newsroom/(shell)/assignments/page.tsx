import {reviewPerformanceMark,reviewPerformanceNow} from '@/lib/services/review-performance';
import {notFound} from 'next/navigation';
import {createClient} from '@/lib/db/supabase-server';
import type {SupabaseClient} from '@supabase/supabase-js';
import {getRenderUser as getCurrentUser} from '@/lib/auth/session';
import {newsroomLocale} from '@/lib/services/newsroom-workspace';
import {workAssignmentModes,readWorkAssignments,readRenderWorkAssignmentPage,workAssignmentsEnabled,workOverviewEnabled,workSearchEnabled} from '@/lib/services/work-assignments';
import {WorkAssignmentsWorkspace} from '@/components/editorial/work-assignments-workspace';
export const dynamic='force-dynamic';
export default async function WorkAssignmentsPage({searchParams}:{searchParams:Promise<{mode?:string;id?:string}>}){
 const started=reviewPerformanceNow();
 if(!workAssignmentsEnabled())notFound();
 const [modes,user,q]=await Promise.all([workAssignmentModes(),getCurrentUser(),searchParams]);
 if(!modes.team&&!modes.personal)notFound();
 const mode=q.mode==='personal'&&modes.personal?'personal':modes.team?'team':'personal';
 const [locale,initial]=await Promise.all([newsroomLocale(user),readRenderWorkAssignmentPage(mode)]);
 // Presentation only: use the verified signed-in user's membership, never
 // infer ownership from the task candidates or bypass assignment RPC checks.
 let ownerTaskMode=false;
 if(process.env.CT_PCR_OWNER_EDITORIAL_PUBLICATION_ENABLED==='true'&&user&&initial.canManage&&initial.candidates.length===1){
  const db=createClient() as unknown as SupabaseClient;
  const {data:{user:verified},error:authError}=await db.auth.getUser();
  if(!authError&&verified?.id===user.id){
   const {data:member,error}=await db.from('staff_memberships').select('id,status,member_type,expires_at').eq('auth_user_id',verified.id).maybeSingle();
   ownerTaskMode=!error&&member?.status==='active'&&member.member_type==='employee'&&member.expires_at===null&&member.id===initial.candidates[0].id;
  }
 }
 let detail=null; if(q.id){try{detail=await readWorkAssignments(mode,0,q.id);}catch{notFound();}}
 reviewPerformanceMark('assignments',{totalMs:reviewPerformanceNow()-started});
 return <WorkAssignmentsWorkspace locale={locale} initial={initial} detail={detail} personalAllowed={modes.personal} lookupEnabled={workOverviewEnabled()} searchEnabled={workSearchEnabled()} ownerTaskMode={ownerTaskMode}/>;
}
