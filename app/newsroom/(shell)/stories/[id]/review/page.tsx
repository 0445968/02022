import {canSelfPublish} from '@/lib/services/editorial-privileges';
import {notFound,redirect} from 'next/navigation';
import {getCurrentUser} from '@/lib/auth/session';
import {newsroomLocale,mayMountFullStoryEditor} from '@/lib/services/newsroom-workspace';
import {assignedDraftEnabled} from '@/lib/services/assigned-drafts';
import {assignedRevisionEnabled} from '@/lib/services/assigned-revisions';
import {resolveStoryStaffPermissionsOnServer} from '@/lib/permissions/server';
import {reviewedSchedulingEnabled,readReviewedSchedule,canManageReviewedSchedule} from '@/lib/services/reviewed-schedule';
import {canPublishReviewed} from '@/lib/services/reviewed-publication';
import {readStoryReview,storyReviewEnabled} from '@/lib/services/story-review';
import {reviewKind} from '@/lib/permissions/story-review-contract';
import {DraftHttpError} from '@/lib/permissions/assigned-draft-http';
import {StoryReviewPanel} from '@/components/editorial/story-editor/StoryReviewPanel';
export const dynamic='force-dynamic';
export const metadata={robots:{index:false,follow:false},referrer:'no-referrer'};
export default async function StoryReviewPage(props:{params: Promise<{id:string}>;searchParams: Promise<{kind?:string}>}) {
 const searchParams = await props.searchParams;
 const params = await props.params;
 if(!storyReviewEnabled()||!reviewKind(searchParams.kind))notFound();
 const user=await getCurrentUser();
 if(!user)redirect('/en/auth/sign-in?next=%2Fnewsroom%2Fstories');
 const locale=await newsroomLocale(user);
 let state;
 try{state=await readStoryReview(params.id,searchParams.kind);}
 catch(e){
  if(e instanceof DraftHttpError&&[403,404].includes(e.status))notFound();
  return <p role="alert" className="p-6 text-sm text-muted-foreground">{locale==='es'?'No se pudo cargar la revisión. Actualice la página.':'Unable to load the review. Refresh this page.'}</p>;
 }
 const full=await mayMountFullStoryEditor(params.id);
 const keys=['story.view_assigned','story.edit_assigned',...(state.kind==='revision'?['revision.view','revision.edit_assigned']:[])];
 const assignedEnabled=state.kind==='revision'?assignedRevisionEnabled():assignedDraftEnabled();
 const grants=assignedEnabled?await resolveStoryStaffPermissionsOnServer(params.id,keys):new Set<string>();
 const canEdit=full||assignedEnabled&&keys.every(k=>grants.has(k));
 const backHref=full?'/newsroom/stories/'+params.id+'/edit':canEdit?'/newsroom/contributor/stories/'+params.id+(state.kind==='revision'?'/revision':''):'/newsroom/stories/'+params.id+'/preview'+(state.kind==='revision'?'?revision=1':'');
 const ownerMode=full&&process.env.CT_PCR_OWNER_EDITORIAL_PUBLICATION_ENABLED==='true';
 const scheduling=!ownerMode&&reviewedSchedulingEnabled();
 let schedule=null;
 if(scheduling){
  try{schedule=await readReviewedSchedule(params.id,state.kind);}
  catch{return <p role="alert" className="p-6 text-sm text-muted-foreground">{locale==='es'?'No se pudo verificar la programación. Actualice la página.':'Unable to verify scheduling. Refresh the page.'}</p>;}
 }
 return <StoryReviewPanel key={state.storyId+state.kind} initial={state} locale={locale} backHref={backHref} canEdit={canEdit} ownerMode={ownerMode} canPublish={!ownerMode&&await canPublishReviewed(params.id,state.kind)} canSelfPublish={!schedule&&await canSelfPublish(params.id,state.kind)} scheduling={scheduling} schedule={schedule} canSchedule={scheduling&&(await canManageReviewedSchedule(params.id,state.kind))}/>;
}
