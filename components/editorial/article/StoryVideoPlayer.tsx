'use client';
import {useEffect,useRef,useState} from 'react';
import {useRecordingSeek} from './RecordingSeekContext';
import {validRecordingSeek,recordingSeekSupported} from '@/lib/permissions/transcript-timecode';
import type {SupabaseClient} from '@supabase/supabase-js';
import {createClient} from '@/lib/db/supabase-client';
import {parsePublicStoryVideo,parseRecordingContext,defaultRecordingCaption,STORY_VIDEO_BUCKET,type PublicStoryVideo,type RecordingContext} from '@/lib/permissions/story-video-release';
type Sources={video:string;audioOnly:boolean;cover:string;tracks:{language:'en'|'es';url:string}[]};
export function StoryVideoPlayer({storyId,locale,vertical=false}:{storyId:string;locale:'en'|'es';vertical?:boolean}){
 const [release,setRelease]=useState<PublicStoryVideo|null>(null),[cover,setCover]=useState(''),[sources,setSources]=useState<Sources|null>(null),[error,setError]=useState(false),[busy,setBusy]=useState(false),[context,setContext]=useState<RecordingContext|null>(null);
 const generation=useRef(0),urls=useRef<string[]>([]),lock=useRef(false);
 const seek=useRecordingSeek(),register=seek?.register,seekHandler=useRef<(seconds:number)=>void>(()=>{}),pending=useRef<number|null>(null),media=useRef<HTMLMediaElement|null>(null),player=useRef<HTMLDivElement|null>(null);
 const [seekError,setSeekError]=useState(false);
 const t=(en:string,es:string)=>locale==='es'?es:en;
 useEffect(()=>{let active=true;generation.current++;setSources(null);setRelease(null);setCover('');setError(false);setBusy(false);setContext(null);pending.current=null;setSeekError(false);
 const db=createClient() as unknown as SupabaseClient;
 void(async()=>{try{const r=await db.rpc('read_public_story_video',{p_story:storyId});if(r.error)throw Error();const value=parsePublicStoryVideo(r.data);if(value.storyId!==storyId)throw Error();const file=value.files.find(f=>f.role==='cover');if(!file)throw Error();const signed=await db.storage.from(STORY_VIDEO_BUCKET).createSignedUrl(file.path,300);if(signed.error||!signed.data?.signedUrl)throw Error();if(active){setRelease(value);setCover(signed.data.signedUrl);}try{const ctx=await db.rpc('read_public_story_recording_context',{p_story:storyId});if(!ctx.error&&active)setContext(parseRecordingContext(ctx.data));}catch{/* optional context must not prevent playback */}}catch{if(active)setError(true);}})();
 return()=>{active=false;generation.current++;for(const url of urls.current)URL.revokeObjectURL(url);urls.current=[];lock.current=false;};},[storyId]);
 async function play(){if(lock.current||!release)return;lock.current=true;const token=generation.current;setBusy(true);setError(false);const created:string[]=[];
 try{const db=createClient() as unknown as SupabaseClient;const r=await db.rpc('read_public_story_video',{p_story:storyId});if(r.error)throw Error();const fresh=parsePublicStoryVideo(r.data);if(fresh.storyId!==storyId||fresh.releaseId!==release.releaseId)throw Error();const primary=fresh.files.find(f=>f.role==='primary');if(!primary)throw Error();const signed=await db.storage.from(STORY_VIDEO_BUCKET).createSignedUrl(primary.path,300);if(signed.error||!signed.data?.signedUrl)throw Error();const tracks:Sources['tracks']=[];for(const f of fresh.files){if(f.role!=='captionEn'&&f.role!=='captionEs')continue;const res=await db.storage.from(STORY_VIDEO_BUCKET).download(f.path);if(res.error||!res.data||res.data.size>1048576)throw Error();const text=await res.data.text();if(!/^\uFEFF?WEBVTT(?:[\t \r\n]|$)/.test(text))throw Error();const url=URL.createObjectURL(new Blob([text],{type:'text/vtt'}));created.push(url);tracks.push({language:f.role==='captionEn'?'en':'es',url});}if(token!==generation.current)throw Error();urls.current.push(...created);setSources({video:signed.data.signedUrl,audioOnly:primary.mime.startsWith('audio/'),cover,tracks});}catch{for(const url of created)URL.revokeObjectURL(url);if(token===generation.current){setError(true);pending.current=null;}}finally{if(token===generation.current){setBusy(false);lock.current=false;}}}
 // A transcript click is a playback intent, never a permission bypass.
 // Before playback, the existing play() route still revalidates the exact
 // current release and signs its immutable path. Seek only after metadata.
 function applySeek(){
  const el=media.current,seconds=pending.current;
  if(!el||seconds===null||el.readyState<1)return;
  const ranges=Array.from({length:el.seekable.length},(_,i)=>[el.seekable.start(i),el.seekable.end(i)] as const);
  if(!recordingSeekSupported(seconds,el.duration,ranges)){
   if(!Number.isFinite(el.duration)&&el.readyState<2)return;
   pending.current=null;setSeekError(true);return;
  }
  pending.current=null;
  try{el.currentTime=seconds;setSeekError(false);void el.play().catch(()=>{});}
  catch{setSeekError(true);}
 }
 seekHandler.current=seconds=>{
  if(!release||!validRecordingSeek(seconds,NaN))return;
  pending.current=seconds;setSeekError(false);
  player.current?.scrollIntoView({block:'center'});
  if(sources)applySeek();else if(!lock.current)void play();
 };
 useEffect(()=>{if(!register||!release)return;return register(seconds=>seekHandler.current(seconds));},[register,release]);
 const bindMedia=(el:HTMLMediaElement|null)=>{media.current=el;};
 return <div ref={player} data-recording-player className="space-y-3">{context?.series&&<p className="text-sm font-semibold">{context.series.title}{context.series.season!==null?' · '+t('Season','Temporada')+' '+context.series.season:''}{context.series.episode!==null?' · '+t('Episode','Episodio')+' '+context.series.episode:''}</p>}<div className={'mx-auto w-full overflow-hidden rounded-lg bg-black '+(vertical?'max-w-sm aspect-[9/16]':release?.format==='audio'&&release.files.some(f=>f.role==='primary'&&f.mime.startsWith('audio/'))?'min-h-24':'aspect-video')}>{sources?sources.audioOnly?<div className="flex items-center gap-4 p-4"><img src={sources.cover} alt="" className="h-20 w-20 rounded object-cover"/><audio ref={bindMedia} onLoadedMetadata={applySeek} onCanPlay={applySeek} controls autoPlay src={sources.video} className="min-w-0 flex-1" onError={()=>setError(true)}/></div>:<video ref={bindMedia} onLoadedMetadata={applySeek} controls playsInline autoPlay poster={sources.cover} src={sources.video} className="h-full w-full object-contain" onError={()=>setError(true)}>{sources.tracks.map(track=><track key={track.language} kind="captions" label={track.language==='en'?'English':'Español'} srcLang={track.language} src={track.url} default={!!release&&defaultRecordingCaption(release,locale)===track.language}/>)}</video>:<button type="button" disabled={!release||busy} onClick={()=>void play()} className="relative flex h-full min-h-24 w-full items-center justify-center text-white">{cover&&<img src={cover} alt="" className="absolute inset-0 h-full w-full object-cover"/>}<span className="relative rounded-full bg-black/75 px-5 py-3 text-sm font-semibold">{error?t('Video unavailable','Video no disponible'):busy?t('Loading…','Cargando…'):release?.format==='audio'?t('Play recording','Reproducir grabación'):t('Play video','Reproducir video')}</span></button>}{error&&sources&&<span role="alert" className="sr-only">{t('Playback unavailable','Reproducción no disponible')}</span>}</div>{seekError&&<p role="status" className="text-sm text-muted-foreground">{t('This transcript timecode is outside the available recording.','Esta marca de tiempo está fuera de la grabación disponible.')}</p>}{context?.related.length? <section className="space-y-2"><h2 className="text-sm font-semibold">{t('Related coverage','Cobertura relacionada')}</h2>{context.related.map((r,i)=><a key={i} href={'/'+r.language+'/article/'+encodeURIComponent(r.slug)} className="block text-sm text-primary underline">{r.title}</a>)}</section>:null}</div>;
}
