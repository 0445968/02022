'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import type {PrivateUploadQuota} from '@/lib/permissions/private-upload-quota';
import type {Locale} from '@/types';
import { CheckCircle2, Eye, RefreshCw, UploadCloud, XCircle } from 'lucide-react';

type Review={reviewedBy:string|null;rightsNotes:string|null;licenseName:string|null;credit:string|null;licenseExpiresAt:string|null};
type Draft={
  id:string;fileName:string;mimeType:string;fileSizeBytes:number;
  state:'pending'|'publishing'|'published'|'rejected'|'failed';
  createdAt:string;reviewedAt:string|null;rightsStatus:string|null;
  reviewReason:string|null;publishedMediaId:string|null;review:Review|null;
};
const choices=[['owned','Owned'],['staff_created','Staff-created'],['licensed','Licensed'],['public_domain','Public domain'],['creative_commons','Creative Commons']];
const field='w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground';
const button='inline-flex items-center gap-2 rounded-lg border border-border px-3 py-2 text-sm text-foreground disabled:opacity-50';

export function PrivateDraftMediaPanel({canReview:allowReview,locale='en',onBusyChange,onChanged}:{canReview:boolean;locale?:Locale;onBusyChange?:(busy:boolean)=>void;onChanged?:()=>void}){
  const es=locale==='es',t=(en:string,sp:string)=>es?sp:en;
  const [filter,setFilter]=useState<'all'|'review'|'published'|'rejected'>('all');
  const [query,setQuery]=useState('');
  const [previewLink,setPreviewLink]=useState<{id:string;url:string}|null>(null);
  const [quota,setQuota]=useState<PrivateUploadQuota|null>(null);
  const [drafts,setDrafts]=useState<Draft[]>([]);
  const [file,setFile]=useState<File|null>(null);
  const [dragging,setDragging]=useState(false);
  const uploadInput=useRef<HTMLInputElement>(null);
  const [selected,setSelected]=useState<string|null>(null);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState<string|null>(null);
  const [notice,setNotice]=useState<string|null>(null);
  const [rightsStatus,setRightsStatus]=useState('owned');
  const [rightsNotes,setRightsNotes]=useState('');
  const [credit,setCredit]=useState('');
  const [licenseName,setLicenseName]=useState('');
  const [altText,setAltText]=useState('');
  const [title,setTitle]=useState('');
  const [confirmRights,setConfirmRights]=useState(false);
  const [reviewGranted,setReviewGranted]=useState(false);
  const canReview=allowReview&&reviewGranted;
  const [reason,setReason]=useState('');

  const refresh=useCallback(async(signal?:AbortSignal)=>{
    const response=await fetch('/api/media/drafts',{cache:'no-store',signal});
    const data=await response.json() as {canReview?:boolean;drafts?:Draft[];quota?:PrivateUploadQuota|null;error?:string};
    if(!response.ok)throw new Error(data.error??'Unable to list drafts');
    if(signal?.aborted)return;
    setReviewGranted(data.canReview===true);setDrafts(data.drafts??[]);setQuota(data.quota??null);
  },[]);
  useEffect(()=>{
    const controller=new AbortController();
    const timer=setTimeout(()=>void refresh(controller.signal).catch((e:unknown)=>{if(!controller.signal.aborted)setError(e instanceof Error?e.message:'Draft list unavailable');}),0);
    return ()=>{clearTimeout(timer);controller.abort();};
  },[refresh]);

  function chooseFile(next:File|null){if(busy)return;setError(null);if(!next){setFile(null);return;}if(!['image/jpeg','image/png','image/webp','image/gif','image/avif'].includes(next.type)){setFile(null);setError(es?'Selecciona una imagen compatible.':'Choose a supported image.');return;}setFile(next);}
  async function resizePhoto(){
    if(!file||busy||!quota||quota.maxSlots!==null||!['image/jpeg','image/png','image/webp','image/avif'].includes(file.type))return;
    setBusy(true);onBusyChange?.(true);setError(null);
    try{
      const bitmap=await createImageBitmap(file);
      try{
        const canvas=document.createElement('canvas');
        const limit=Math.min(quota.maxFileBytes,4*1024*1024);
        for(const edge of [2400,1920,1440,1080]){
          const scale=Math.min(1,edge/Math.max(bitmap.width,bitmap.height));
          canvas.width=Math.max(1,Math.round(bitmap.width*scale));
          canvas.height=Math.max(1,Math.round(bitmap.height*scale));
          const context=canvas.getContext('2d');if(!context)throw Error();
          context.drawImage(bitmap,0,0,canvas.width,canvas.height);
          const blob=await new Promise<Blob|null>(resolve=>canvas.toBlob(resolve,'image/webp',file.type==='image/png'?0.92:0.82));
          if(blob&&blob.size>0&&blob.size<=limit&&['image/webp','image/png'].includes(blob.type)){
            setFile(new File([blob],file.name.replace(/\.[^.]+$/,'')+(blob.type==='image/png'?'.png':'.webp'),{type:blob.type}));
            setNotice(t('Resized copy ready. Your original is unchanged.','Copia lista. El original no cambió.'));
            return;
          }
        }
        throw Error();
      }finally{bitmap.close();}
    }catch{setError(t('Unable to resize. Choose a smaller photo.','No se pudo ajustar. Elige una foto más pequeña.'));}
    finally{setBusy(false);onBusyChange?.(false);}
  }
  async function upload(){
    if(busy||!file||!quota||quota.remainingSlots===0||file.size>quota.maxFileBytes)return;
    setBusy(true);onBusyChange?.(true);setError(null);setNotice(null);
    try{
      const form=new FormData();form.append('file',file);
      const response=await fetch('/api/media/drafts',{method:'POST',body:form});
      const data=await response.json() as {error?:string};
      if(!response.ok)throw new Error(data.error??'Upload failed');
      await refresh();setFile(null);setNotice('Media uploaded privately for review.');
    }catch(e){setError(e instanceof Error?e.message:'Upload failed');await refresh().catch(()=>setQuota(null));}
    finally{setBusy(false);onBusyChange?.(false);}
  }
  async function preview(id:string){
    if(busy)return;
    setPreviewLink(null);setBusy(true);onBusyChange?.(true);setError(null);
    try{
      const response=await fetch(`/api/media/drafts/${id}/preview`,{cache:'no-store'});
      const data=await response.json() as {error?:string;signedUrl?:string};
      if(!response.ok||!data.signedUrl)throw new Error(data.error??'Preview failed');
      // Keep the short-lived signed URL only in this mounted panel; a deliberate link click avoids popup blocking.
      const url=new URL(data.signedUrl,window.location.origin);
      if(url.protocol!=='https:'&&!(url.protocol==='http:'&&['localhost','127.0.0.1'].includes(url.hostname)))throw Error('Invalid preview URL');
      setPreviewLink({id,url:url.href});
    }catch(e){setError(e instanceof Error?e.message:'Preview failed');}
    finally{setBusy(false);onBusyChange?.(false);}
  }
  function choose(d:Draft){
    setPreviewLink(null);setSelected(d.id);setRightsStatus(d.rightsStatus??'owned');
    setRightsNotes(d.review?.rightsNotes??'');setCredit(d.review?.credit??'');
    setLicenseName(d.review?.licenseName??'');setAltText('');setTitle('');
    setReason('');setConfirmRights(false);setError(null);
  }
  async function act(id:string,kind:'approve'|'reject'){
    if(busy||!canReview||selected!==id)return;
    setPreviewLink(null);setBusy(true);onBusyChange?.(true);setError(null);setNotice(null);
    try{
      const payload=kind==='reject'?{reason}:{
        rightsStatus,rightsNotes,licenseName,credit,altText,title,
        licenseExpiresAt:null,confirmRights
      };
      const response=await fetch(`/api/media/drafts/${id}/${kind}`,{
        method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)
      });
      const data=await response.json() as {error?:string};
      if(!response.ok)throw new Error(data.error??'Review failed');
      await refresh();setSelected(null);
      setNotice(kind==='approve'?'Public media approved.':'Draft rejected; private original retained.');
      if(kind==='approve')onChanged?.();
    }catch(e){setError(e instanceof Error?e.message:'Review failed');}
    finally{setBusy(false);onBusyChange?.(false);}
  }
  const current=drafts.find(d=>d.id===selected);
  const pending=drafts.filter(d=>d.state==='pending'||d.state==='failed').length;
  const visible=drafts.filter(d=>(filter==='all'||(filter==='review'?(d.state==='pending'||d.state==='failed'):d.state===filter))&&d.fileName.toLowerCase().includes(query.trim().toLowerCase()));
  const states:Record<Draft['state'],string>={pending:t('Pending review','Pendiente de revisión'),publishing:t('Publishing','Publicando'),published:t('Approved','Aprobado'),rejected:t('Rejected','Rechazado'),failed:t('Needs attention','Requiere atención')};
  return <section id="ct-private-draft-panel" aria-label={t("Private media drafts","Archivos privados")} aria-busy={busy}
    className="min-w-0 rounded-lg border border-border bg-background p-3">
    <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
      <div>
        <h2 className="text-sm font-semibold text-deep">{t("Private media drafts","Archivos privados")}</h2>
      </div>
      <button className={button} type="button" disabled={busy}
        onClick={()=>{setPreviewLink(null);void refresh().catch((e:unknown)=>setError(e instanceof Error?e.message:'Refresh failed'));}}>
        <RefreshCw size={16}/> {t('Refresh','Actualizar')}
      </button>
    </div>
    {quota&&quota.maxSlots!==null&&<div className="mb-4 rounded-lg border border-border p-3 text-sm">
      <div className="flex flex-wrap justify-between gap-2"><strong>{es?'Cupo de cargas privadas':'Private upload allowance'}</strong><span>{quota.usedSlots}{quota.maxSlots===null?(es?' · Sin cupo acumulado':' · No cumulative cap'):' / '+quota.maxSlots}</span></div>
      {quota.maxSlots!==null&&<div className="mt-2 h-2 overflow-hidden rounded-full bg-surface-muted"><div className="h-full bg-primary" style={{width:Math.min(100,quota.usedSlots/quota.maxSlots*100)+'%'}}/></div>}
      <p className="mt-2 text-xs text-muted-foreground">{quota.maxSlots===null?(es?'Sin límite editorial acumulado. Máximo 10 MiB por archivo; siguen vigentes las verificaciones y los límites del proveedor.':'No cumulative editorial cap. Maximum 10 MiB per file; validation and provider limits still apply.'):es?`${quota.remainingSlots} cargas disponibles. Máximo 10 MiB por archivo. Las reservas y los originales retenidos cuentan para el cupo.`:`${quota.remainingSlots} uploads remaining. Maximum 10 MiB per file. Reserved paths and retained originals count toward the allowance.`}</p>
      {quota.remainingSlots===0&&<p role="status" className="mt-2 text-xs">{es?'Cupo agotado. Solicite una revisión del almacenamiento.':'Allowance exhausted. Request a storage review.'}</p>}
    </div>}
    <div className="mb-4 space-y-3">
      <div onDragOver={e=>{e.preventDefault();if(!busy)setDragging(true);}} onDragLeave={()=>setDragging(false)} onDrop={e=>{e.preventDefault();setDragging(false);if(!busy){if(e.dataTransfer.files.length>1){setError(t('Select one private original at a time.','Seleccione un original privado a la vez.'));return;}chooseFile(e.dataTransfer.files[0]??null);}}} className={"relative flex min-h-[10rem] flex-col items-center justify-center gap-2 rounded-xl border border-dashed p-4 text-center "+(dragging?"border-primary bg-primary/10":"border-border bg-surface-muted/50")}>
        <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-primary/10 text-primary"><UploadCloud size={26}/></span>
        <label htmlFor="ct-private-upload" className="text-base font-semibold text-deep">{es?'Imagen privada':'Private image'}</label>
        <p className="text-sm text-muted-foreground">{es?'Arrastra una imagen aquí o selecciona un archivo.':'Drag an image here or choose a file.'}</p>
        <input ref={uploadInput} id="ct-private-upload" type="file" accept="image/jpeg,image/png,image/webp,image/gif,image/avif" disabled={busy}
          className="sr-only" onChange={e=>{chooseFile(e.target.files?.[0]??null);e.target.value='';}}/>
        <button type="button" disabled={busy} onClick={()=>uploadInput.current?.click()} className="rounded-xl border border-border bg-white px-4 py-2 text-sm font-semibold focus-visible:ring-2 focus-visible:ring-ring">{es?'Elegir archivo':'Choose file'}</button>
        {file&&<div className="flex flex-wrap items-center justify-center gap-2 text-xs"><span className="max-w-full break-all font-medium text-deep">{file.name} · {(file.size/1024).toFixed(0)} KB</span><button type="button" disabled={busy} onClick={()=>chooseFile(null)} className="underline text-muted-foreground">{t('Remove','Quitar')}</button></div>}
        {file&&quota&&quota.maxSlots===null&&file.size>4*1024*1024&&file.type!=='image/gif'&&<button className={button} type="button" disabled={busy} onClick={()=>void resizePhoto()}>{t("Resize a still copy for upload (removes metadata)","Ajustar una copia fija para subir (sin metadatos)")}</button>}
        {file&&quota&&file.size>quota.maxFileBytes&&<p role="alert" className="text-xs text-breaking">{t('File exceeds the private upload limit.','El archivo supera el límite de carga privada.')}</p>}
      </div>
      <button type="button" className={button} disabled={!file||busy||!quota||quota.remainingSlots===0||file.size>quota.maxFileBytes} onClick={()=>void upload()}>
        <UploadCloud size={16}/> {busy?t("Processing…","Procesando…"):t("Upload privately","Cargar de forma privada")}
      </button>
    </div>
    {error&&<p role="alert" className="mb-3 text-sm text-red-600">{error}</p>}
    {notice&&<p role="status" className="mb-3 text-sm">{notice}</p>}
    <div className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2"><h3 className="text-sm font-semibold text-deep">{t('Submitted files','Archivos enviados')}</h3><span className="text-xs text-muted-foreground">{pending} {t('awaiting review or retry','pendientes de revisión o reintento')}</span></div>
      <div className="flex flex-wrap gap-1 rounded-lg border border-border bg-white p-1" aria-label={t('Private draft filters','Filtros de archivos privados')}>
        {([['all',t('All','Todos')],['review',t('Needs review','Requieren revisión')],['published',t('Approved','Aprobados')],['rejected',t('Rejected','Rechazados')]] as const).map(([key,label])=><button key={key} type="button" aria-pressed={filter===key} onClick={()=>{setFilter(key);setPreviewLink(null);}} className={'rounded-md px-2.5 py-1.5 text-xs font-semibold '+(filter===key?'bg-deep text-white':'text-muted-foreground hover:bg-surface-muted')}>{label}</button>)}
      </div>
      <input type="search" aria-label={t('Search private files','Buscar archivos privados')} placeholder={t('Search filenames…','Buscar archivos…')} value={query} onChange={event=>{setQuery(event.target.value);setPreviewLink(null);}} className={field}/>
      {visible.length===0&&<p className="rounded-lg border border-border px-3 py-5 text-center text-xs text-muted-foreground">{t('No matching private drafts.','No hay archivos privados que coincidan.')}</p>}
      {visible.map(d=><div key={d.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-white p-2.5">
        <div className="min-w-0 flex-1"><p className="break-all text-sm font-medium">{d.fileName}</p><p className="text-xs text-muted-foreground">{states[d.state]} · {(d.fileSizeBytes/1024).toFixed(0)} KB</p></div>
        <div className="flex gap-2">
          <button type="button" className={button} disabled={busy} onClick={()=>void preview(d.id)}>
            <Eye size={15}/> {t("Preview","Vista previa")}
          </button>
          {canReview&&(d.state==='pending'||d.state==='failed')&&
            <button type="button" className={button} disabled={busy} onClick={()=>choose(d)}>{t("Review","Revisar")}</button>}
          {d.state==='published'&&<span className="flex items-center gap-1 text-sm"><CheckCircle2 size={16}/> {t("Approved","Aprobado")}</span>}
        </div>
        {previewLink?.id===d.id&&<div className="flex w-full flex-wrap items-center justify-between gap-2 rounded-md bg-surface-muted px-3 py-2 text-xs"><a href={previewLink.url} target="_blank" rel="noopener noreferrer" referrerPolicy="no-referrer" className="font-semibold text-primary underline">{t("Open secure preview","Abrir vista previa segura")}</a><button type="button" onClick={()=>setPreviewLink(null)} className="text-muted-foreground underline">{t("Dismiss","Cerrar")}</button></div>}
      </div>)}
    </div>
    {canReview&&current&&(current.state==='pending'||current.state==='failed')&&<div className="mt-5 space-y-3 border-t border-border pt-4">
      <h3 className="text-sm font-semibold">{t("Review","Revisar")} {current.fileName}</h3>
      <p className="text-xs text-muted-foreground">
        Publication will copy the verified original into the public bucket. Retried rights must match the original decision.
      </p>
      <fieldset disabled={busy} className="min-w-0 space-y-3 disabled:opacity-60"><label className="block text-sm">Rights category
        <select className={field} value={rightsStatus} onChange={e=>setRightsStatus(e.target.value)}>
          {choices.map(([v,label])=><option key={v} value={v}>{label}</option>)}
        </select>
      </label>
      <label className="block text-sm">Rights evidence / review notes
        <textarea className={field} rows={2} value={rightsNotes} onChange={e=>setRightsNotes(e.target.value)}/>
      </label>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block text-sm">License name
          <input className={field} value={licenseName} onChange={e=>setLicenseName(e.target.value)}/>
        </label>
        <label className="block text-sm">Credit / attribution
          <input className={field} value={credit} onChange={e=>setCredit(e.target.value)}/>
        </label>
        <label className="block text-sm">Alternative text
          <input className={field} value={altText} onChange={e=>setAltText(e.target.value)}/>
        </label>
        <label className="block text-sm">Public title
          <input className={field} value={title} onChange={e=>setTitle(e.target.value)}/>
        </label>
      </div>
      <label className="flex items-start gap-2 text-sm">
        <input type="checkbox" checked={confirmRights} onChange={e=>setConfirmRights(e.target.checked)}/>
        I verified this image has permission for public distribution.
      </label>
      <button type="button" className={button} disabled={busy||!confirmRights||rightsNotes.trim().length<10}
        onClick={()=>void act(current.id,'approve')}>
        <CheckCircle2 size={16}/> {current.state==='failed'?'Retry promotion':'Approve and publish media'}
      </button>
      {current.state==='pending'&&<div className="flex flex-wrap items-end gap-2">
        <label className="flex-1 text-sm">Rejection reason
          <input className={field} value={reason} onChange={e=>setReason(e.target.value)}/>
        </label>
        <button type="button" className={button} disabled={busy||reason.trim().length<8}
          onClick={()=>void act(current.id,'reject')}><XCircle size={16}/> Reject</button>
      </div>}</fieldset>
    </div>}
  </section>;
}
