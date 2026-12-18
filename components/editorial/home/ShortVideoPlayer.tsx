'use client';
import {useEffect,useRef,useState} from 'react';
import {createClient} from '@/lib/db/supabase-client';
import {SHORT_CAPTION_BUCKET,type ShortCaptionTrack} from '@/lib/permissions/short-captions';
import {defaultCaptionLanguage,hasVttHeader,type VideoLanguage} from '@/lib/permissions/editorial-video';
import {Play,Pause,Volume2,VolumeX} from '@/components/icons/solar-icons';
export type PublicShort={id:string;title:string;caption:string;language:'en'|'es';video:string;cover:string;tracks:ShortCaptionTrack[];recordingLanguage?:VideoLanguage};
const PLAYER_EVENT='ct-short-play';
function time(n:number){return Math.floor(n/60)+':'+String(Math.floor(n%60)).padStart(2,'0');}
export function ShortVideoPlayer({short,locale,expanded=false,onOpen,autoPreview=false,captionBucket=SHORT_CAPTION_BUCKET}:{short:PublicShort;locale:'en'|'es';expanded?:boolean;onOpen?:()=>void;autoPreview?:boolean;captionBucket?:string}){
 const es=locale==='es',t=(en:string,sp:string)=>es?sp:en;
 const video=useRef<HTMLVideoElement>(null);
 const identity=useRef(Symbol('short-player'));
 const hoverGeneration=useRef(0);
 const [captionFiles,setCaptionFiles]=useState<{language:VideoLanguage;url:string}[]>([]),[captionChoice,setCaptionChoice]=useState<VideoLanguage|null>(null);
 const tracksKey=JSON.stringify(short.tracks??[]);
 useEffect(()=>{let active=true;const urls:string[]=[];setCaptionFiles([]);setCaptionChoice(null);const db=createClient();void(async()=>{const loaded:{language:VideoLanguage;url:string}[]=[];for(const track of JSON.parse(tracksKey) as ShortCaptionTrack[]){try{const {data,error}=await db.storage.from(captionBucket).download(track.path);if(error||!data||data.size>1048576||!active)continue;const text=await data.text();if(!hasVttHeader(text)||!active)continue;const url=URL.createObjectURL(new Blob([text],{type:'text/vtt'}));if(!active){URL.revokeObjectURL(url);continue;}urls.push(url);loaded.push({language:track.language,url});}catch{}}if(active){setCaptionFiles(loaded);setCaptionChoice(defaultCaptionLanguage(short.recordingLanguage??short.language,locale,loaded.map(a=>a.language)));}})();return()=>{active=false;for(const url of urls)URL.revokeObjectURL(url);};},[tracksKey,short.language,short.recordingLanguage,locale,captionBucket]);
 useEffect(()=>{const el=video.current;if(el)for(const track of Array.from(el.textTracks))track.mode=track.language===captionChoice?'showing':'disabled';},[captionFiles,captionChoice]);
 function cycleCaptions(){const choices:(VideoLanguage|null)[]=[null,...captionFiles.map(a=>a.language)];setCaptionChoice(c=>choices[(choices.indexOf(c)+1)%choices.length]??null);}
 const [playing,setPlaying]=useState(false),[muted,setMuted]=useState(!expanded),[volume,setVolume]=useState(1),[duration,setDuration]=useState(0),[position,setPosition]=useState(0),[failed,setFailed]=useState(false),[volumeOpen,setVolumeOpen]=useState(false);
 useEffect(()=>{const stop=(e:Event)=>{if((e as CustomEvent).detail!==identity.current)video.current?.pause();};window.addEventListener(PLAYER_EVENT,stop);return()=>window.removeEventListener(PLAYER_EVENT,stop);},[]);
 useEffect(()=>{if(expanded){const el=video.current;if(el)void el.play().catch(()=>{});}},[expanded]);
 function startHoverPreview(pointerType:string){if(expanded||pointerType!=='mouse'||window.matchMedia('(prefers-reduced-motion: reduce)').matches)return;const el=video.current;if(!el)return;const attempt=++hoverGeneration.current;el.muted=true;setMuted(true);void el.play().catch(()=>{if(attempt===hoverGeneration.current&&el.error)setFailed(true);});}
 function stopHoverPreview(){if(expanded)return;hoverGeneration.current++;video.current?.pause();}
 // Unified story cards mount only after a hovered exact release is signed.
 // The legacy player does not opt into this behavior.
 useEffect(()=>{if(!autoPreview||expanded)return;startHoverPreview('mouse');return()=>{stopHoverPreview();};},[autoPreview,expanded,short.video]);
 function toggle(){const el=video.current;if(!el)return;if(el.paused)void el.play().catch(()=>setFailed(true));else el.pause();}
 function adjust(value:number){const el=video.current;if(!el)return;el.volume=value;el.muted=value===0;setVolume(value);setMuted(el.muted);}
 function toggleMute(){const el=video.current;if(!el)return;if(el.muted||el.volume===0){if(el.volume===0)el.volume=1;el.muted=false;}else el.muted=true;setMuted(el.muted);setVolume(el.volume);}
 const percent=duration>0?Math.min(100,position/duration*100):0;
 const controlsVisibility=expanded||playing?'opacity-100':'opacity-0 group-hover:opacity-100 group-focus-within:opacity-100';
 const control='pointer-events-auto flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-black/45 text-white transition-colors hover:bg-black/75 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white';
 return <div onPointerEnter={e=>startHoverPreview(e.pointerType)} onPointerLeave={stopHoverPreview} onPointerCancel={stopHoverPreview} className={'group relative isolate overflow-hidden rounded-[12px] bg-black text-white '+(expanded?'h-full w-full':'aspect-[9/16] w-full')}>
 <video ref={video} lang={short.language} aria-label={short.title} src={short.video} poster={short.cover} muted={muted} playsInline loop preload={expanded?'metadata':'none'} className={'absolute inset-0 h-full w-full '+(expanded?'object-contain':'object-cover')} onLoadedMetadata={e=>setDuration(Number.isFinite(e.currentTarget.duration)?e.currentTarget.duration:0)} onTimeUpdate={e=>setPosition(e.currentTarget.currentTime)} onPlay={()=>{setPlaying(true);setFailed(false);window.dispatchEvent(new CustomEvent(PLAYER_EVENT,{detail:identity.current}));}} onPause={()=>setPlaying(false)} onEnded={()=>setPlaying(false)} onVolumeChange={e=>{setMuted(e.currentTarget.muted);setVolume(e.currentTarget.volume);}} onError={()=>setFailed(true)}>{captionFiles.map(track=><track key={track.language} kind="captions" src={track.url} srcLang={track.language} label={track.language==='en'?'English':'Español'} default={captionChoice===track.language}/>)}</video>
 <button type="button" aria-label={expanded?(playing?t('Pause video','Pausar video'):t('Play video','Reproducir video')):t('Open short','Abrir video')+': '+short.title} className="absolute inset-0 z-10 cursor-pointer rounded-[12px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-white" onClick={()=>{if(expanded)toggle();else{stopHoverPreview();onOpen?.();}}}/>
 <div aria-hidden className={"pointer-events-none absolute inset-x-0 top-0 h-24 bg-gradient-to-b from-black/55 to-transparent transition-opacity "+controlsVisibility}/>
 <div className={"pointer-events-none absolute inset-x-0 top-0 z-20 flex items-center gap-2 p-3 transition-opacity "+controlsVisibility}>
 <button type="button" aria-label={playing?t('Pause','Pausar'):t('Play','Reproducir')} className={control} onClick={toggle}>{playing?<Pause size={19}/>:<Play size={19}/>}</button>
 <div className={'group/volume pointer-events-auto flex items-center overflow-hidden rounded-full bg-black/45 transition-[width] duration-200 '+(volumeOpen?'w-28':'w-9 hover:w-28 focus-within:w-28')} onMouseEnter={()=>setVolumeOpen(true)} onMouseLeave={()=>setVolumeOpen(false)}>
 <button type="button" aria-label={muted?t('Unmute','Activar sonido'):t('Mute','Silenciar')} className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-white hover:bg-black/40 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-white" onClick={toggleMute}>{muted||volume===0?<VolumeX size={19}/>:<Volume2 size={19}/>}</button>
 <input type="range" min={0} max={1} step={.05} value={muted?0:volume} aria-label={t('Volume','Volumen')} className="mr-3 h-1.5 w-[60px] min-w-[60px] cursor-pointer accent-white" onChange={e=>adjust(Number(e.target.value))}/>
 </div>
 {captionFiles.length>0&&<button type="button" className={control+' text-[10px] font-bold'} aria-label={t('Cycle captions','Cambiar subtítulos')+': '+(captionChoice??t('off','desactivados'))} aria-pressed={captionChoice!==null} onClick={cycleCaptions}>{captionChoice?captionChoice.toUpperCase():'CC'}</button>}
 </div>
 {failed&&<div className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center bg-black/50 p-6 text-center text-sm">{t('Video unavailable.','Video no disponible.')}</div>}
 <div className="pointer-events-none absolute inset-x-0 bottom-0 z-10 bg-gradient-to-t from-black via-black/65 to-transparent px-4 pb-5 pt-20">
 <h3 lang={short.language} title={short.title} className={'text-[15px] font-semibold leading-snug '+(expanded?'whitespace-normal break-words':'truncate group-hover:whitespace-normal group-hover:break-words group-focus-within:whitespace-normal group-focus-within:break-words')}>{short.title}</h3>
 {expanded&&short.caption&&<p lang={short.language} className="mt-2 max-h-[22vh] overflow-y-auto whitespace-pre-wrap break-words text-sm leading-relaxed text-white/90 pointer-events-auto">{short.caption}</p>}
 {expanded&&<p className="mt-2 text-[10px] tabular-nums text-white/75">{time(position)} / {time(duration)}</p>}
 </div>
 <div className={"group/seek absolute inset-x-0 bottom-0 z-20 h-3 transition-opacity "+controlsVisibility}>
 <div aria-hidden className="pointer-events-none absolute inset-x-0 bottom-0 h-[3px]" style={{background:'linear-gradient(to right, #4795FF '+percent+'%, rgba(255,255,255,.35) '+percent+'%)'}}/>
 <input type="range" aria-label={t('Video progress','Progreso del video')} min={0} max={duration||1} step={.01} value={Math.min(position,duration)} disabled={!duration} onChange={e=>{const el=video.current;if(el&&duration){el.currentTime=Number(e.target.value);setPosition(el.currentTime);}}} className="absolute inset-x-0 bottom-0 m-0 block h-3 w-full cursor-pointer appearance-none bg-transparent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-white disabled:cursor-default [&::-webkit-slider-runnable-track]:bg-transparent [&::-moz-range-track]:bg-transparent [&::-webkit-slider-thumb]:h-3 [&::-webkit-slider-thumb]:w-3 [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:bg-[#4795FF] [&::-webkit-slider-thumb]:opacity-0 hover:[&::-webkit-slider-thumb]:opacity-100 active:[&::-webkit-slider-thumb]:opacity-100 focus-visible:[&::-webkit-slider-thumb]:opacity-100 [&::-moz-range-thumb]:h-3 [&::-moz-range-thumb]:w-3 [&::-moz-range-thumb]:rounded-full [&::-moz-range-thumb]:border-0 [&::-moz-range-thumb]:bg-[#4795FF] [&::-moz-range-thumb]:opacity-0 hover:[&::-moz-range-thumb]:opacity-100 active:[&::-moz-range-thumb]:opacity-100 focus-visible:[&::-moz-range-thumb]:opacity-100"/>
 </div></div>;
}
