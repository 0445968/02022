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

export function PrivateDraftMediaPanel({canReview,locale='en',onBusyChange,onChanged}:{canReview:boolean;locale?:Locale;onBusyChange?:(busy:boolean)=>void;onChanged?:()=>void}){
  const es=locale==='es';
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
  const [reason,setReason]=useState('');

  const refresh=useCallback(async(signal?:AbortSignal)=>{
    const response=await fetch('/api/media/drafts',{cache:'no-store',signal});
    const data=await response.json() as {drafts?:Draft[];quota?:PrivateUploadQuota|null;error?:string};
    if(!response.ok)throw new Error(data.error??'Unable to list drafts');
    if(signal?.aborted)return;
    setDrafts(data.drafts??[]);setQuota(data.quota??null);
  },[]);
  useEffect(()=>{
    const controller=new AbortController();
    const timer=setTimeout(()=>void refresh(controller.signal).catch((e:unknown)=>{if(!controller.signal.aborted)setError(e instanceof Error?e.message:'Draft list unavailable');}),0);
    return ()=>{clearTimeout(timer);controller.abort();};
  },[refresh]);

  function chooseFile(next:File|null){if(busy)return;setError(null);if(!next){setFile(null);return;}if(!['image/jpeg','image/png','image/webp','image/gif','image/avif'].includes(next.type)){setFile(null);setError(es?'Selecciona una imagen compatible.':'Choose a supported image.');return;}setFile(next);}
  async function upload(){
    if(!file||!quota||quota.remainingSlots===0||file.size>quota.maxFileBytes)return;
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
    setBusy(true);onBusyChange?.(true);setError(null);
    try{
      const response=await fetch(`/api/media/drafts/${id}/preview`,{cache:'no-store'});
      const data=await response.json() as {error?:string;signedUrl?:string};
      if(!response.ok||!data.signedUrl)throw new Error(data.error??'Preview failed');
      window.open(data.signedUrl,'_blank','noopener,noreferrer');
    }catch(e){setError(e instanceof Error?e.message:'Preview failed');}
    finally{setBusy(false);onBusyChange?.(false);}
  }
  function choose(d:Draft){
    setSelected(d.id);setRightsStatus(d.rightsStatus??'owned');
    setRightsNotes(d.review?.rightsNotes??'');setCredit(d.review?.credit??'');
    setLicenseName(d.review?.licenseName??'');setAltText('');setTitle('');
    setReason('');setConfirmRights(false);setError(null);
  }
  async function act(id:string,kind:'approve'|'reject'){
    setBusy(true);onBusyChange?.(true);setError(null);setNotice(null);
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
  return <section id="ct-private-draft-panel" aria-label="Private media drafts"
    className="min-w-0 rounded-lg border border-border bg-background p-3">
    <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
      <div>
        <h2 className="text-base font-semibold text-foreground">Private media drafts</h2>
        <p className="mt-1 text-sm text-muted-foreground">Secure uploads and rights review before publication.</p>
      </div>
      <button className={button} type="button" disabled={busy}
        onClick={()=>void refresh().catch((e:unknown)=>setError(e instanceof Error?e.message:'Refresh failed'))}>
        <RefreshCw size={16}/> Refresh
      </button>
    </div>
    {quota&&<div className="mb-4 rounded-lg border border-border p-3 text-sm">
      <div className="flex flex-wrap justify-between gap-2"><strong>{es?'Cupo de cargas privadas':'Private upload allowance'}</strong><span>{quota.usedSlots}{quota.maxSlots===null?(es?' · Sin cupo acumulado':' · No cumulative cap'):' / '+quota.maxSlots}</span></div>
      {quota.maxSlots!==null&&<div className="mt-2 h-2 overflow-hidden rounded-full bg-surface-muted"><div className="h-full bg-primary" style={{width:Math.min(100,quota.usedSlots/quota.maxSlots*100)+'%'}}/></div>}
      <p className="mt-2 text-xs text-muted-foreground">{quota.maxSlots===null?(es?'Sin límite editorial acumulado. Máximo 10 MiB por archivo; siguen vigentes las verificaciones y los límites del proveedor.':'No cumulative editorial cap. Maximum 10 MiB per file; validation and provider limits still apply.'):es?`${quota.remainingSlots} cargas disponibles. Máximo 10 MiB por archivo. Las reservas y los originales retenidos cuentan para el cupo.`:`${quota.remainingSlots} uploads remaining. Maximum 10 MiB per file. Reserved paths and retained originals count toward the allowance.`}</p>
      {quota.remainingSlots===0&&<p role="status" className="mt-2 text-xs">{es?'Cupo agotado. Solicite una revisión del almacenamiento.':'Allowance exhausted. Request a storage review.'}</p>}
    </div>}
    <div className="mb-4 space-y-3">
      <div onDragOver={e=>{e.preventDefault();if(!busy)setDragging(true);}} onDragLeave={()=>setDragging(false)} onDrop={e=>{e.preventDefault();setDragging(false);if(!busy)chooseFile(e.dataTransfer.files[0]??null);}} className={"relative flex min-h-[16rem] flex-col items-center justify-center gap-3 rounded-2xl border-2 border-dashed p-5 text-center "+(dragging?"border-primary bg-primary/10":"border-border bg-surface-muted/50")}>
        <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-primary/10 text-primary"><UploadCloud size={26}/></span>
        <label htmlFor="ct-private-upload" className="text-base font-semibold text-deep">{es?'Imagen privada':'Private image'}</label>
        <p className="text-sm text-muted-foreground">{es?'Arrastra una imagen aquí o selecciona un archivo.':'Drag an image here or choose a file.'}</p>
        <input ref={uploadInput} id="ct-private-upload" type="file" accept="image/jpeg,image/png,image/webp,image/gif,image/avif" disabled={busy}
          className="sr-only" onChange={e=>{chooseFile(e.target.files?.[0]??null);e.target.value='';}}/>
        <button type="button" disabled={busy} onClick={()=>uploadInput.current?.click()} className="rounded-xl border border-border bg-white px-4 py-2 text-sm font-semibold focus-visible:ring-2 focus-visible:ring-ring">{es?'Elegir archivo':'Choose file'}</button>
        {file&&<p className="max-w-full break-all text-sm font-medium text-deep">{file.name} · {(file.size/1024).toFixed(0)} KB</p>}
      </div>
      <button type="button" className={button} disabled={!file||busy||!quota||quota.remainingSlots===0||file.size>quota.maxFileBytes} onClick={()=>void upload()}>
        <UploadCloud size={16}/> Upload privately
      </button>
    </div>
    {error&&<p role="alert" className="mb-3 text-sm text-red-600">{error}</p>}
    {notice&&<p role="status" className="mb-3 text-sm">{notice}</p>}
    <div className="space-y-2">
      {drafts.length===0&&<p className="text-sm text-muted-foreground">No private drafts available.</p>}
      {drafts.map(d=><div key={d.id} className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border p-3">
        <div className="min-w-0">
          <p className="truncate text-sm font-medium">{d.fileName}</p>
          <p className="text-xs text-muted-foreground">{d.state} · {(d.fileSizeBytes/1024).toFixed(0)} KB</p>
        </div>
        <div className="flex gap-2">
          <button type="button" className={button} disabled={busy} onClick={()=>void preview(d.id)}>
            <Eye size={15}/> Preview
          </button>
          {canReview&&(d.state==='pending'||d.state==='failed')&&
            <button type="button" className={button} disabled={busy} onClick={()=>choose(d)}>Review</button>}
          {d.state==='published'&&<span className="flex items-center gap-1 text-sm"><CheckCircle2 size={16}/> Approved</span>}
        </div>
      </div>)}
    </div>
    {canReview&&current&&(current.state==='pending'||current.state==='failed')&&<div className="mt-5 space-y-3 border-t border-border pt-4">
      <h3 className="text-sm font-semibold">Review {current.fileName}</h3>
      <p className="text-xs text-muted-foreground">
        Publication will copy the verified original into the public bucket. Retried rights must match the original decision.
      </p>
      <label className="block text-sm">Rights category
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
      </div>}
    </div>}
  </section>;
}
