import {notFound} from 'next/navigation';
import {getRenderUser as getCurrentUser} from '@/lib/auth/session';
import {newsroomLocale} from '@/lib/services/newsroom-workspace';
import {workAssignmentModes,readWorkAssignments,readRenderWorkAssignmentPage,workAssignmentsEnabled,workOverviewEnabled,workSearchEnabled} from '@/lib/services/work-assignments';
import {WorkAssignmentsWorkspace} from '@/components/editorial/work-assignments-workspace';
export const dynamic='force-dynamic';
export default async function WorkAssignmentsPage({searchParams}:{searchParams:Promise<{mode?:string;id?:string}>}){
 if(!workAssignmentsEnabled())notFound();
 const [modes,user,q]=await Promise.all([workAssignmentModes(),getCurrentUser(),searchParams]);
 if(!modes.team&&!modes.personal)notFound();
 const locale=await newsroomLocale(user);
 const mode=q.mode==='personal'&&modes.personal?'personal':modes.team?'team':'personal';
 const initial=await readRenderWorkAssignmentPage(mode);
 let detail=null; if(q.id){try{detail=await readWorkAssignments(mode,0,q.id);}catch{notFound();}}
 return <WorkAssignmentsWorkspace locale={locale} initial={initial} detail={detail} personalAllowed={modes.personal} lookupEnabled={workOverviewEnabled()} searchEnabled={workSearchEnabled()}/>;
}
