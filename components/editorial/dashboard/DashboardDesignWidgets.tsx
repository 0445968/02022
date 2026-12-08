import Link from 'next/link';
import {Suspense} from 'react';
import {Clock3,CheckCircle2,EyeOff,Trash2} from '@/components/icons/solar-icons';
import {WidgetScrollArea} from './WidgetScrollArea';
import {WidgetArrow} from './WidgetArrow';
import {TrendingArticles} from './TrendingArticles';
import {DEFAULT_READER_AVATAR} from '@/lib/public-reader-avatar';
import {WorkAssignmentSummary} from './WorkAssignmentSummary';
import {StorageHistoryDots} from './StorageHistoryDots';
import {TranslationUsage} from './TranslationUsage';
import {workOverviewEnabled} from '@/lib/services/work-assignments';
import {translationUsageEnabled} from '@/lib/services/translation-budget';
import {readCommentQueue} from '@/lib/services/comment-moderation';
import {MyStories} from './MyStories';
import {DashboardCalendar} from './DashboardCalendar';
import type {WorkspaceAccess} from '@/lib/permissions/workspace-policy';
import type {TrendingArticle} from '@/lib/services/newsroom-analytics';
import type {LibraryMetrics} from '@/lib/services/dashboard-metrics';
import type {Locale} from '@/types';
async function CommentsWidget({queueRequest,render}:{queueRequest:Promise<Awaited<ReturnType<typeof readCommentQueue>>|null>;render:(queue:Awaited<ReturnType<typeof readCommentQueue>>|null)=>React.ReactNode}){
 const queue=await queueRequest;
 return render(queue);
}
export function DashboardDesignWidgets({locale,mode,owner,access,library,trending,accountKey,demo=false,calendarMonth}:{locale:Locale;calendarMonth?:string;accountKey:string;mode?:'team'|'personal';owner:boolean;access:WorkspaceAccess;library:LibraryMetrics|null;trending:TrendingArticle[]|null;demo?:boolean}){
 const es=locale==='es',t=(en:string,sp:string)=>es?sp:en,personal=mode==='personal';
 const comments=access.nav.includes('comments')&&!personal;
 const queueRequest=comments?readCommentQueue('all',null,'',0).catch(()=>null):Promise.resolve(null);
 const loading=(label:string,lower=false)=><section role="status" className={'min-w-0 rounded-xl border border-border/70 bg-surface p-3 '+(lower?'ct-dashboard-lower-card':'')} data-widget-tall={lower?undefined:true}><span className="sr-only">{t('Loading ','Cargando ')+label}</span><div aria-hidden className="space-y-3 motion-safe:animate-pulse"><div className="h-4 w-24 rounded bg-surface-muted"/>{[0,1,2,3].map(i=><div key={i} className="h-8 rounded-md bg-surface-muted"/>)}</div></section>;
 const panel='flex min-w-0 flex-col rounded-xl border border-border/70 bg-surface p-3';
 const empty=t('Data unavailable for this view.','Datos no disponibles para esta vista.');
 const mib=(n:number)=>new Intl.NumberFormat(locale,{maximumFractionDigits:2}).format(n/1048576)+' MiB';
 const noRows=t('No accessible items.','No hay elementos accesibles.');
 function card(title:string,body:React.ReactNode,href?:string,compact?:string,scroll=false){return <section data-dashboard-compact={compact} data-widget-tall={scroll?true:undefined} className={panel}><div className="mb-2 flex min-h-7 items-center justify-between gap-2"><h2 className="ct-widget-heading text-sm font-semibold">{title}</h2>{href&&<WidgetArrow href={href} label={t('Open ','Abrir ')+title}/>}</div>{scroll?<WidgetScrollArea label={title}>{body}</WidgetScrollArea>:body}</section>;}
 function commentStatus(status:'pending'|'published'|'hidden'|'deleted'){
  const {Icon,label,tone}=({pending:{Icon:Clock3,label:t('Pending','Pendiente'),tone:'text-amber-600'},published:{Icon:CheckCircle2,label:t('Published','Publicado'),tone:'text-emerald-700'},hidden:{Icon:EyeOff,label:t('Hidden','Oculto'),tone:'text-muted-foreground'},deleted:{Icon:Trash2,label:t('Deleted','Eliminado'),tone:'text-breaking'}})[status];
  return <span data-comment-status={status} title={label} role="img" aria-label={label} className={'inline-flex h-4 w-4 shrink-0 items-center justify-center '+tone}><Icon size={13} aria-hidden/></span>;
 }
 function commentBody(body:string,status:'pending'|'published'|'hidden'|'deleted'){return <div className="mt-0.5 flex min-w-0 items-center gap-1.5"><p data-comment-excerpt className="min-w-0 flex-1 truncate text-xs text-foreground" title={body}>{body}</p>{commentStatus(status)}</div>;}
 const sampleComments=[['Mariana R.','Community library expands its weekend program','Great to see more spaces for young readers.'],['Daniel P.','Island heritage festival returns in December','I hope the schedule includes local musicians.'],['Ana M.','New coastal conservation initiative','Thank you for covering this important project.'],
 ['Luis C.','Community garden opens to volunteers','I would love to join the next planting day.'],
 ['Sofia V.','Local artists exhibit at the cultural center','Wonderful to see these artists getting recognition.'],
 ['Mateo G.','New ferry schedule announced','Will the weekend departures change too?'],
 ['Isabel T.','Youth sports program welcomes new teams','This is excellent news for our young athletes.'],
 ['Carlos B.','A guide to the island’s walking trails','The coastal trail is one of my favorites.'],
 ['Elena F.','Market vendors prepare for holiday season','Looking forward to visiting the market.'],
 ['Diego H.','Schools launch reading initiative','Great program for the students.'],
 ['Camila D.','Community recycling project expands','Where can residents find the collection points?'],
 ['Jorge S.','Local musicians share their stories','Please keep highlighting local talent.'],
 ['Valeria N.','Weekend weather and events guide','Thanks for the useful roundup.'],
 ['Nicolas A.','Heritage archive adds oral histories','These interviews are valuable for future generations.'],
 ['Lucia E.','Public transport improvements proposed','Hope the new routes serve more neighborhoods.'],
 ['Andres P.','Small businesses launch holiday fair','A good opportunity to support local vendors.'],
 ['Paula M.','Coastal cleanup brings residents together','It was lovely to see everyone working together.'],
 ['Samuel R.','Island schools celebrate science week','Congratulations to the students.'],
 ['Gabriela L.','Community health workshops announced','Could you share the registration details?'],
 ['Martin O.','Local food festival returns','Looking forward to trying the new dishes.']];
 const text=(value:string)=><p className="text-xs text-muted-foreground">{value}</p>;
 const renderComments=(queue:Awaited<ReturnType<typeof readCommentQueue>>|null)=>card(t('Latest comments','Últimos comentarios'),(queue?.items.length||(demo&&comments))?<ul className="divide-y divide-border">{(queue?.items??[]).slice(0,20).map(i=><li key={i.id} className="ct-widget-list-item"><Link data-widget-row-link href={'/newsroom/comments?view=article&status=all&storyId='+i.storyId+'&commentId='+i.id} className="ct-widget-row flex items-start gap-2 py-3"><img src={DEFAULT_READER_AVATAR} alt="" width={24} height={24} className="h-6 w-6 shrink-0 rounded-full object-cover"/><div className="min-w-0 flex-1"><p className="text-xs leading-snug"><span className="mr-1.5 font-semibold text-foreground">{i.author||t('Anonymous','Anónimo')}</span><span className="font-medium text-deep">{i.headline}</span></p>{commentBody(i.body,i.status)}</div></Link></li>)}{demo&&comments&&sampleComments.slice(0,Math.max(0,20-(queue?.items.length??0))).map(([name,headline,body])=><li key={name} className="ct-widget-list-item"><div data-review-sample className="ct-widget-row flex items-start gap-2 py-3"><img src={DEFAULT_READER_AVATAR} alt="" width={24} height={24} className="h-6 w-6 shrink-0 rounded-full object-cover"/><div className="min-w-0 flex-1"><p className="text-xs leading-snug"><strong>{name}</strong> · <span className="font-medium text-deep">{headline}</span></p>{commentBody(body,'published')}</div></div></li>)}</ul>:text(queue?noRows:empty),comments?'/newsroom/comments':undefined,undefined,true);
 return <div data-dashboard-widget-grid className="mt-3 grid min-w-0 items-stretch gap-2 [&>section]:mt-0 [&>section]:min-w-0" style={{gridTemplateColumns:'repeat(auto-fit,minmax(min(100%,max(290px,calc((100% - 1rem) / 3))),1fr))'}}>
 <Suspense fallback={loading(t('My Stories','Mis artículos'),true)}><MyStories locale={locale} demo={demo}/></Suspense>
 <div data-dashboard-split className="grid min-w-0 grid-cols-2 items-stretch gap-2">
 {card(t('Library storage','Almacenamiento de biblioteca'),library&&(!demo||library.inventory.some(b=>b.knownBytes>0))?<div className="space-y-1.5"><p className="text-xl font-semibold tabular-nums text-deep">{mib(library.inventory.reduce((sum,b)=>sum+b.knownBytes,0))}</p>{library.inventory.map(b=><div key={b.bucket}><div className="flex justify-between gap-2 text-[11px]"><span>{b.bucket==='media'?t('Public library','Biblioteca pública'):b.bucket==='article-audio'?t('Private audio','Audio privado'):t('Private drafts','Borradores privados')}</span><span>{mib(b.knownBytes)}</span></div><progress className="ct-storage-progress block h-1.5 w-full" value={b.knownBytes} max={Math.max(1,library.inventory.reduce((sum,x)=>sum+x.knownBytes,0))} aria-label={b.bucket}/></div>)}<details className="text-[10px] text-muted-foreground"><summary className="cursor-pointer">{t('Storage details','Detalles de almacenamiento')}</summary><p className="my-1">{t('Recorded object bytes, not plan quota.','Bytes registrados, no cuota del plan.')}</p><p>{library.knownCount}/{library.assetCount} {t('assets with known size','archivos con tamaño conocido')} · {library.unknownCount} {t('unknown','desconocidos')}</p><StorageHistoryDots scope={accountKey+':team'} bytes={library.inventory.reduce((sum,b)=>sum+b.knownBytes,0)} locale={locale}/></details></div>:demo&&access.nav.includes('media')?<div data-review-sample className="space-y-1.5"><p className="text-xl font-semibold tabular-nums text-deep">486 MiB</p>{[['Public library',352],['Private drafts',94],['Private audio',40]].map(([label,bytes])=><div key={label}><div className="flex justify-between gap-2 text-[11px]"><span>{label}</span><span>{bytes} MiB</span></div><progress className="ct-storage-progress block h-1.5 w-full" value={Number(bytes)} max={486} aria-label={String(label)}/></div>)}</div>:text(t('Storage usage is not yet available for this view.','El uso de almacenamiento aún no está disponible para esta vista.')),access.nav.includes('media')?'/newsroom/media':undefined,'library')}
 {owner&&!personal&&(translationUsageEnabled()||demo)?<Suspense fallback={loading(t('Azure usage','Uso de Azure'),true)}><TranslationUsage locale={locale} compact demo={demo}/></Suspense>:card(t('Azure usage','Uso de Azure'),text(empty))}
 </div>
 <Suspense fallback={loading(t('Calendar','Calendario'),true)}><DashboardCalendar locale={locale} requestedMonth={calendarMonth} personal={personal} demo={demo}/></Suspense>
 {access.nav.includes('workAssignments')&&workOverviewEnabled()?<Suspense fallback={loading(t('Assignments','Asignaciones'))}><WorkAssignmentSummary locale={locale} mode={mode} compact demo={demo}/></Suspense>:card(t('Assignments','Asignaciones'),text(empty),undefined,undefined,true)}
 <Suspense fallback={loading(t('Latest comments','Últimos comentarios'))}><CommentsWidget queueRequest={queueRequest} render={renderComments}/></Suspense>
 <TrendingArticles locale={locale} articles={trending} demo={demo} showArrow={owner&&!personal} canViewStories={access.viewStories}/>
 </div>;
}
