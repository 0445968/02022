'use client';
import {useRef,useState} from 'react';
import {Loader2} from 'lucide-react';
import {presetFor,STORY_PRESETS,type EditorialSpec,type EditorFamily} from '@/lib/permissions/editorial-formats';
import {EditorialFormatControls} from '@/components/editorial/story-editor/EditorialFormatControls';
import {ARTICLE_LAYOUTS,isArticleLayout,type ArticleLayout} from '@/lib/permissions/article-layout';
import {STORY_TYPES,DEFAULT_STORY_TYPE,isStoryType,type StoryType} from '@/lib/permissions/story-types';
import type {Dictionary} from '@/lib/i18n/dictionaries';
import type {Locale} from '@/types';
import {acceptsRecording,type RecordingStart} from '@/lib/permissions/story-recording-start';
interface NewStoryFormProps {
 seed?:RecordingStart;
 dict:Dictionary;locale:Locale;defaultAuthorId:string;storyTypesEnabled?:boolean;unifiedEditorial?:boolean;
 onBusyChange:(busy:boolean)=>void;onCancel:()=>void;onCreated:(id:string)=>void;
}
export function NewStoryForm({seed,dict,locale,defaultAuthorId,storyTypesEnabled=false,unifiedEditorial=false,onBusyChange,onCancel,onCreated}:NewStoryFormProps){
 const es=locale==='es',lock=useRef(false);
 const initialType=seed?.type??DEFAULT_STORY_TYPE;
 const [source,setSource]=useState(seed?.file);
 const [headline,setHeadline]=useState(()=>source?.name.replace(/\.[^.]+$/,'').slice(0,100)??''),[language,setLanguage]=useState<'en'|'es'>(locale),[layout,setLayout]=useState<ArticleLayout>(seed?STORY_PRESETS[initialType].geometry:'standard'),[storyType,setStoryType]=useState<StoryType>(initialType),[isCreating,setIsCreating]=useState(false),[error,setError]=useState<string|null>(null);
 const [spec,setSpec]=useState<EditorialSpec>(()=>presetFor(initialType));
 const families:readonly [EditorFamily,string,string][]=[['reporting','Reporting','Noticias'],['commentary','Commentary','Opinión'],['interview','Interviews','Entrevistas'],['explanatory','Explainers & service','Explicativos y servicio'],['research','Research & long-form','Investigación'],['multimedia','Multimedia','Multimedia']];
 function selectType(value:StoryType){setStoryType(value);if(unifiedEditorial){setSpec(presetFor(value));setLayout(STORY_PRESETS[value].geometry);}}
 async function handleCreate(event:React.FormEvent<HTMLFormElement>){
  event.preventDefault();if(lock.current)return;const trimmedHeadline=headline.trim();
  if(!trimmedHeadline){setError(es?'Ingresa un título antes de crear el artículo.':'Enter a headline before creating the story.');return;}
  if(source&&!acceptsRecording(spec.format,source.mime)){setError(es?'Quita el archivo o selecciona un formato compatible.':'Remove the file or select a compatible format.');return;}
  lock.current=true;setIsCreating(true);onBusyChange(true);setError(null);
  try{
   const response=await fetch('/api/stories/create',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({headline:trimmedHeadline,language,...(source?{primaryOriginalId:source.id}:{}),...(storyTypesEnabled?{storyType}:{}),articleLayout:layout,...(unifiedEditorial?{editorialSpec:spec}:{}),authorId:defaultAuthorId})});
   const data=await response.json().catch(()=>null);
   if(!response.ok||typeof data?.id!=='string'||!data.id)throw new Error(typeof data?.error==='string'?data.error:(es?'No se pudo crear el artículo.':'Unable to create story.'));
   onCreated(data.id);
  }catch(createError){setError(createError instanceof Error?createError.message:dict.common.errorDesc);lock.current=false;setIsCreating(false);onBusyChange(false);}
 }
 const field='block h-10 w-full rounded-lg border border-border bg-white px-3 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60';
 return <form onSubmit={handleCreate} className="mt-5 space-y-4" aria-busy={isCreating}>
  {error&&<p role="alert" className="rounded-lg border border-breaking/30 bg-breaking/5 p-3 text-sm text-breaking">{error}</p>}
  <label className="block space-y-1.5 text-sm font-semibold text-deep" htmlFor="headline">{dict.stories.columns.headline}<input id="headline" type="text" required autoFocus value={headline} disabled={isCreating} onChange={e=>{setHeadline(e.target.value);if(error)setError(null);}} placeholder={dict.story.headlinePlaceholder} className={field+' font-normal'}/></label>
  <label className="block space-y-1.5 text-sm font-semibold text-deep" htmlFor="language">{dict.story.language}<select id="language" value={language} disabled={isCreating} onChange={e=>setLanguage(e.target.value==='es'?'es':'en')} className={field+' font-normal'}><option value="en">{dict.common.languageEN}</option><option value="es">{dict.common.languageES}</option></select></label>
  {source&&<div className="flex items-center gap-2 text-sm"><span className="min-w-0 flex-1 break-all">{source.name}</span><button type="button" disabled={isCreating} className="text-primary underline" onClick={()=>setSource(undefined)}>{es?'Quitar archivo':'Remove file'}</button></div>}
  {unifiedEditorial&&storyTypesEnabled&&<div className="flex flex-wrap gap-2" role="group" aria-label={es?'Inicio rápido':'Quick start'}>
   {([['news_report','written',es?'Artículo':'Article'],['video_story','video','Video'],['video_story','short',es?'Video corto':'Short'],['interview','written',es?'Entrevista':'Interview'],['podcast_audio','audio',es?'Pódcast':'Podcast']] as const).map(([type,format,label])=>
    <button key={label} type="button" disabled={isCreating} aria-pressed={storyType===type&&spec.format===format}
     className="rounded-lg border border-border px-3 py-1.5 text-sm font-semibold hover:bg-surface-muted aria-pressed:bg-deep aria-pressed:text-white"
     onClick={()=>{selectType(type);setSpec(presetFor(type,format));}}>{label}</button>)}
  </div>}
  {storyTypesEnabled&&<label className="block space-y-1.5 text-sm font-semibold text-deep" htmlFor="new-story-type">{es?'Tipo de artículo':'Story type'}<select id="new-story-type" value={storyType} disabled={isCreating} onChange={e=>{if(isStoryType(e.target.value))selectType(e.target.value);}} className={field+' font-normal'}>{unifiedEditorial?families.map(([family,en,sp])=><optgroup key={family} label={es?sp:en}>{STORY_TYPES.filter(([key])=>STORY_PRESETS[key].family===family).map(([key,en,sp])=><option key={key} value={key}>{es?sp:en}</option>)}</optgroup>):STORY_TYPES.map(([key,en,sp])=><option key={key} value={key}>{es?sp:en}</option>)}</select></label>}
  {unifiedEditorial?<><EditorialFormatControls locale={locale} type={storyType} spec={spec} geometry={layout} onSpec={setSpec} onGeometry={setLayout} disabled={isCreating}/>{(spec.format!=='written'||spec.treatment!=='article')&&<p className="text-xs text-muted-foreground">{es?'Formato en desarrollo: solo borradores.':'Format in development: draft only.'}</p>}</>:<label className="block space-y-1.5 text-sm font-semibold text-deep" htmlFor="new-story-layout">{es?'Diseño del artículo':'Article layout'}<select id="new-story-layout" aria-label={es?'Diseño del artículo':'Article layout'} value={layout} disabled={isCreating} onChange={e=>{if(isArticleLayout(e.target.value))setLayout(e.target.value);}} className={field+' font-normal'}>{ARTICLE_LAYOUTS.map(([key,en,sp])=><option key={key} value={key}>{es?sp:en}</option>)}</select></label>}
  <p className="text-xs text-muted-foreground">{es?'El borrador se guardará automáticamente después de crearlo.':'The draft will autosave once you enter the editor.'}</p>
  <div className="flex flex-wrap justify-end gap-2 border-t border-border pt-4"><button type="button" onClick={onCancel} disabled={isCreating} className="rounded-lg border border-border px-4 py-2 text-sm font-medium disabled:opacity-50">{es?'Cancelar':'Cancel'}</button><button type="submit" disabled={!headline.trim()||isCreating} className="inline-flex items-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-white focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50">{isCreating&&<Loader2 className="h-4 w-4 animate-spin" aria-hidden/>}{isCreating?(es?'Creando…':'Creating…'):(es?'Crear artículo':'Create Story')}</button></div>
 </form>;
}
