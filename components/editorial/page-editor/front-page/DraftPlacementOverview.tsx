'use client';
import {useState} from 'react';
import Image from 'next/image';
import type {Locale} from '@/types';
import type {HomepageLayoutSelection,FrontPageStoryOption} from '@/lib/services/front-page';
import type {HomeVisibility,HomeSection} from '@/lib/permissions/homepage-visibility';
const groups:{en:string;es:string;slots:string[];visibility?:HomeSection}[]=[
 {en:'Lead news grid',es:'Cuadrícula principal',slots:['lead','top_left','top_right','secondary','lead_support','more_coverage','highlight','world']},
 {en:'Latest news',es:'Últimas noticias',slots:['latest_news'],visibility:'latest_news'},
 {en:"Editors’ picks",es:'Selección editorial',slots:['editors_pick'],visibility:'editors_picks'},
 {en:'Featured content',es:'Contenido destacado',slots:['latest_feature','video_feature'],visibility:'featured_content'},
 {en:'Section features',es:'Secciones',slots:['section_feature'],visibility:'section_features'},
 {en:'Across the islands',es:'Por las islas',slots:['island_feature'],visibility:'across_the_islands'},
 {en:'Headline bar',es:'Barra de titulares',slots:['headline_bar'],visibility:'headline_bar'},
];
export function DraftPlacementOverview({locale,selections,visibility,getStory}:{locale:Locale;selections:HomepageLayoutSelection[];visibility:HomeVisibility|null;getStory:(id:string)=>FrontPageStoryOption|null}){
 const es=locale==='es',t=(en:string,sp:string)=>es?sp:en;
 const [narrow,setNarrow]=useState(false);
 return <details data-draft-placement-overview className="mx-3 my-3 rounded-xl border border-border bg-surface sm:mx-4">
 <summary className="cursor-pointer px-3 py-2.5 text-sm font-semibold text-deep focus-visible:ring-2 focus-visible:ring-ring">{t('Draft placement overview','Resumen de ubicaciones del borrador')} <span className="ml-2 text-xs font-normal text-muted-foreground">{selections.length} {t('assigned','asignadas')}</span></summary>
 <div className="border-t border-border p-3">
 <div className="mb-3 flex flex-wrap items-center justify-between gap-2"><p className="text-xs text-muted-foreground">{t('Current draft assignments only. This is not an exact rendering of the public homepage.','Solo ubicaciones actuales del borrador. No es una reproducción exacta de la portada pública.')}</p><div className="inline-flex rounded-lg border border-border p-0.5" role="group" aria-label={t('Overview width','Ancho del resumen')}>{[false,true].map(v=><button key={String(v)} type="button" aria-pressed={narrow===v} onClick={()=>setNarrow(v)} className={'rounded-md px-2.5 py-1 text-xs font-semibold '+(narrow===v?'bg-deep text-white':'text-muted-foreground hover:bg-surface-muted')}>{v?t('Narrow','Estrecho'):t('Wide','Ancho')}</button>)}</div></div>
 <div className={'mx-auto space-y-3 '+(narrow?'max-w-sm':'w-full')}>{groups.map(g=>{const rows=selections.filter(s=>g.slots.includes(s.slot)).sort((a,b)=>g.slots.indexOf(a.slot)-g.slots.indexOf(b.slot)||a.position-b.position),hidden=g.visibility!==undefined&&visibility?.[g.visibility]===false;return <section key={g.en} className="rounded-lg border border-border p-2.5"><h3 className="flex flex-wrap items-center gap-2 text-xs font-semibold text-deep">{es?g.es:g.en}<span className="text-muted-foreground font-normal">{rows.length}</span>{hidden&&<span className="rounded-md bg-surface-muted px-2 py-0.5 text-[10px] text-muted-foreground">{t('Hidden in draft','Oculto en borrador')}</span>}</h3>{rows.length?<div className={'mt-2 grid gap-2 '+(narrow?'grid-cols-1':'sm:grid-cols-2 xl:grid-cols-3')}>{rows.map(s=>{const story=getStory(s.storyId);return <article key={s.slot+':'+s.position} className="flex min-w-0 items-center gap-2 rounded-md bg-surface-muted p-2">{story?.featuredImage&&<Image src={story.featuredImage.url} alt="" width={56} height={40} unoptimized loading="lazy" className="h-10 w-14 shrink-0 rounded object-cover"/>}<div className="min-w-0"><p className="text-[10px] text-muted-foreground">{s.slot.replaceAll('_',' ')} · {s.position+1}</p><p className="line-clamp-2 text-xs font-medium">{story?.headline??t('Assigned story unavailable','Artículo asignado no disponible')}</p></div></article>;})}</div>:<p className="mt-2 text-xs text-muted-foreground">{t('No manual assignments','Sin ubicaciones manuales')}</p>}</section>;})}</div>
 </div></details>;
}
