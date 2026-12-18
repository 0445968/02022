'use client';
import {useEffect,useRef,useState} from 'react';
import type {SupabaseClient} from '@supabase/supabase-js';
import {createClient} from '@/lib/db/supabase-client';
import {STORY_VIDEO_BUCKET} from '@/lib/permissions/story-video-release';
import type {UnifiedVideo} from '@/lib/permissions/unified-video-directory';
import {unifiedShortPreviewManifest} from '@/lib/permissions/unified-short-preview';
import {ShortVideoPlayer,type PublicShort} from './ShortVideoPlayer';

export type UnifiedShortItem=UnifiedVideo&{cover:string|null};
export function UnifiedShortCard({row,locale,hovered,onHover,onOpen}:{row:UnifiedShortItem;locale:'en'|'es';hovered:boolean;onHover:(active:boolean)=>void;onOpen:(focus:HTMLElement)=>void}){
 const card=useRef<HTMLElement>(null);
 const [media,setMedia]=useState<PublicShort|null>(null);
 const [failed,setFailed]=useState(false);
 const t=(en:string,es:string)=>locale==='es'?es:en;
 useEffect(()=>{
  let active=true;setMedia(null);setFailed(false);
  if(!hovered)return;
  // Only the current hovered card may request a video. Wait briefly to avoid
  // signing every card crossed by a pointer; do not preload on touch or motion opt-out.
  const timer=setTimeout(()=>{void(async()=>{
   try{
    const db=createClient() as unknown as SupabaseClient;
    const {data,error}=await db.rpc('read_public_story_video',{p_story:row.storyId});
    if(!active)return;
    if(error)throw Error('Short unavailable');
    const manifest=unifiedShortPreviewManifest(row,data);
    const signed=await db.storage.from(STORY_VIDEO_BUCKET).createSignedUrl(manifest.primaryPath,300);
    if(signed.error||!signed.data?.signedUrl)throw Error('Short unavailable');
    if(active)setMedia({id:row.storyId,title:row.title,caption:row.description,language:manifest.language,recordingLanguage:manifest.recordingLanguage,video:signed.data.signedUrl,cover:row.cover??'',tracks:manifest.tracks});
   }catch{if(active)setFailed(true);}
  })();},180);
  return()=>{active=false;clearTimeout(timer);};
 },[hovered,row.storyId,row.releaseId,row.title,row.description,row.cover]);
 function open(){if(card.current)onOpen(card.current);}
 function leave(){if(card.current?.contains(document.activeElement)&&media)card.current.focus();onHover(false);}
 return <article ref={card} tabIndex={-1} onPointerEnter={e=>{if(e.pointerType==='mouse'&&!window.matchMedia('(prefers-reduced-motion: reduce)').matches)onHover(true);}} onPointerLeave={leave} onPointerCancel={leave} className="relative aspect-[9/16] w-[165px] shrink-0 snap-start rounded-xl outline-none focus-visible:ring-2 focus-visible:ring-primary sm:w-[185px] lg:w-[200px]">
  {hovered&&media?<ShortVideoPlayer key={row.storyId+':'+row.releaseId} short={media} locale={locale} onOpen={open} autoPreview captionBucket={STORY_VIDEO_BUCKET}/>:<button type="button" aria-label={t('Open short','Abrir video')+': '+row.title} onClick={open} className="group relative h-full w-full overflow-hidden rounded-xl bg-neutral-900 text-left text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-white">
   {row.cover&&<img src={row.cover} alt="" loading="lazy" className="absolute inset-0 h-full w-full object-cover"/>}
   <span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/90 to-transparent px-3 pb-3 pt-12"><span className="block truncate text-sm font-semibold group-hover:whitespace-normal group-focus-visible:whitespace-normal" lang={row.language}>{row.title}</span><span className="text-xs">{row.language.toUpperCase()}{row.hasCaptions?' · CC':''}</span></span>
   <span aria-hidden="true" className="absolute right-3 top-3 rounded-full bg-black/50 px-2 py-1">▶</span>
   {failed&&hovered&&<span className="sr-only">{t('Inline preview unavailable. Open the story to play.','Vista previa no disponible. Abra el video para reproducir.')}</span>}
  </button>}
 </article>;
}
