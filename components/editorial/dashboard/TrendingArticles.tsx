import Link from 'next/link';
import {Eye,Bookmark,Heart,MessageSquare,ImageOff,ArrowUp,ArrowDown,Minus} from 'lucide-react';
import type {TrendingArticle} from '@/lib/services/newsroom-analytics';
import type {Locale} from '@/types';
import {WidgetArrow} from './WidgetArrow';
const examples=[
 {headline:'Community library expands its weekend program',headlineEs:'La biblioteca comunitaria amplía su programa de fin de semana',category:'Community',categoryEs:'Comunidad',views:2480,bookmarks:34,favorites:72,comments:18,movement:2},
 {headline:'Island heritage festival returns in December',headlineEs:'El festival del patrimonio isleño regresa en diciembre',category:'Culture',categoryEs:'Cultura',views:1892,bookmarks:27,favorites:54,comments:12,movement:-1},
 {headline:'New coastal conservation initiative',headlineEs:'Nueva iniciativa de conservación costera',category:'Environment',categoryEs:'Medio ambiente',views:1346,bookmarks:19,favorites:36,comments:8,movement:1},
];
export function TrendingArticles({locale,articles,demo=false,showArrow=false,canViewStories=true}:{locale:Locale;articles:TrendingArticle[]|null;demo?:boolean;showArrow?:boolean;canViewStories?:boolean}){
 const es=locale==='es',t=(en:string,sp:string)=>es?sp:en,fmt=new Intl.NumberFormat(locale);
 const samples=demo?examples.slice(0,Math.max(0,3-(articles?.length??0))):[];
 function rank(number:number){return <span data-trending-rank className="ct-trending-rank" aria-label={t('Rank ','Puesto ')+number}><span aria-hidden>{number}.</span></span>;}
 function movement(value:number|null){
  const Icon=value===null||value===0?Minus:value>0?ArrowUp:ArrowDown;
  const label=value===null?t('24-hour rank change unavailable','Cambio de puesto en 24 horas no disponible'):value===0?t('No change in 24 hours','Sin cambio en 24 horas'):(value>0?t('Up ','Subió '):t('Down ','Bajó '))+Math.abs(value)+t(' places in 24 hours',' puestos en 24 horas');
  return <span data-rank-movement title={label} aria-label={label} role="img" className={'ml-auto inline-flex shrink-0 items-center gap-0.5 self-center text-xs font-semibold tabular-nums '+(value===null||value===0?'text-muted-foreground':value>0?'text-emerald-700':'text-red-700')}><Icon size={13} aria-hidden/>{value===null?<span>—</span>:Math.abs(value)}</span>;
 }
 function counts(views:number,bookmarks:number|null,favorites:number|null,comments:number|null,category:string|null){
  return <div data-trending-meta className="mt-1.5 flex flex-wrap items-center gap-1">{category&&<span className="inline-flex items-center rounded bg-surface-subtle px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground">{category}</span>}{[
   {Icon:Eye,label:t('Views','Visitas'),value:views},{Icon:Bookmark,label:t('Bookmarks','Guardados'),value:bookmarks},{Icon:Heart,label:t('Favorites','Favoritos'),value:favorites},{Icon:MessageSquare,label:t('Comments','Comentarios'),value:comments}
  ].map(({Icon,label,value})=><span key={label} title={label+(value===null?' · '+t('Unavailable','No disponible'):'')} aria-label={label+': '+(value===null?t('Unavailable','No disponible'):fmt.format(value))} className="inline-flex items-center gap-1 rounded-full bg-surface-subtle px-1.5 py-0.5 text-[11px] tabular-nums text-foreground"><Icon size={13} className="text-muted-foreground" aria-hidden/>{value===null?'—':fmt.format(value)}</span>)}</div>;
 }
 return <section id="trending-articles" data-trending-widget className="min-w-0 rounded-xl border border-border/70 bg-surface p-3">
  <div className="mb-2 flex min-h-7 items-center justify-between gap-2"><h2 className="ct-widget-heading text-sm font-semibold">{t('Trending articles','Artículos populares')}</h2><div className="flex items-center gap-1">{samples.length>0&&<span data-review-sample className="text-[10px] text-muted-foreground">{t('Sample','Ejemplo')}</span>}{showArrow&&canViewStories&&<WidgetArrow href="/newsroom/stories#trending-articles" label={t('Open trending articles in Stories','Abrir artículos populares en Historias')}/>}</div></div>
  {(articles?.length||samples.length)?<><ul className="divide-y divide-border">
   {(articles??[]).slice(0,4).map((s,index)=><li key={s.id} className="ct-widget-list-item"><Link data-widget-row-link href={'/newsroom/stories/'+s.id+'/preview'} className="ct-widget-row flex items-center gap-2 py-2">{rank(index+1)}<span className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-surface-muted">{s.imageUrl?<img src={s.imageUrl} alt="" loading="lazy" className="h-full w-full object-cover"/>:<ImageOff size={18} className="text-muted-foreground"/>}</span><div className="min-w-0 flex-1"><p className="line-clamp-2 text-xs font-medium leading-snug text-deep">{s.headline}</p>{s.author&&<p className="mt-0.5 text-[11px] text-muted-foreground">{t('By','Por')} {s.author}</p>}{counts(s.pageviews,null,null,null,es?s.categoryEs:s.categoryEn)}</div>{movement(null)}</Link></li>)}
   {samples.map((s,index)=><li key={s.headline} data-review-sample className="ct-widget-list-item"><div className="ct-widget-row flex items-center gap-2 py-2">{rank(Math.min(4,articles?.length??0)+index+1)}<span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-lg bg-surface-muted"><ImageOff size={18} className="text-muted-foreground"/></span><div className="min-w-0 flex-1"><p className="text-xs font-medium leading-snug text-deep">{es?s.headlineEs:s.headline}</p>{counts(s.views,s.bookmarks,s.favorites,s.comments,es?s.categoryEs:s.category)}</div>{movement(s.movement)}</div></li>)}
  </ul></>:<p className="text-xs text-muted-foreground">{articles===null?t('Readership analytics unavailable.','Estadísticas de lectura no disponibles.'):t('No eligible article views in this period.','No hay visitas de artículos elegibles en este período.')}</p>}
 </section>;
}
