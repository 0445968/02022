'use client';
import {useEffect,useRef,useState} from 'react';
import {AUDIO_MIME_TYPES,MAX_AUDIO_BYTES,audioFileProblem,validAudioDuration,audioDurationLabel,type AudioPreflight} from '@/lib/permissions/article-audio-preflight';
import type {Locale} from '@/types';
/** Reusable local intake for the future authorized private audio uploader.
 * It never sends files, creates records, or exposes a storage URL. */
export function ArticleAudioPreflight({locale,onReady,busy=false}:{locale:Locale;onReady:(value:AudioPreflight)=>void;busy?:boolean}){
 const t=(en:string,es:string)=>locale==='es'?es:en;
 const [file,setFile]=useState<File|null>(null),[url,setUrl]=useState<string|null>(null),[duration,setDuration]=useState<number|null>(null),[problem,setProblem]=useState(''),[caption,setCaption]=useState(''),[credit,setCredit]=useState(''),[transcript,setTranscript]=useState('');
 const current=useRef<string|null>(null);
 useEffect(()=>()=>{if(current.current)URL.revokeObjectURL(current.current);},[]);
 function select(next:File|null){
  if(current.current)URL.revokeObjectURL(current.current);current.current=null;setFile(null);setUrl(null);setDuration(null);setProblem('');setCaption('');setCredit('');setTranscript('');
  if(!next)return;
  const issue=audioFileProblem(next);if(issue){setProblem(issue==='format'?t('Unsupported audio format.','Formato de audio no admitido.'):t('Choose a nonempty audio file up to 10 MiB.','Elija un archivo de audio no vacío de hasta 10 MiB.'));return;}
  const local=URL.createObjectURL(next);current.current=local;setFile(next);setUrl(local);
 }
 return <section className="space-y-3 rounded-xl border border-border bg-white p-4"><h2 className="font-semibold text-deep">{t('Audio preflight','Comprobación de audio')}</h2><p className="text-xs text-muted-foreground">{t('Local file preview only. No upload occurs here.','Vista previa local. Aquí no se carga ningún archivo.')}</p>
 <label className="block text-sm">{t('Audio file','Archivo de audio')}<input disabled={busy} type="file" accept={AUDIO_MIME_TYPES.join(',')} onChange={e=>select(e.target.files?.[0]??null)} className="mt-1 block w-full text-sm"/></label>
 {url&&file&&<><audio key={url} controls preload="metadata" src={url} className="w-full" aria-label={t('Audio preview','Vista previa de audio')} onLoadedMetadata={e=>{if(current.current!==url)return;const d=e.currentTarget.duration;if(validAudioDuration(d)){setDuration(d);setProblem('');}else setProblem(t('Invalid or unsupported duration.','Duración inválida o no admitida.'));}} onError={()=>{if(current.current===url){setDuration(null);setProblem(t('The browser could not decode this recording.','El navegador no pudo decodificar esta grabación.'));}}}/>
 <p className="text-xs text-muted-foreground">{file.name} · {(file.size/1048576).toFixed(2)} / {MAX_AUDIO_BYTES/1048576} MiB{duration!==null?' · '+audioDurationLabel(duration):''}</p>
 <label className="block text-sm">{t('Caption','Leyenda')}<input value={caption} maxLength={600} onChange={e=>setCaption(e.target.value)} className="mt-1 block w-full rounded-lg border border-border p-2"/></label>
 <label className="block text-sm">{t('Credit','Crédito')}<input value={credit} maxLength={240} onChange={e=>setCredit(e.target.value)} className="mt-1 block w-full rounded-lg border border-border p-2"/></label>
 <label className="block text-sm">{t('Transcript (required)','Transcripción (obligatoria)')}<textarea rows={5} value={transcript} maxLength={20000} onChange={e=>setTranscript(e.target.value)} className="mt-1 block w-full rounded-lg border border-border p-2"/></label>
 <button type="button" disabled={busy||duration===null||!!problem||!transcript.trim()} onClick={()=>{if(duration!==null&&!problem&&transcript.trim())onReady({file,durationSeconds:duration,caption:caption.trim(),credit:credit.trim(),transcript:transcript.trim()});}} className="rounded-lg bg-blue-600 px-3 py-2 text-sm font-semibold text-white disabled:opacity-50">{t('Confirm local audio','Confirmar audio local')}</button></>}
 {problem&&<p role="alert" className="text-sm text-breaking">{problem}</p>}</section>;
}
