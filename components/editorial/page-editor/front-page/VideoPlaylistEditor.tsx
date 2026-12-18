'use client';
import {useEffect,useState} from 'react';
import type {SupabaseClient} from '@supabase/supabase-js';
import {createClient} from '@/lib/db/supabase-client';
import type {UnifiedVideo} from '@/lib/permissions/unified-video-directory';
import {VIDEO_SEARCH_PAGE_SIZE,VIDEO_SEARCH_MAX_LENGTH,videoSearchPattern,parseVideoSearchCandidates,resolveExactPublishedVideos} from '@/lib/permissions/unified-video-search';
import {movePlaylistVideo,validVideoPlaylist,validShortsPlaylist} from '@/lib/permissions/homepage-arrangement';
import {UnifiedShortsBlock} from '@/components/editorial/home/UnifiedShortsBlock';
import {UnifiedVideosBlock} from '@/components/editorial/home/UnifiedVideosBlock';

type Status='loading'|'ready'|'error';
async function exactVideos(db:SupabaseClient,ids:string[],signal:AbortSignal,kind:'video'|'short'){
 return resolveExactPublishedVideos(ids,async pins=>{
  const {data,error}=await db.rpc(kind==='short'?'read_unified_curated_shorts':'read_unified_curated_videos',{p_limit:pins.length,p_pins:pins,p_locale:null}).abortSignal(signal);
  if(error)throw Error('Video inventory unavailable');
  return data;
 },kind);
}
export function VideoPlaylistEditor({locale,value,disabled,visible,onChange,kind='video'}:{kind?:'video'|'short';locale:'en'|'es';value:string[];disabled:boolean;visible:boolean;onChange:(ids:string[])=>void}){
 const t=(en:string,es:string)=>locale==='es'?es:en;
 const shorts=kind==='short',max=shorts?12:6;
 const [pinned,setPinned]=useState<UnifiedVideo[]>([]),[pinsStatus,setPinsStatus]=useState<Status>('loading');
 const [choices,setChoices]=useState<UnifiedVideo[]>([]),[choice,setChoice]=useState(''),[status,setStatus]=useState<Status>('loading'),[preview,setPreview]=useState(false);
 const [query,setQuery]=useState(''),[page,setPage]=useState(0),[hasMore,setHasMore]=useState(false),[retry,setRetry]=useState(0);
 const pins=value.join(',');
 // Pin labels are always resolved independently of search pagination.
 useEffect(()=>{
  const abort=new AbortController();
  setPinsStatus('loading');
  void exactVideos(createClient() as unknown as SupabaseClient,pins?pins.split(','):[],abort.signal,kind).then(rows=>{if(!abort.signal.aborted){setPinned(rows);setPinsStatus('ready');}}).catch(()=>{if(!abort.signal.aborted){setPinned([]);setPinsStatus('error');}});
  return()=>abort.abort();
 },[pins,retry,kind]);
 useEffect(()=>{
  const abort=new AbortController();
  setStatus('loading');setChoices([]);setChoice('');setHasMore(false);
  const timer=setTimeout(()=>{void(async()=>{
   try{
    const db=createClient() as unknown as SupabaseClient;
    const start=page*VIDEO_SEARCH_PAGE_SIZE;
    // Search only published public video-story candidates. Exact active release
    // validation and public delivery metadata come from the existing RPC.
    const {data,error}=await db.from('stories').select('id')
     .eq('status','published').eq('access_level','public').lte('published_at',new Date().toISOString())
     .contains('body',{attrs:{editorial:{format:kind}}})
     .ilike('headline',videoSearchPattern(query))
     .order('published_at',{ascending:false}).order('id')
     .range(start,start+VIDEO_SEARCH_PAGE_SIZE).abortSignal(abort.signal);
    if(error)throw Error('Search unavailable');
    const candidate=parseVideoSearchCandidates(data);
    const rows=await exactVideos(db,candidate.ids,abort.signal,kind);
    if(!abort.signal.aborted){setChoices(rows);setHasMore(candidate.hasMore);setStatus('ready');}
   }catch{if(!abort.signal.aborted)setStatus('error');}
  })();},query.trim()?250:0);
  return()=>{clearTimeout(timer);abort.abort();};
 },[query,page,retry,kind]);
 function update(ids:string[]){if(!disabled&&(shorts?validShortsPlaylist(ids):validVideoPlaylist(ids)))onChange(ids);}
 const canPin=!disabled&&status==='ready'&&value.length<max&&choices.some(row=>row.storyId===choice)&&!value.includes(choice);
 const changePage=(next:number)=>{setStatus('loading');setChoice('');setPage(next);};
 const label=(row:UnifiedVideo)=>row.title+' · '+row.language.toUpperCase();
 return <section id={shorts?"shorts-playlist":"video-playlist"} className="mx-4 mb-3 rounded-lg border border-border bg-white p-3 sm:mx-6">
  <div className="flex items-center justify-between gap-2"><h2 className="text-sm font-semibold">{shorts?t('Shorts — homepage order','Videos cortos — orden de portada'):t('Videos — featured & playlist','Videos — destacado y lista')}</h2><button type="button" className="rounded-md border px-3 py-1 text-xs" onClick={()=>setPreview(p=>!p)}>{preview?t('Close preview','Cerrar vista previa'):t('Preview section','Vista previa')}</button></div>
  <p className="mt-1 text-xs text-muted-foreground">{shorts?t('Pinned Shorts appear in this order. Recent published Shorts fill remaining places. Publish All applies the draft.','Los videos cortos fijados se muestran en este orden. Los recientes completan la lista. Publicar todo aplica el borrador.'):t('First pinned video is featured. Recent published videos fill remaining places. Publish All applies the draft.','El primer video fijado es el destacado. Los videos recientes completan la lista. Publicar todo aplica el borrador.')}</p>
  {pinsStatus==='error'&&<p role="status" className="mt-2 text-xs text-muted-foreground">{t('Pinned video labels unavailable; the saved order is unchanged.','No se pueden cargar los títulos; el orden guardado no cambió.')}</p>}
  <ol className="mt-3 space-y-1">{value.map((id,i)=><li key={id} className="flex items-center gap-2 rounded border p-2 text-xs"><span className="w-5">{i+1}</span><span className="min-w-0 flex-1 truncate">{pinned.find(v=>v.storyId===id)?.title??choices.find(v=>v.storyId===id)?.title??(pinsStatus==='loading'?t('Loading video…','Cargando video…'):t('Unavailable video','Video no disponible'))}{!shorts&&i===0?' · '+t('Featured','Destacado'):''}</span><button type="button" aria-label={t('Move up','Subir')+' '+(i+1)} disabled={disabled||i===0} onClick={()=>update(movePlaylistVideo(value,i,i-1))}>↑</button><button type="button" aria-label={t('Move down','Bajar')+' '+(i+1)} disabled={disabled||i===value.length-1} onClick={()=>update(movePlaylistVideo(value,i,i+1))}>↓</button><button type="button" className="underline" disabled={disabled} onClick={()=>update(value.filter(x=>x!==id))}>{t('Remove','Quitar')}</button></li>)}</ol>
  <label className="mt-4 block text-xs font-medium">{shorts?t('Search published Shorts','Buscar videos cortos publicados'):t('Search published videos','Buscar videos publicados')}<input type="search" maxLength={VIDEO_SEARCH_MAX_LENGTH} value={query} onChange={e=>{setStatus('loading');setChoice('');setQuery(e.target.value);setPage(0);}} placeholder={t('Search by headline…','Buscar por titular…')} className="mt-1 w-full rounded border px-3 py-2 text-sm" /></label>
  <div className="mt-2 flex gap-2"><select aria-label={t('Published video','Video publicado')} className="min-w-0 flex-1 rounded border bg-white p-2 text-xs" value={choice} disabled={disabled||status!=='ready'||value.length>=max} onChange={e=>setChoice(e.target.value)}><option value="">{status==='loading'?t('Loading…','Cargando…'):t('Select published video','Elegir video publicado')}</option>{choices.filter(v=>!value.includes(v.storyId)).map(v=><option key={v.storyId} value={v.storyId}>{label(v)}</option>)}</select><button type="button" className="rounded border px-3 text-xs font-semibold disabled:opacity-40" disabled={!canPin} onClick={()=>{if(canPin){update([...value,choice]);setChoice('');}}}>{t('Pin','Fijar')}</button></div>
  {value.length>=max&&<p className="mt-2 text-xs text-muted-foreground">{shorts?t('Twelve Shorts pinned. Remove one to add another.','Se fijaron doce videos cortos. Quite uno para añadir otro.'):t('Six videos pinned. Remove one to add another.','Se fijaron seis videos. Quite uno para añadir otro.')}</p>}
  {status==='error'?<p role="alert" className="mt-2 text-xs">{t('Video search unavailable.','Búsqueda no disponible.')} <button type="button" className="underline" onClick={()=>setRetry(i=>i+1)}>{t('Retry','Reintentar')}</button></p>:status==='ready'&&!choices.length?<p role="status" className="mt-2 text-xs text-muted-foreground">{t('No active published videos on this page.','No hay videos publicados activos en esta página.')}</p>:null}
  <div className="mt-2 flex items-center justify-between gap-2 text-xs"><button type="button" className="rounded border px-2 py-1 disabled:opacity-40" disabled={page===0||status==='loading'} onClick={()=>changePage(page-1)}>{t('Previous','Anterior')}</button><span aria-live="polite">{t('Page','Página')} {page+1}</span><button type="button" className="rounded border px-2 py-1 disabled:opacity-40" disabled={!hasMore||status!=='ready'} onClick={()=>changePage(page+1)}>{t('Next','Siguiente')}</button></div>
  {preview&&(visible?(shorts?<UnifiedShortsBlock locale={locale} playlist={value}/>:<UnifiedVideosBlock locale={locale} limit={6} playlist={value}/>):<p className="mt-3 text-xs">{shorts?t('Shorts is hidden in this draft.','Videos cortos está oculto en este borrador.'):t('Videos is hidden in this draft.','Videos está oculto en este borrador.')}</p>)}
 </section>;
}
