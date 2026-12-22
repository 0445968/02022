'use client';
import {FORMAT_OPTIONS,FORMAT_LABELS,TREATMENTS,TREATMENT_LABELS,changeEditorialFormat,isEditorialFormat,isEditorialSpec,type EditorialSpec} from '@/lib/permissions/editorial-formats';
import type {StoryType} from '@/lib/permissions/story-types';
import {ARTICLE_LAYOUTS,isArticleLayout,type ArticleLayout} from '@/lib/permissions/article-layout';
const field='block w-full rounded-lg border border-border bg-white px-3 py-2 text-sm font-normal focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60';
export function EditorialFormatControls({locale,type,spec,geometry,disabled,onSpec,onGeometry}:{locale:'en'|'es';type:StoryType;spec:EditorialSpec;geometry:ArticleLayout;disabled?:boolean;onSpec:(v:EditorialSpec)=>void;onGeometry:(v:ArticleLayout)=>void}){
 const i=locale==='es'?1:0;
 return <div className="grid gap-3 sm:grid-cols-3">
 <label className="block space-y-1 text-xs font-semibold">{i?'Formato':'Primary format'}<select className={field} value={spec.format} disabled={disabled} onChange={e=>{if(isEditorialFormat(e.target.value))onSpec(changeEditorialFormat(spec,type,e.target.value));}}>{FORMAT_OPTIONS.map(k=><option key={k} value={k}>{FORMAT_LABELS[k][i]}</option>)}</select></label>
 <label className="block space-y-1 text-xs font-semibold">{i?'Presentación':'Presentation'}<select className={field} value={spec.treatment} disabled={disabled} onChange={e=>{const next={...spec,treatment:e.target.value};if(isEditorialSpec(next))onSpec(next);}}>{TREATMENTS[spec.format].map(k=><option key={k} value={k}>{spec.format==='video'&&k==='article'?(i?'Estándar':'Standard'):TREATMENT_LABELS[k][i]}</option>)}</select></label>
 {spec.treatment!=='watch'&&( <label className="block space-y-1 text-xs font-semibold">{i?'Diseño':'Page layout'}<select className={field} value={geometry} disabled={disabled} onChange={e=>{if(isArticleLayout(e.target.value))onGeometry(e.target.value);}}>{ARTICLE_LAYOUTS.map(([k,en,es])=><option key={k} value={k}>{i?es:en}</option>)}</select></label>)}
 </div>;
}
