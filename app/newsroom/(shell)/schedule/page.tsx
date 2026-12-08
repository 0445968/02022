import {reviewPerformanceMark,reviewPerformanceNow} from '@/lib/services/review-performance';
import {NewsroomToolbarActions} from '@/components/editorial/newsroom-page-toolbar';
import {readWorkOverview,workOverviewEnabled,workAssignmentModes} from '@/lib/services/work-assignments';
import {resolveGlobalStaffPermissionsOnServer} from '@/lib/permissions/server';
import {WorkDeadlineList} from '@/components/editorial/WorkDeadlineList';
import {ASSIGNMENT_ACTIVITIES,type WorkOverviewRow,type WorkOverview} from '@/lib/permissions/standalone-assignment-contract';
import Link from 'next/link';
import {ChevronLeft,ChevronRight,RefreshCw} from 'lucide-react';
import {notFound,redirect} from 'next/navigation';
import {getRenderUser as getCurrentUser} from '@/lib/auth/session';
import {newsroomLocale} from '@/lib/services/newsroom-workspace';
import {canEnterEditorialCalendar,readEditorialCalendar} from '@/lib/services/editorial-calendar';
import {reviewedSchedulingEnabled} from '@/lib/services/reviewed-schedule';
import {DraftHttpError} from '@/lib/permissions/assigned-draft-http';
import type {CalendarItem,CalendarFilter,CalendarMode,CalendarPage} from '@/lib/permissions/editorial-calendar-contract';
import {CALENDAR_ZONES,calendarZone,calendarMonth,localDay,monthCells,monthRange,shiftMonth} from '@/lib/permissions/calendar-view';
import {visibleCalendarConflicts,calendarItemReasons} from '@/lib/permissions/calendar-alerts';
import {SchedulerHealthNotice} from '@/components/editorial/calendar/SchedulerHealthNotice';
import {CancelCalendarSchedule} from '@/components/editorial/calendar/CancelCalendarSchedule';
export const dynamic='force-dynamic';
export const metadata={robots:{index:false,follow:false},referrer:'no-referrer'};
export default async function SchedulePage(
 props:{searchParams: Promise<{month?:string;zone?:string;mode?:string;filter?:string;view?:string;page?:string;workPage?:string}>}
) {
 const started=reviewPerformanceNow();
 const searchParams = await props.searchParams;
 const user=await getCurrentUser();
 if(!user)redirect('/en/auth/sign-in?next=%2Fnewsroom%2Fschedule');
 const localeRequest=newsroomLocale(user);
 if(!(await canEnterEditorialCalendar()))notFound();
 const locale=await localeRequest,es=locale==='es';
 const zone=searchParams.zone??'America/Bogota';if(!calendarZone(zone))notFound();
 const month=searchParams.month??localDay(new Date(),zone).slice(0,7);
 const mode=searchParams.mode??'range',filter=searchParams.filter??'all',view=searchParams.view??'month',raw=searchParams.page??'0';
 if(!calendarMonth(month)||(mode!=='range'&&mode!=='attention')||(filter!=='all'&&filter!=='assignments'&&filter!=='publications')||(view!=='month'&&view!=='agenda')||typeof raw!=='string'||!/^\d{1,3}$/.test(raw)||Number(raw)>100)notFound();
 const page=Number(raw);
 let data:CalendarPage;
 try{data=await readEditorialCalendar({...monthRange(month,zone),mode:mode as CalendarMode,filter:filter as CalendarFilter,page});}
 catch(e){if(e instanceof DraftHttpError&&[403,404].includes(e.status))notFound();return <p role="alert" className="p-6 text-sm text-muted-foreground">{es?'No se pudo cargar el calendario. Actualice la página.':'Unable to load the calendar. Refresh the page.'}</p>;}
 const workPageRaw=searchParams.workPage??'0';
 if(!/^\d{1,3}$/.test(workPageRaw)||Number(workPageRaw)>100)notFound();
 const workPage=Number(workPageRaw);
 let work:WorkOverview|null=null,workError=false;
 if(workOverviewEnabled()&&filter!=='publications'){
  const [modes,calendarGrants]=await Promise.all([workAssignmentModes(),resolveGlobalStaffPermissionsOnServer(['calendar.view_team'])]);
  const workMode=modes.team&&calendarGrants.has('calendar.view_team')?'team':modes.personal?'personal':null;
  if(workMode)try{work=await readWorkOverview(workMode,mode==='attention'?null:monthRange(month,zone),mode==='attention',workPage);}catch{workError=true;}
 }
 const href=(changes:Record<string,string>={})=>'/newsroom/schedule?'+new URLSearchParams({month,zone,mode,filter,view,page:'0',workPage:'0',...changes}).toString();
 const fmt=new Intl.DateTimeFormat(locale,{timeZone:zone,dateStyle:'medium',timeStyle:'short'});
 const title=new Intl.DateTimeFormat(locale,{timeZone:'UTC',month:'long',year:'numeric'}).format(new Date(month+'-01T00:00:00Z'));
 const previous=shiftMonth(month,-1),next=shiftMonth(month,1),scheduling=reviewedSchedulingEnabled();
 const today=localDay(data.asOf,zone),todayMonth=today.slice(0,7);
 const dayItems=new Map<string,CalendarItem[]>();
 for(const item of data.items){if(item.dueAt){const key=localDay(item.dueAt,zone);dayItems.set(key,[...(dayItems.get(key)??[]),item]);}}
 const workDays=new Map<string,WorkOverviewRow[]>();
 for(const item of work?.items??[]){const day=localDay(item.dueAt,zone);workDays.set(day,[...(workDays.get(day)??[]),item]);}
 const workCard=(item:WorkOverviewRow)=><article key={'work:'+item.id} className="space-y-1 rounded-md border border-border border-l-2 border-l-primary bg-white p-2"><p className="text-xs text-muted-foreground">{es?'Trabajo':'Work'} · {ASSIGNMENT_ACTIVITIES.find(a=>a[0]===item.activity)?.[es?2:1]}{Date.parse(item.dueAt)<Date.parse(work?.asOf??'')?' · '+(es?'Vencido':'Overdue'):''}</p><Link prefetch={false} className="block break-words text-sm font-semibold text-deep hover:underline" href={'/newsroom/assignments?mode='+work?.mode+'&id='+item.id}>{item.title}</Link><time dateTime={item.dueAt} className="text-xs text-muted-foreground">{fmt.format(new Date(item.dueAt))}</time></article>;
 const label=(i:CalendarItem)=>{
  if(i.kind==='legacy')return es?'Programación anterior sin verificar':'Unverified legacy schedule';
  if(i.kind==='assignment'){
   const roles={author:es?'Autor':'Author',editor:es?'Editor':'Editor',reviewer:es?'Revisor':'Reviewer',copy:es?'Corrección':'Copy',visual:es?'Visual':'Visual'};
   return (i.assignmentType?roles[i.assignmentType]:'')+' · '+(es?'Entrega':'Deadline');
  }
  return i.state==='blocked'?(es?'Publicación bloqueada':'Publication blocked'):i.snapshotCurrent===false?(es?'Revisión desactualizada':'Review out of date'):(es?'En cola de publicación':'Queued for publication');
 };
 const time=(i:CalendarItem)=>i.dueAt?fmt.format(new Date(i.dueAt)):(es?'Sin fecha':'No date');
 const conflicts=visibleCalendarConflicts(data.items);
 const overdue=(i:CalendarItem)=>calendarItemReasons(i,data.asOf).includes('overdue');
 const card=(i:CalendarItem,compact=false)=><article key={i.kind+':'+i.id} className={'space-y-1 rounded-lg border border-border border-l-2 bg-white '+(i.kind==='publication'?'border-l-emerald-600':i.kind==='legacy'?'border-l-amber-500':'border-l-primary')+' '+(compact?'p-1.5':'p-3')}>
  <p className={'text-xs font-semibold '+(overdue(i)||i.state==='blocked'?'text-amber-800':'text-muted-foreground')}>{label(i)}{overdue(i)?' · '+(es?'Vencido':'Due / overdue'):''}</p>
  <Link prefetch={false} className="block break-words text-sm font-semibold text-deep hover:underline" href={'/newsroom/stories/'+i.storyId+'/preview'}>{i.headline}</Link>
  <p className="text-xs text-muted-foreground">{time(i)}</p>
  {i.kind==='assignment'&&(i.mine||i.assignee)&&<p className="break-words text-xs">{i.mine?(es?'Mi asignación':'My assignment'):i.assignee}</p>}
  {i.kind==='publication'&&<p className="text-xs">{i.source==='revision'?(es?'Cambios de artículo publicado':'Published story changes'):(es?'Borrador':'Draft')}{i.snapshotCurrent===false?' · '+(es?'Contenido ya no coincide':'Content no longer matches'):''}</p>}
  {calendarItemReasons(i,data.asOf).includes('soon')&&<p className="text-xs font-medium text-deep">{es?'En las próximas 48 horas':'Within 48 hours'}</p>}
  {conflicts.has(i.kind+':'+i.id)&&<p className="text-xs font-semibold text-deep">{es?'Posible conflicto: entrega al momento de publicación o después.':'Potential conflict: assignment due at or after queued publication.'}</p>}
  {i.kind==='publication'&&i.canCancel&&scheduling&&<CancelCalendarSchedule item={i} locale={locale}/>}
 </article>;
 const control="h-8 min-w-0 rounded-md border border-border bg-white px-2 text-xs hover:bg-surface-muted focus-visible:ring-2 focus-visible:ring-primary";
 reviewPerformanceMark('schedule',{totalMs:reviewPerformanceNow()-started});
 return <section className="flex min-h-full min-w-0 flex-col gap-2 px-3 py-3 sm:px-5">
  <header><h1 className="font-headline text-xl font-bold text-deep">{es?'Calendario editorial':'Editorial calendar'}</h1><p className="mt-1 text-xs text-muted-foreground">{es?'Entregas y publicaciones dentro de su acceso. Estar en cola no garantiza la ejecución automática.':'Deadlines and publication queues within your access. A queued item does not guarantee automatic execution.'}</p></header>
  <SchedulerHealthNotice locale={locale} compact/>
  <NewsroomToolbarActions><form method="get" action="/newsroom/schedule" aria-label={es?'Controles del calendario':'Calendar controls'} className="mt-2 flex min-w-0 flex-wrap items-center gap-1.5">
   <div className="flex shrink-0 items-center gap-1">
    {mode==='range'&&calendarMonth(previous)&&<Link prefetch={false} className={control+' inline-flex items-center'} href={href({month:previous})} aria-label={es?'Mes anterior':'Previous month'} title={es?'Mes anterior':'Previous month'}><ChevronLeft size={16}/></Link>}
    <h2 className="text-sm font-semibold capitalize text-deep">{mode==='range'?title:(es?'Requiere atención':'Needs attention')}</h2>
    {mode==='range'&&calendarMonth(next)&&<Link prefetch={false} className={control+' inline-flex items-center'} href={href({month:next})} aria-label={es?'Mes siguiente':'Next month'} title={es?'Mes siguiente':'Next month'}><ChevronRight size={16}/></Link>}
   </div>
   <Link prefetch={false} href={href({month:todayMonth,mode:'range'})} className={control+' inline-flex items-center'}>{es?'Hoy':'Today'}</Link>
   <label className="min-w-0"><span className="sr-only">{es?'Mes':'Month'}</span><input className={control+' max-w-[9rem]'} type="month" name="month" min="2000-01" max="2100-12" defaultValue={month} required/></label>
   <label className="min-w-0"><span className="sr-only">{es?'Zona horaria':'Time zone'}</span><select className={control+' max-w-[9rem] pr-6'} name="zone" defaultValue={zone}>{CALENDAR_ZONES.map(z=><option key={z} value={z}>{z}</option>)}</select></label>
   <label><span className="sr-only">{es?'Tipo':'Type'}</span><select className={control+' pr-6'} name="filter" defaultValue={filter}><option value="all">{es?'Todo':'All'}</option><option value="assignments">{es?'Asignaciones':'Assignments'}</option><option value="publications">{es?'Publicaciones':'Publications'}</option></select></label>
   <label><span className="sr-only">{es?'Modo':'Mode'}</span><select className={control+' max-w-[9rem] pr-6'} name="mode" defaultValue={mode}><option value="range">{es?'Mes elegido':'Selected month'}</option><option value="attention">{es?'Requiere atención':'Needs attention'}</option></select></label>
   <label><span className="sr-only">{es?'Vista':'View'}</span><select className={control+' pr-6'} name="view" defaultValue={view}><option value="month">{es?'Calendario':'Calendar'}</option><option value="agenda">Agenda</option></select></label>
   <button className="h-8 rounded-md bg-deep px-3 text-xs font-semibold text-white" type="submit">{es?'Aplicar':'Apply'}</button>
   <Link prefetch={false} className={control+' inline-flex shrink-0 items-center'} href={href({page:String(page),workPage:String(workPage)})} aria-label={es?'Actualizar':'Refresh'} title={es?'Actualizar':'Refresh'}><RefreshCw size={14}/></Link>
  </form></NewsroomToolbarActions>
  <p className="text-xs text-muted-foreground">{zone} · {es?'Datos al':'As of'} {fmt.format(new Date(data.asOf))}. {es?'Página':'Page'} {page+1}{data.hasMore?(es?' · Hay más resultados':' · More results available'):''}. {es?'Solo se muestran los elementos de esta página.':'Only items on this page are displayed.'}</p>
  {conflicts.size>0&&<p role="status" className="rounded-[6px] border border-border bg-white p-3 text-xs text-deep">{es?'Se comprobaron las entregas y publicaciones accesibles del mismo artículo, incluso fuera de esta página o intervalo. Es un aviso, no una comprobación de todas las dependencias.':'Accessible same-story deadlines and publication queues were checked, including outside this page or date range. This is advisory, not a check of all dependencies.'}</p>}
  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground" aria-label={es?'Leyenda del calendario':'Calendar legend'}>{[['bg-primary',es?'Asignaciones':'Assignments'],['bg-emerald-600',es?'Publicaciones':'Publications'],['bg-amber-500',es?'Programación anterior':'Legacy schedules']].map(([color,name])=><span key={name} className="inline-flex items-center gap-1.5"><span className={'h-2 w-2 rounded-sm '+color}/>{name}</span>)}</div>
  {data.items.length===0&&!(work?.items.length)&&<p className="px-1 text-xs text-muted-foreground">{es?'No hay elementos en esta página.':'No items on this page.'}</p>}
  {mode==='range'&&view==='month'&&<p className="text-xs text-muted-foreground lg:hidden">{es?'Deslice el calendario o seleccione Agenda.':'Scroll the calendar sideways or select Agenda.'}</p>}
  {mode==='range'&&view==='month'&&<div role="region" aria-label={es?'Calendario mensual':'Monthly calendar'} tabIndex={0} className="min-h-0 max-w-full flex-1 overflow-x-auto focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"><div style={{gridTemplateRows:"auto repeat("+monthCells(month).length/7+", minmax(0,1fr))"}} className="grid min-w-[840px] grid-cols-7 gap-px rounded-lg border border-border bg-border lg:h-[max(400px,calc(100dvh-240px))]">
    {Array.from({length:7},(_,d)=>new Intl.DateTimeFormat(locale,{weekday:'short',timeZone:'UTC'}).format(new Date(Date.UTC(2026,0,5+d)))).map(d=><div key={d} className="bg-surface-muted p-2 text-xs font-semibold">{d}</div>)}
    {monthCells(month).map((day,index)=><div key={day??'empty-'+index} className={'min-h-[80px] min-w-0 space-y-1 overflow-y-auto p-1 lg:min-h-0 '+(!day?'bg-surface-muted':day===today?'bg-primary/5':'bg-white')} tabIndex={day&&((dayItems.get(day)?.length??0)+(workDays.get(day)?.length??0))>0?0:undefined} aria-label={day??undefined}>{day&&<><p className="px-1 text-xs font-semibold text-muted-foreground"><span aria-current={day===today?'date':undefined} className={day===today?'inline-flex h-6 w-6 items-center justify-center rounded-md bg-deep text-white':''}>{Number(day.slice(-2))}</span></p>{(dayItems.get(day)??[]).map(i=>card(i,true))}{(workDays.get(day)??[]).map(workCard)}</>}</div>)}
   </div></div>}
  {(mode==='attention'||view==='agenda')&&<div className="grid gap-2 md:grid-cols-2">{data.items.map(i=>card(i))}</div>}
  {workError&&<p role="alert" className="text-xs text-muted-foreground">{es?'No se pudieron cargar las entregas de trabajo.':'Work deadlines unavailable.'}</p>}
  {work&&<section className="rounded-lg border border-border bg-white p-3"><h2 className="text-sm font-semibold text-deep">{es?'Entregas de asignaciones independientes':'Standalone assignment deadlines'} · {work.mode==='team'?(es?'Equipo':'Team'):(es?'Personal':'Personal')}</h2>{mode==='range'&&view==='month'?<p className="mt-1 text-xs text-muted-foreground">{es?'Las entregas de esta página aparecen en el calendario mensual.':'Work deadlines on this page appear in the monthly calendar.'}</p>:<WorkDeadlineList rows={work.items} locale={locale} mode={work.mode} zone={zone}/>}<nav className="mt-2 flex gap-3 text-xs" aria-label={es?'Páginas de entregas':'Work deadline pages'}>{workPage>0&&<Link className={control} href={href({page:String(page),workPage:String(workPage-1)})}>{es?'Anterior':'Previous'}</Link>}{work.hasMore&&<Link className={control} href={href({page:String(page),workPage:String(workPage+1)})}>{es?'Siguiente':'Next'}</Link>}</nav></section>}
  <nav aria-label={es?'Páginas del calendario':'Calendar pages'} className="flex gap-3">{page>0&&<Link prefetch={false} className={control} href={href({page:String(page-1),workPage:String(workPage)})}>{es?'Página anterior':'Previous page'}</Link>}{data.hasMore&&<Link prefetch={false} className={control} href={href({page:String(page+1),workPage:String(workPage)})}>{es?'Página siguiente':'Next page'}</Link>}</nav>
 </section>;
}
