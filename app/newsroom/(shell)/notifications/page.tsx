import Link from 'next/link';
import {Suspense} from 'react';
import {reviewPerformanceMark,reviewPerformanceNow} from '@/lib/services/review-performance';
import type {Locale} from '@/types';
import {notFound,redirect} from 'next/navigation';
import {Bell,ClipboardCheck,MessageSquare,BarChart3,Clock3,Flag,ArrowRight} from 'lucide-react';
import {getRenderUser as getCurrentUser} from '@/lib/auth/session';
import {getWorkspaceAccess,getWorkspaceCoreAccess,newsroomLocale,scopedNewsroomEnabled} from '@/lib/services/newsroom-workspace';
import {readReviewInbox,reviewInboxEnabled} from '@/lib/services/review-inbox';
import {readWorkOverview,workOverviewEnabled} from '@/lib/services/work-assignments';
import {readPollWorkspace} from '@/lib/services/polls';
import {readCommentQueue} from '@/lib/services/comment-moderation';
import {newsroomUnreadCounts} from '@/lib/services/newsroom-unread';
import {actionReceiptsEnabled,readActionReceipts} from '@/lib/services/action-notifications';
import {actionSource,receiptKey,type ActionReceipt} from '@/lib/permissions/action-notification-contract';
import {ActionReadControl} from '@/components/editorial/notifications/ActionReadControl';
export const dynamic='force-dynamic';
export const metadata={robots:{index:false,follow:false},referrer:'no-referrer'};
type Item={key:string;title:string;detail:string;href:string};
type Section={key:string;title:string;Icon:typeof Bell;tone:string;href:string;items:Item[];more:boolean;unavailable:boolean};
export default async function NotificationsPage(){
 const started=reviewPerformanceNow();
 if(!scopedNewsroomEnabled())notFound();
 const [user,access]=await Promise.all([getCurrentUser(),getWorkspaceCoreAccess()]);
 if(!user)redirect('/en/auth/sign-in?next=%2Fnewsroom%2Fnotifications');
 if(!access.allowed)notFound();
 const locale=await newsroomLocale(user),es=locale==='es',t=(en:string,sp:string)=>es?sp:en;
 const receiptsEnabled=actionReceiptsEnabled();
 return <div className="w-full min-w-0 space-y-4 px-3 py-4 sm:px-5">
  <header className="flex items-center gap-3"><span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-primary/10 text-primary"><Bell size={24}/></span><div><h1 className="font-headline text-2xl font-bold text-deep">{t('Notifications & inbox','Notificaciones y bandeja')}</h1><p className="text-sm text-muted-foreground">{t('Current action items within your access.','Acciones actuales dentro de su acceso.')}</p></div></header>
  <p className="text-xs text-muted-foreground">{t('Live workflow summaries, not a complete notification history. Each source displays up to five items; use its inbox for all pages. Story feedback read state remains in the editorial inbox.','Resúmenes actuales, no un historial completo de notificaciones. Cada fuente muestra hasta cinco elementos; consulte su bandeja para todas las páginas. El estado de lectura de comentarios editoriales se conserva en la bandeja editorial.')}</p>
  {receiptsEnabled&&<Link className="inline-flex rounded-lg border border-border bg-white px-3 py-2 text-sm font-medium text-primary" href="/newsroom/notifications/history">{t('My read history','Mi historial de lectura')}</Link>}
  <Suspense fallback={<p role="status" className="text-sm text-muted-foreground">{t('Loading current notifications…','Cargando notificaciones…')}</p>}><NotificationSources locale={locale} started={started}/></Suspense>
 </div>;
}
async function NotificationSources({locale,started}:{locale:Locale;started:number}){
 const es=locale==='es',t=(en:string,sp:string)=>es?sp:en;
 const date=(v:string)=>new Intl.DateTimeFormat(locale,{dateStyle:'medium',timeStyle:'short',timeZone:'America/Bogota'}).format(new Date(v));
 const base=(key:string,title:string,Icon:typeof Bell,tone:string,href:string):Section=>({key,title,Icon,tone,href,items:[],more:false,unavailable:false});
 const tasks:Promise<Section>[]=[];
 async function section(spec:Section,load:()=>Promise<{items:Item[];more:boolean}>):Promise<Section>{
  try{const data=await load();return {...spec,...data};}catch{return {...spec,unavailable:true};}
 }
 if(reviewInboxEnabled()){
  for(const mode of ['pending','unread'] as const){
   const href='/newsroom/reviews?mode='+mode;
   tasks.push(section(base(mode,mode==='pending'?t('Story review requests','Solicitudes de revisión de artículos'):t('Unread editorial feedback','Comentarios editoriales no leídos'),ClipboardCheck,'bg-violet-100 text-violet-800',href),async()=>{
    const data=await readReviewInbox(mode,0);
    return {items:data.items.slice(0,5).map(i=>({key:i.id,title:i.headline,detail:date(i.at)+(i.decision?' · '+(i.decision==='approved'?t('Approved','Aprobada'):i.decision==='rejected'?t('Rejected','Rechazada'):t('Changes requested','Cambios solicitados')):''),href:'/newsroom/stories/'+i.storyId+'/review?kind='+i.kind})),more:data.hasMore||data.items.length>5};
   }));
  }
 }
 const access=await getWorkspaceAccess();
 if(!access.allowed)notFound();
 if(workOverviewEnabled()&&access.nav.includes('workAssignments'))tasks.push(section(base('work',t('My deadlines and blocked work','Mis entregas y trabajo bloqueado'),Clock3,'bg-sky-100 text-sky-800','/newsroom/assignments?mode=personal'),async()=>{
  const data=await readWorkOverview('personal',null,true);
  return {items:data.items.slice(0,5).map(i=>({key:i.id,title:i.title,detail:date(i.dueAt)+' · '+(i.status==='blocked'?t('Blocked','Bloqueada'):Date.parse(i.dueAt)<Date.parse(data.asOf)?t('Overdue','Vencida'):t('Upcoming deadline','Próxima entrega')),href:'/newsroom/assignments?mode=personal&id='+i.id})),more:data.hasMore||data.items.length>5};
 }));
 if(access.nav.includes('polls'))tasks.push(section(base('polls',t('Poll review requests','Solicitudes de revisión de encuestas'),BarChart3,'bg-amber-100 text-amber-900','/newsroom/polls?view=review'),async()=>{
  // Use the existing permission-checked projection only; no private table reads.
  // Until the filtered RPC is implemented, the preview is intentionally bounded.
  const {page:data}=await readPollWorkspace(0,true),rows=data.items.filter(i=>i.status==='in_review');
  return {items:rows.slice(0,5).map(i=>({key:i.id,title:i.question,detail:i.canApprove?t('Ready for your review','Lista para su revisión'):t('Awaiting another authorized reviewer','Espera otro revisor autorizado'),href:'/newsroom/polls?view=review&page=0#poll-'+i.id})),more:data.hasMore||rows.length>5};
 }));
 if(access.nav.includes('comments'))tasks.push(section(base('comments',t('Pending reader comments','Comentarios de lectores pendientes'),MessageSquare,'bg-emerald-100 text-emerald-800','/newsroom/comments?view=comments&status=pending'),async()=>{
  const data=await readCommentQueue('pending',null,'',0);
  return {items:data.items.slice(0,5).map(i=>({key:i.id,title:i.headline,detail:date(i.createdAt),href:'/newsroom/comments?view=article&status=all&storyId='+i.storyId+'&commentId='+i.id})),more:data.hasMore||data.items.length>5};
 }));
 const totalsRequest=newsroomUnreadCounts();
 const sections=await Promise.all(tasks);
 const receiptsEnabled=actionReceiptsEnabled();
 const keys=sections.flatMap(s=>actionSource(s.key)?s.items.map(i=>({source:s.key as 'polls'|'comments'|'work',id:i.key})):[]);
 let receipts:ActionReceipt[]|null=null;
 if(receiptsEnabled){try{receipts=await readActionReceipts(keys);}catch{/* Do not invent unread state on failure. */}}
 const totals=await totalsRequest;
 const states=new Map((receipts??[]).map(r=>[receiptKey(r),r]));
 const unread=receipts?.filter(r=>r.readAt===null).length??0;
 const currentSections=receipts===null?sections:sections.map(s=>actionSource(s.key)?{...s,items:s.items.filter(i=>states.has(s.key+':'+i.key))}:s);
 reviewPerformanceMark('notifications',{totalMs:reviewPerformanceNow()-started});
 return <>
  {totals&&<p className="text-sm font-semibold text-deep">{t('Unread notifications across enabled receipt sources: ','Notificaciones no leídas en fuentes habilitadas: ')}{totals.total}</p>}
  {receiptsEnabled&&<p role="status" className="text-sm text-muted-foreground">{receipts===null?t('Read status unavailable.','Estado de lectura no disponible.'):t('Unread in displayed poll, comment and assignment previews: ','No leídos en las vistas de encuestas, comentarios y tareas: ')+unread}</p>}
  <div className="grid min-w-0 grid-cols-1 [overflow-wrap:anywhere] items-start gap-3 lg:grid-cols-2 2xl:grid-cols-3">
   {currentSections.map(({key,title,Icon,tone,href,items,more,unavailable})=><section key={key} className="min-w-0 space-y-3 rounded-2xl border border-border bg-white p-4"><div className="flex items-center gap-2"><span className={'flex h-9 w-9 shrink-0 items-center justify-center rounded-xl '+tone}><Icon size={17}/></span><h2 className="min-w-0 flex-1 font-semibold text-deep">{title}</h2><Link href={href} className="shrink-0 rounded-lg p-2 text-primary hover:bg-surface-muted" aria-label={t('Open source: ','Abrir fuente: ')+title}><ArrowRight size={16}/></Link></div>
    {unavailable?<p role="status" className="text-sm text-muted-foreground">{t('Could not verify this source. Open it to check.','No se pudo verificar esta fuente. Ábrala para comprobar.')}</p>:!items.length?<p className="text-sm text-muted-foreground">{t('No items in this preview.','No hay elementos en esta vista.')}</p>:<ul className="space-y-1">{items.map(i=><li key={i.key} className="flex min-w-0 items-center gap-2 rounded-xl bg-surface-muted/50 px-2 py-1"><Link href={i.href} className="block min-w-0 flex-1 rounded-lg px-1 py-1 hover:bg-surface-muted"><p className="break-words text-sm font-medium text-deep">{i.title}</p><p className="mt-0.5 text-xs text-muted-foreground">{i.detail}</p></Link>{states.has(key+':'+i.key)&&<ActionReadControl key={key+':'+i.key+':'+states.get(key+':'+i.key)!.revision} receipt={states.get(key+':'+i.key)!} locale={locale}/>}</li>)}</ul>}
    {more&&<p className="text-xs text-muted-foreground">{t('Partial preview; more source pages may be available.','Vista parcial; puede haber más páginas.')}</p>}
   </section>)}
   {access.nav.includes('reports')&&<Link href="/newsroom/reports" className="flex min-w-0 items-center gap-3 rounded-2xl border border-border bg-white p-4"><Flag size={20} className="text-primary"/><span className="font-semibold text-deep">{t('Open reader reports','Abrir denuncias de lectores')}</span><ArrowRight size={16} className="ml-auto"/></Link>}
   {access.nav.includes('schedule')&&<Link href="/newsroom/schedule?mode=attention&view=agenda" className="flex min-w-0 items-center gap-3 rounded-2xl border border-border bg-white p-4"><Clock3 size={20} className="text-primary"/><span className="font-semibold text-deep">{t('Editorial calendar alerts','Alertas del calendario editorial')}</span><ArrowRight size={16} className="ml-auto"/></Link>}
  </div>
  {!sections.length&&<p className="rounded-2xl border border-border bg-white p-4 text-sm text-muted-foreground">{t('No notification sources are enabled for your workspace.','No hay fuentes de notificaciones habilitadas para su espacio.')}</p>}
 </>;
}
