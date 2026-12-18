'use client';
import {useEffect,useState} from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import {HomePage} from '@/components/editorial/home-page';
import {HeadlineBar} from '@/components/layout/headline-bar';
import {getDictionary} from '@/lib/i18n/dictionaries';
import type {Locale} from '@/types';
import type {HomeArrangement} from '@/lib/permissions/homepage-arrangement';
import type {HomeVisibility} from '@/lib/permissions/homepage-visibility';
import type {HomepagePlacement,BreakingNewsItem,FrontPageStoryOption} from '@/lib/services/front-page';
import type {MostReadStory} from '@/components/editorial/home/MostReadBlock';

interface PreviewFeeds {breakingNews:BreakingNewsItem[];latestStories:FrontPageStoryOption[];mostReadStories:MostReadStory[]|null}
export function DraftHomepagePreview({locale,placements,visibility,arrangement,unifiedVideos,onClose,missing,podcastContent}:{locale:Locale;placements:HomepagePlacement[];visibility:HomeVisibility;arrangement:HomeArrangement;unifiedVideos:boolean;onClose:()=>void;missing:number;podcastContent?:React.ReactNode}){
 const t=(en:string,es:string)=>locale==='es'?es:en;
 const [feed,setFeed]=useState<PreviewFeeds|null>(null),[error,setError]=useState(false),[retry,setRetry]=useState(0);
 const [width,setWidth]=useState<'desktop'|'mobile'>('desktop');
 useEffect(()=>{
  const controller=new AbortController();
  setFeed(null);setError(false);
  void(async()=>{try{
   const response=await fetch('/api/front-page/preview-feed?locale='+locale,{cache:'no-store',signal:controller.signal});
   if(!response.ok)throw Error('Preview unavailable');
   const data=await response.json() as PreviewFeeds;
   if(!Array.isArray(data.breakingNews)||!Array.isArray(data.latestStories)||(data.mostReadStories!==null&&!Array.isArray(data.mostReadStories)))throw Error('Invalid preview response');
   if(!controller.signal.aborted)setFeed(data);
  }catch{if(!controller.signal.aborted)setError(true);}})();
  return()=>controller.abort();
 },[locale,retry]);
 return <Dialog.Root open onOpenChange={open=>{if(!open)onClose();}}><Dialog.Portal>
  <Dialog.Overlay className="fixed inset-0 z-[90] bg-black/60"/>
  <Dialog.Content onCloseAutoFocus={event=>{event.preventDefault();document.getElementById("draft-homepage-preview-trigger")?.focus();}} className="fixed inset-0 z-[91] flex flex-col overflow-hidden bg-white">
   <header className="shrink-0 border-b bg-white px-3 py-2 shadow-sm sm:px-5">
    <div className="flex flex-wrap items-center justify-between gap-2">
     <div><Dialog.Title className="text-base font-semibold">{t('Draft homepage preview','Vista previa de portada')}</Dialog.Title><Dialog.Description className="text-xs text-muted-foreground">{t('Current draft section order, visibility and placements. No publication occurs.','Orden, visibilidad y ubicaciones del borrador. No se publica nada.')}</Dialog.Description></div>
     <div className="flex gap-2"><button type="button" aria-pressed={width==='desktop'} onClick={()=>setWidth('desktop')} className="rounded border px-3 py-1.5 text-xs aria-pressed:bg-surface-muted">{t('Full width','Ancho completo')}</button><button type="button" aria-pressed={width==='mobile'} onClick={()=>setWidth('mobile')} className="rounded border px-3 py-1.5 text-xs aria-pressed:bg-surface-muted">{t('Narrow','Estrecho')}</button><Dialog.Close className="rounded border px-3 py-1.5 text-xs font-semibold">{t('Back to editor','Volver al editor')}</Dialog.Close></div>
    </div>
    {missing>0&&<p role="status" className="mt-2 text-xs text-amber-800">{missing} {t('unavailable selections omitted from preview. The draft is unchanged.','ubicaciones no disponibles omitidas. El borrador no cambia.')}</p>}
   </header>
   <div className="min-h-0 flex-1 overflow-y-auto bg-neutral-100">
    {error?<div role="alert" className="p-6 text-sm">{t('Public feed could not be loaded.','No se pudo cargar el contenido público.')} <button type="button" className="underline" onClick={()=>setRetry(n=>n+1)}>{t('Retry','Reintentar')}</button></div>:!feed?<p role="status" className="p-6 text-sm">{t('Loading preview…','Cargando vista previa…')}</p>:
    <div className={'mx-auto min-h-full bg-white '+(width==='mobile'?'max-w-[420px] overflow-x-auto':'w-full')}>
     {visibility.headline_bar&&<HeadlineBar locale={locale} placements={placements}/>}
     <HomePage dict={getDictionary(locale)} locale={locale} placements={placements} breakingNews={feed.breakingNews} latestStories={feed.latestStories} mostReadStories={feed.mostReadStories} visibility={visibility} arrangement={arrangement} unifiedVideos={unifiedVideos} podcastContent={podcastContent}/>
    </div>}
   </div>
  </Dialog.Content>
 </Dialog.Portal></Dialog.Root>;
}
