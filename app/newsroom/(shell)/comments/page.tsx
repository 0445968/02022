import {reviewPerformanceMark,reviewPerformanceNow} from '@/lib/services/review-performance';
import {getPublishedStoryBySlug} from '@/lib/services/stories';
import {ArticleBody} from '@/components/editorial/article/ArticleBody';
import Image from 'next/image';
import {notFound,redirect} from 'next/navigation';
import {getRenderUser as getCurrentUser} from '@/lib/auth/session';
import {newsroomLocale} from '@/lib/services/newsroom-workspace';
import {canEnterReportManagement,readReportDetail} from '@/lib/services/comment-reports';
import {canEnterCommentModeration,commentModerationEnabled,readCommentQueue,readCommentDetail,bulkModerationEnabled,readCommentArticles} from '@/lib/services/comment-moderation';
import {DRAFT_UUID} from '@/lib/permissions/assigned-draft-contract';
import {moderationFilter} from '@/lib/permissions/comment-moderation-contract';
import {DraftHttpError} from '@/lib/permissions/assigned-draft-http';
import {CommentsWorkspace} from '@/components/editorial/comments/CommentsWorkspace';
import {canReadAvatarModeration} from '@/lib/services/reader-avatar';
export const dynamic='force-dynamic';
export const metadata={robots:{index:false,follow:false},referrer:'no-referrer'};
export default async function CommentsPage(
 props:{searchParams: Promise<{status?:string;storyId?:string;q?:string;page?:string;commentId?:string;reportId?:string;view?:string}>}
) {
 const started=reviewPerformanceNow();
 const searchParams = await props.searchParams;
 if(!commentModerationEnabled())notFound();
 const [user,allowed]=await Promise.all([getCurrentUser(),canEnterCommentModeration()]);
 if(!user)redirect('/en/auth/sign-in?next=%2Fnewsroom%2Fcomments');
 if(!allowed)notFound();
 const localeRequest=newsroomLocale(user);
 const gateReady=reviewPerformanceNow();
 const view=searchParams.view??(searchParams.commentId?'comments':'article');
 if(view!=='article'&&view!=='comments')notFound();
 const locale=await localeRequest,status=searchParams.status??(view==='article'?'all':'pending'),raw=searchParams.page??'0';
 const storyId=searchParams.storyId??null,q=searchParams.q??'';
 if(!moderationFilter(status)||typeof raw!=='string'||!/^\d{1,3}$/.test(raw)||Number(raw)>100
 ||(storyId!==null&&(typeof storyId!=='string'||!DRAFT_UUID.test(storyId)))||typeof q!=='string'||q.length>120)notFound();
 const id=searchParams.commentId;
 if(id!==undefined&&(typeof id!=='string'||!DRAFT_UUID.test(id)))notFound();
 const page=Number(raw);
 const dataStarted=reviewPerformanceNow();
 const extras=Promise.all([canEnterReportManagement(),canReadAvatarModeration()]);
 let data,detail=null,articles=null,article=null;
 try{
  if(view==='article'&&!storyId&&!id){articles=await readCommentArticles(status,q,page);data={items:[],hasMore:false};}
  else {data=await readCommentQueue(status,storyId,q,page);if(id)detail=await readCommentDetail(id);}
  const contextStory=detail?.comment.storyId??storyId;
  if(contextStory)article=(await readCommentArticles('all','',0,contextStory)).items[0]??null;
 }
 catch(e){if(e instanceof DraftHttpError&&[403,404].includes(e.status))notFound();
  return <p role="alert" className="p-6 text-sm text-muted-foreground">{locale==='es'?'No se pudieron cargar los comentarios. Actualice la página.':'Unable to load comments. Refresh the page.'}</p>;}
 if(detail&&storyId&&detail.comment.storyId!==storyId)notFound();
 // Only the public path from the authorized moderation projection is eligible.
 // Do not use an editorial story lookup or return private drafts/restricted body text.
 const preview=article?.publicPath?await getPublishedStoryBySlug(article.publicPath.split('/').pop()!).catch(()=>null):null;
 const publishedPreview=preview&&article&&preview.id===article.storyId&&preview.accessLevel==='public'&&preview.language===article.language?preview:null;
 const articlePreview=publishedPreview?<div className="min-w-0 space-y-4"><h3 className="break-words font-headline text-2xl font-bold leading-tight text-deep">{publishedPreview.headline}</h3>{publishedPreview.featuredImage&&<Image src={publishedPreview.featuredImage.url} alt={publishedPreview.featuredImage.altText??''} width={640} height={360} unoptimized className="h-auto w-full rounded-xl object-cover"/>}{publishedPreview.summary&&<p className="break-words text-sm font-medium text-muted-foreground">{publishedPreview.summary}</p>}<div className="min-w-0 break-words [&_.article-body]:text-sm"><ArticleBody body={publishedPreview.body}/></div></div>:null;
 const [canOpenReports,avatarQueue]=await extras;
 let returnReportHref:string|null=null;
 const reportId=searchParams.reportId;
 if(canOpenReports&&detail&&typeof reportId==='string'&&DRAFT_UUID.test(reportId)){
  // A return link must refer to a currently accessible report for this exact
  // comment. Failure does not invalidate independent comment permissions.
  const report=await readReportDetail(reportId).catch(()=>null);
  if(report?.report.commentId===detail.comment.id&&report.report.storyId===detail.comment.storyId)
   returnReportHref='/newsroom/reports?'+new URLSearchParams({status:'all',storyId:report.report.storyId,reportId}).toString();
 }
 reviewPerformanceMark('comments',{totalMs:reviewPerformanceNow()-started,gateMs:gateReady-started,localeMs:dataStarted-gateReady,dataMs:reviewPerformanceNow()-dataStarted});
 return <CommentsWorkspace avatarQueue={avatarQueue} key={JSON.stringify([status,storyId,q,page,id,returnReportHref,view])} view={view} articles={articles} article={article} articlePreview={articlePreview} bulkEnabled={bulkModerationEnabled()} initial={data} initialDetail={detail} canOpenReports={canOpenReports} returnReportHref={returnReportHref} status={status} storyId={storyId} query={q} page={page} locale={locale}/>;
}
