'use client';
import {useRef,useState} from 'react';
import {createClient} from '@/lib/db/supabase-client';
import {ArticleAudioPreflight} from '@/components/editorial/story-editor/ArticleAudioPreflight';
import {audioId,validAudioPath,privateAudioMime,AUDIO_RIGHTS,type AudioInventory,type AudioAsset} from '@/lib/permissions/article-audio';
import type {AudioPreflight} from '@/lib/permissions/article-audio-preflight';
import type {Locale} from '@/types';
export function PrivateAudioWorkspace({initial,locale,userId}:{initial:AudioInventory;locale:Locale;userId:string}){
 const t=(en:string,es:string)=>locale==='es'?es:en;
 const [data,setData]=useState(initial),[busy,setBusy]=useState(false),[error,setError]=useState(''),[preview,setPreview]=useState<{id:string;url:string}|null>(null),[review,setReview]=useState<AudioAsset|null>(null),[rights,setRights]=useState<string>('owned'),[note,setNote]=useState(''),[license,setLicense]=useState(''),[expires,setExpires]=useState(''),[embargo,setEmbargo]=useState('');
 const lock=useRef(false),api='/api/newsroom/audio';
 async function json(path=api,body?:unknown){const r=await fetch(path,{cache:'no-store',...(body?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}:{})});if(!r.ok)throw Error('Unavailable');return await r.json();}
 async function run(fn:()=>Promise<void>){if(lock.current)return;lock.current=true;setBusy(true);setError('');try{await fn();}catch{setError(t('Result could not be confirmed. Refresh before retrying; reservations are not released.','No se pudo confirmar el resultado. Actualice antes de reintentar; no se liberan las reservas.'));}finally{lock.current=false;setBusy(false);}}
 async function refresh(){setData(await json());}
 function upload(v:AudioPreflight){void run(async()=>{
  if(!privateAudioMime(v.file.type)){setError(t('Private intake initially supports MP3 and WAV only.','La carga privada admite inicialmente MP3 y WAV.'));return;}
  const r=await json(api,{action:'reserve',name:v.file.name,mime:v.file.type,bytes:v.file.size,duration:v.durationSeconds,caption:v.caption,credit:v.credit,transcript:v.transcript});
  if(!audioId(r.id)||!validAudioPath(r.path,userId,r.id,v.file.type))throw Error('Invalid reservation');
  const db=createClient(),{data:{user},error:authError}=await db.auth.getUser();if(authError||user?.id!==userId)throw Error('Session changed');
  const {error:storageError}=await db.storage.from('article-audio').upload(r.path,v.file,{contentType:v.file.type,cacheControl:'0',upsert:false});if(storageError)throw storageError;
  await json(api,{action:'finish',id:r.id});await refresh();
 });}
 function decide(action:'approve'|'reject'){if(!review)return;void run(async()=>{await json(api,{action,id:review.id,rights:action==='approve'?rights:null,note,license:license.trim()||null,expires:expires?new Date(expires).toISOString():null,embargo:embargo?new Date(embargo).toISOString():null});setReview(null);setPreview(null);await refresh();});}
 return <div className="space-y-4">
 {data.canUpload&&<><p className="text-xs text-muted-foreground">{t('MP3/WAV · up to 10 MiB · ten reserved files per account in this initial private workflow.','MP3/WAV · hasta 10 MiB · diez reservas por cuenta en este flujo privado inicial.')}</p><ArticleAudioPreflight locale={locale} onReady={upload} busy={busy}/></>}
 <button type="button" disabled={busy} onClick={()=>void run(refresh)} className="text-sm text-primary underline">{t('Refresh inventory','Actualizar inventario')}</button>
 {error&&<p role="alert" className="text-sm text-breaking">{error}</p>}
 <section className="divide-y divide-border rounded-xl border border-border bg-white p-3">{data.items.length===0&&<p className="text-sm text-muted-foreground">{t('No accessible recordings.','No hay grabaciones accesibles.')}</p>}{data.items.map(a=><article key={a.id} className="space-y-2 py-3"><div className="flex flex-wrap items-center justify-between gap-2"><h2 className="font-medium text-deep">{a.name}</h2><span className="rounded bg-surface-muted px-2 py-1 text-xs">{a.state}</span></div><p className="text-xs text-muted-foreground">{a.caption} {a.credit?' · '+a.credit:''}</p>
 {a.state==='reserved'&&a.mine&&<button disabled={busy} type="button" onClick={()=>void run(async()=>{await json(api,{action:'finish',id:a.id});await refresh();})} className="text-xs text-primary underline">{t('Verify existing upload','Verificar carga existente')}</button>}
 {(a.state==='pending'||a.state==='approved')&&<button disabled={busy} type="button" onClick={()=>void run(async()=>{const r=await json(api+'?preview='+a.id);if(typeof r.url!=='string'||!r.url.startsWith('https://')&&!r.url.startsWith('http://127.0.0.1:')&&!r.url.startsWith('http://localhost:'))throw Error('Invalid preview');setPreview({id:a.id,url:r.url});})} className="text-xs text-primary underline">{t('Load private preview (60 seconds)','Cargar vista privada (60 segundos)')}</button>}
 {preview?.id===a.id&&<audio controls preload="none" src={preview.url} className="w-full" aria-label={a.name}/>}
 <details><summary className="text-xs font-medium">{t('Transcript','Transcripción')}</summary><p className="whitespace-pre-wrap break-words text-sm">{a.transcript}</p></details>
 {data.canReview&&!a.mine&&a.state==='pending'&&<button disabled={busy} type="button" onClick={()=>{setReview(a);setNote('');setRights('owned');setLicense('');setExpires('');setEmbargo('');}} className="text-xs font-semibold text-primary">{t('Review rights','Revisar derechos')}</button>}
 </article>)}</section>
 {review&&<section className="space-y-3 rounded-xl border border-border bg-white p-4"><h2 className="font-semibold">{t('Independent rights review','Revisión independiente de derechos')} · {review.name}</h2><p className="text-xs text-muted-foreground">{t('Approval keeps the original private. It does not publish the recording.','La aprobación conserva el original privado. No publica la grabación.')}</p>
 <label className="block text-sm">{t('Rights status','Estado de derechos')}<select value={rights} onChange={e=>setRights(e.target.value)} className="block w-full rounded border border-border p-2">{AUDIO_RIGHTS.map(v=><option key={v}>{v}</option>)}</select></label>
 <label className="block text-sm">{t('License','Licencia')}<input maxLength={250} value={license} onChange={e=>setLicense(e.target.value)} className="block w-full rounded border border-border p-2"/></label>
 <label className="block text-sm">{t('Expiration (local time)','Vencimiento (hora local)')}<input type="datetime-local" value={expires} onChange={e=>setExpires(e.target.value)} className="block w-full rounded border border-border p-2"/></label>
 <label className="block text-sm">{t('Embargo (local time)','Embargo (hora local)')}<input type="datetime-local" value={embargo} onChange={e=>setEmbargo(e.target.value)} className="block w-full rounded border border-border p-2"/></label>
 <label className="block text-sm">{t('Rights evidence / decision reason','Evidencia de derechos / motivo')}<textarea value={note} maxLength={4000} onChange={e=>setNote(e.target.value)} className="block w-full rounded border border-border p-2"/></label>
 <div className="flex flex-wrap gap-3"><button type="button" disabled={busy||note.trim().length<10} onClick={()=>decide('approve')} className="rounded bg-blue-600 px-3 py-2 text-sm text-white disabled:opacity-50">{t('Approve privately','Aprobar en privado')}</button><button type="button" disabled={busy||note.trim().length<10} onClick={()=>decide('reject')} className="rounded border border-border px-3 py-2 text-sm">{t('Reject','Rechazar')}</button><button type="button" onClick={()=>setReview(null)} className="text-sm underline">{t('Cancel','Cancelar')}</button></div></section>}
 </div>;
}
