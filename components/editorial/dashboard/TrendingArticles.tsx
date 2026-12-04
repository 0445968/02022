import Link from 'next/link';
import {Eye,Bookmark,Heart,MessageSquare,ImageOff} from 'lucide-react';
import type {TrendingArticle} from '@/lib/services/newsroom-analytics';
import type {Locale} from '@/types';
import {WidgetArrow} from './WidgetArrow';
const examples=[
 {headline:'Community library expands its weekend program',headlineEs:'La biblioteca comunitaria amplía su programa de fin de semana',category:'Community',categoryEs:'Comunidad',views:2480,bookmarks:34,favorites:72,comments:18},
 {headline:'Island heritage festival returns in December',headlineEs:'El festival del patrimonio isleño regresa en diciembre',category:'Culture',categoryEs:'Cultura',views:1892,bookmarks:27,favorites:54,comments:12},
 {headline:'New coastal conservation initiative',headlineEs:'Nueva iniciativa de conservación costera',category:'Environment',categoryEs:'Medio ambiente',views:1346,bookmarks:19,favorites:36,comments:8},
];
export function TrendingArticles({locale,articles,demo=false,showArrow=false,canViewStories=true}:{locale:Locale;articles:TrendingArticle[]|null;demo?:boolean;showArrow?:boolean;canViewStories?:boolean}){
 const es=locale==='es',t=(en:string,sp:string)=>es?sp:en,fmt=new Intl.NumberFormat(locale);
 const samples=demo?examples.slice(0,Math.max(0,3-(articles?.length??0))):[];
 function counts(views:number,bookmarks:number|null,favorites:number|null,comments:number|null){
  return <div className="mt-1.5 flex flex-wrap items-center gap-1.5">{[
   {Icon:Eye,label:t('Views','Visitas'),value:views},{Icon:Bookmark,label:t('Bookmarks','Guardados'),value:bookmarks},{Icon:Heart,label:t('Favorites','Favoritos'),value:favorites},{Icon:MessageSquare,label:t('Comments','Comentarios'),value:comments}
  ].map(({Icon,label,value})=><span key={label} title={label+(value===null?' · '+t('Unavailable','No disponible'):'')} aria-label={label+': '+(value===null?t('Unavailable','No disponible'):fmt.format(value))} className="inline-flex items-center gap-1 rounded-full bg-surface-subtle px-2 py-0.5 text-[11px] tabular-nums text-foreground"><Icon size={13} className="text-muted-foreground" aria-hidden/>{value===null?'—':fmt.format(value)}</span>)}</div>;
 }
 return <section id="trending-articles" data-trending-widget className="min-w-0 rounded-xl border border-border/70 bg-surface p-3">
  <div className="mb-2 flex min-h-7 items-center justify-between gap-2"><h2 className="ct-widget-heading text-sm font-semibold">{t('Trending articles','Artículos populares')}</h2><div className="flex items-center gap-1">{samples.length>0&&<span data-review-sample className="text-[10px] text-muted-foreground">{t('Sample','Ejemplo')}</span>}{showArrow&&canViewStories&&<WidgetArrow href="/newsroom/stories#trending-articles" label={t('Open trending articles in Stories','Abrir artículos populares en Historias')}/>}</div></div>
  {(articles?.length||samples.length)?<><p className="mb-1 text-[10px] text-muted-foreground">{t('Last 30 days','Últimos 30 días')}</p><ul className="divide-y divide-border">
   {(articles??[]).slice(0,4).map(s=><li key={s.id} className="flex items-start gap-2 py-2"><span className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-surface-muted">{s.imageUrl?<img src={s.imageUrl} alt="" loading="lazy" className="h-full w-full object-cover"/>:<ImageOff size={18} className="text-muted-foreground"/>}</span><div className="min-w-0 flex-1"><Link href={'/newsroom/stories/'+s.id+'/preview'} className="line-clamp-2 text-sm font-medium leading-snug text-deep hover:underline">{s.headline}</Link>{s.author&&<p className="mt-0.5 text-[11px] text-muted-foreground">{t('By','Por')} {s.author}</p>}{(es?s.categoryEs:s.categoryEn)&&<span className="mt-1 inline-block rounded bg-deep px-1.5 py-0.5 text-[10px] font-medium text-white">{es?s.categoryEs:s.categoryEn}</span>}{counts(s.pageviews,null,null,null)}</div></li>)}
   {samples.map(s=><li key={s.headline} data-review-sample className="flex items-start gap-2 py-2"><span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-lg bg-surface-muted"><ImageOff size={18} className="text-muted-foreground"/></span><div className="min-w-0 flex-1"><p className="text-sm font-medium leading-snug text-deep">{es?s.headlineEs:s.headline}</p><span className="mt-1 inline-block rounded bg-deep px-1.5 py-0.5 text-[10px] font-medium text-white">{es?s.categoryEs:s.category}</span>{counts(s.views,s.bookmarks,s.favorites,s.comments)}</div></li>)}
  </ul></>:<p className="text-xs text-muted-foreground">{articles===null?t('Readership analytics unavailable.','Estadísticas de lectura no disponibles.'):t('No eligible article views in this period.','No hay visitas de artículos elegibles en este período.')}</p>}
 </section>;
}
