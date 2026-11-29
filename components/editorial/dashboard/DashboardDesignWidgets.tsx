import Link from 'next/link';
import {WorkAssignmentSummary} from './WorkAssignmentSummary';
import {TranslationUsage} from './TranslationUsage';
import {workOverviewEnabled} from '@/lib/services/work-assignments';
import {translationUsageEnabled} from '@/lib/services/translation-budget';
import {readCommentQueue} from '@/lib/services/comment-moderation';
import {readReviewInbox,reviewInboxEnabled} from '@/lib/services/review-inbox';
import type {WorkspaceAccess} from '@/lib/permissions/workspace-policy';
import type {TrendingArticle} from '@/lib/services/newsroom-analytics';
import type {LibraryMetrics} from '@/lib/services/dashboard-metrics';
import type {Locale} from '@/types';
export async function DashboardDesignWidgets({locale,mode,owner,access,library,trending}:{locale:Locale;mode?:'team'|'personal';owner:boolean;access:WorkspaceAccess;library:LibraryMetrics|null;trending:TrendingArticle[]|null}){
 const es=locale==='es',t=(en:string,sp:string)=>es?sp:en,personal=mode==='personal';
 const comments=access.nav.includes('comments')&&!personal;
 const review=reviewInboxEnabled();
 const [queue,inbox]=await Promise.all([
  comments?readCommentQueue('all',null,'',0).catch(()=>null):Promise.resolve(null),
  review?readReviewInbox(personal?'feedback':'pending',0).catch(()=>null):Promise.resolve(null)
 ]);
 const panel='flex min-w-0 flex-col rounded-xl border border-border/70 bg-white p-3';
 const empty=t('Data unavailable for this view.','Datos no disponibles para esta vista.');
 const mib=(n:number)=>new Intl.NumberFormat(locale,{maximumFractionDigits:2}).format(n/1048576)+' MiB';
 const noRows=t('No accessible items.','No hay elementos accesibles.');
 function card(title:string,body:React.ReactNode,href?:string){return <section className={panel}><div className="mb-2 flex items-center justify-between gap-2"><h2 className="text-sm font-semibold text-deep">{title}</h2>{href&&<Link className="text-xs font-medium text-primary hover:underline" href={href}>{t('View all','Ver todo')}</Link>}</div>{body}</section>;}
 const text=(value:string)=><p className="text-xs text-muted-foreground">{value}</p>;
 return <div className="mt-3 grid min-w-0 items-stretch gap-2 md:grid-cols-2 xl:grid-cols-3 [&>section]:mt-0 [&>section]:min-w-0">
 {access.nav.includes('workAssignments')&&workOverviewEnabled()?<WorkAssignmentSummary locale={locale} mode={mode} compact/>:card(t('Assignments','Asignaciones'),text(empty))}
 {card(t('Latest comments','Últimos comentarios'),queue?queue.items.length?<ul className="divide-y divide-border">{queue.items.slice(0,3).map(i=><li key={i.id} className="py-1.5"><Link className="block truncate text-sm font-medium text-deep hover:underline" href={'/newsroom/comments?view=article&status=all&storyId='+i.storyId+'&commentId='+i.id}>{i.headline}</Link><span className="text-xs text-muted-foreground">{i.status}</span></li>)}</ul>:text(noRows):text(empty),comments?'/newsroom/comments':undefined)}
 {card(t('Trending articles','Artículos populares'),trending===null?text(t('Readership analytics unavailable.','Estadísticas de lectura no disponibles.')):trending.length?<div className="space-y-2"><p className="text-xs text-muted-foreground">{t('Public articles · page views · last 30 days','Artículos públicos · visitas a páginas · últimos 30 días')}</p><ul className="divide-y divide-border">{trending.slice(0,4).map((s,i)=><li key={s.id} className="flex items-center gap-2 py-1.5"><span className="text-xs text-muted-foreground">{i+1}</span><Link href={'/newsroom/stories/'+s.id+'/preview'} className="min-w-0 flex-1 truncate text-sm font-medium text-deep hover:underline">{s.headline}</Link><span className="text-xs tabular-nums">{new Intl.NumberFormat(locale).format(s.pageviews)}</span></li>)}</ul></div>:text(t('No eligible article views in this period.','No hay visitas de artículos elegibles en este período.')))}
 {card(t('Library storage','Almacenamiento de biblioteca'),library?<div className="space-y-2"><p className="text-2xl font-semibold tabular-nums text-deep">{mib(library.inventory.reduce((sum,b)=>sum+b.knownBytes,0))}</p><p className="text-xs text-muted-foreground">{t('Recorded object bytes, not plan quota.','Bytes registrados, no cuota del plan.')}</p>{library.inventory.map(b=><div key={b.bucket} className="space-y-1"><div className="flex items-center justify-between gap-2 text-xs"><span>{b.bucket==='media'?t('Public library','Biblioteca pública'):b.bucket==='article-audio'?t('Private audio','Audio privado'):t('Private drafts','Borradores privados')}</span><span>{mib(b.knownBytes)}</span></div><progress className="h-2 w-full accent-primary" value={b.knownBytes} max={Math.max(1,library.inventory.reduce((sum,x)=>sum+x.knownBytes,0))} aria-label={b.bucket}/><p className="text-[10px] text-muted-foreground">{b.knownCount}/{b.objectCount} {t('objects with known size','objetos con tamaño conocido')}</p></div>)}<details className="text-xs"><summary className="cursor-pointer text-muted-foreground">{t('Asset metadata details','Detalles de metadatos')}</summary><p className="mt-1 text-xs font-medium">{t('Recorded asset metadata','Metadatos de archivos registrados')}: {mib(library.knownBytes)}</p><p className="text-xs text-muted-foreground">{t('Recorded asset sizes, not provider billing or quota.','Tamaños registrados, no facturación ni cuota del proveedor.')}</p><progress className="h-2 w-full accent-primary" value={library.knownCount} max={Math.max(library.assetCount,1)} aria-label={t('Assets with recorded sizes','Archivos con tamaños registrados')}/><p className="text-xs text-muted-foreground">{library.knownCount}/{library.assetCount} {t('assets with known size','archivos con tamaño conocido')} · {library.unknownCount} {t('unknown','desconocidos')}</p></details></div>:text(t('Storage usage is not yet available for this view.','El uso de almacenamiento aún no está disponible para esta vista.')),access.nav.includes('media')?'/newsroom/media':undefined)}
 {owner&&!personal&&translationUsageEnabled()?<TranslationUsage locale={locale} compact/>:card(t('Azure usage','Uso de Azure'),text(empty))}
 {card(personal?t('My review feedback','Mis revisiones'):t('Pending review','Revisión pendiente'),inbox?inbox.items.length?<ul className="divide-y divide-border">{inbox.items.slice(0,3).map(i=><li key={i.id} className="py-1.5"><Link className="block truncate text-sm font-medium text-deep hover:underline" href={'/newsroom/stories/'+i.storyId+'/review?kind='+i.kind}>{i.headline}</Link></li>)}</ul>:text(noRows):text(empty),review?'/newsroom/reviews?mode='+(personal?'feedback':'pending'):undefined)}
 </div>;
}
