import {reviewPerformanceMark,reviewPerformanceNow} from '@/lib/services/review-performance';
import {notFound,redirect} from 'next/navigation';
import {getRenderUser as getCurrentUser} from '@/lib/auth/session';
import {newsroomLocale} from '@/lib/services/newsroom-workspace';
import {canEnterReportManagement,readReportQueue,readReportDetail} from '@/lib/services/comment-reports';
import {canEnterCommentModeration} from '@/lib/services/comment-moderation';
import {resolveStoryStaffPermissionsOnServer} from '@/lib/permissions/server';
import {DRAFT_UUID} from '@/lib/permissions/assigned-draft-contract';
import {reportFilter} from '@/lib/permissions/comment-report-contract';
import {DraftHttpError} from '@/lib/permissions/assigned-draft-http';
import {ReportsWorkspace} from '@/components/editorial/comments/ReportsWorkspace';
export const dynamic='force-dynamic';
export const metadata={robots:{index:false,follow:false},referrer:'no-referrer'};
export default async function ReportsPage(
 props:{searchParams: Promise<{status?:string;storyId?:string;page?:string;reportId?:string}>}
) {
 const started=reviewPerformanceNow();
 const searchParams = await props.searchParams;
 const [user,allowed]=await Promise.all([getCurrentUser(),canEnterReportManagement()]);
 if(!user)redirect('/en/auth/sign-in?next=%2Fnewsroom%2Freports');
 if(!allowed)notFound();
 const localeRequest=newsroomLocale(user);
 const gateReady=reviewPerformanceNow();
 const locale=await localeRequest,status=searchParams.status??'open',raw=searchParams.page??'0';
 const storyId=searchParams.storyId??null,id=searchParams.reportId;
 if(!reportFilter(status)||typeof raw!=='string'||!/^\d{1,3}$/.test(raw)||Number(raw)>100
 ||(storyId!==null&&(typeof storyId!=='string'||!DRAFT_UUID.test(storyId)))||(id!==undefined&&(typeof id!=='string'||!DRAFT_UUID.test(id))))notFound();
 const page=Number(raw);
 const dataStarted=reviewPerformanceNow();
 const commentsRequest=canEnterCommentModeration();
 let data,detail=null;
 try{[data,detail]=await Promise.all([readReportQueue(status,storyId,page),id?readReportDetail(id):Promise.resolve(null)]);}
 catch(e){if(e instanceof DraftHttpError&&[403,404].includes(e.status))notFound();
  return <p role="alert" className="p-6 text-sm text-muted-foreground">{locale==='es'?'No se pudieron cargar las denuncias. Actualice la página.':'Unable to load reports. Refresh the page.'}</p>;}
 if(detail&&storyId&&detail.report.storyId!==storyId)notFound();
 const canOpenComments=await commentsRequest;
 const grants=detail&&canOpenComments?await resolveStoryStaffPermissionsOnServer(detail.report.storyId,['comment.view_queue','comment.moderate']):new Set<string>();
 const commentHref=detail&&(grants.has('comment.view_queue')||grants.has('comment.moderate'))?'/newsroom/comments?'+new URLSearchParams({status:'all',storyId:detail.report.storyId,commentId:detail.report.commentId,reportId:detail.report.id}).toString():null;
 reviewPerformanceMark('reports',{totalMs:reviewPerformanceNow()-started,gateMs:gateReady-started,localeMs:dataStarted-gateReady,dataMs:reviewPerformanceNow()-dataStarted});
 return <ReportsWorkspace key={JSON.stringify([status,storyId,page,id])} data={data} detail={detail} status={status} storyId={storyId} page={page} locale={locale} commentHref={commentHref} canOpenComments={canOpenComments}/>;
}
