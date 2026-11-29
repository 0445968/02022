'use client';
import {useEffect,useRef,useState} from 'react';
import Image from 'next/image';
import {optimizeImage,type OptimizedImage,type ImageMetadata} from '@/lib/services/image-optimizer';
type Row={id:number;source:File;result?:OptimizedImage;preview?:string;error?:string;removed?:boolean};
export function BatchImageOptimizer({files,onUploadReady,onDiscard,defaults={},locale='en'}:{files:File[];onUploadReady:(items:OptimizedImage[])=>void;onDiscard:()=>void;defaults?:Partial<ImageMetadata>;locale?:'en'|'es'}){
 const es=locale==='es',t=(a:string,b:string)=>es?b:a;
 const [rows,setRows]=useState<Row[]>(()=>files.map((source,id)=>({id,source})));
 const [busy,setBusy]=useState(false),[progress,setProgress]=useState(0);
 const controller=useRef<AbortController|null>(null),urls=useRef(new Set<string>());
 useEffect(()=>{const owned=urls.current;return()=>{controller.current?.abort();for(const url of owned)URL.revokeObjectURL(url);owned.clear();};},[]);
 const patch=(id:number,values:Partial<Row>)=>setRows(old=>old.map(row=>row.id===id?{...row,...values}:row));
 async function process(){
  if(controller.current)return;const pending=rows.filter(row=>!row.removed&&!row.result);if(!pending.length)return;
  const c=new AbortController();controller.current=c;setBusy(true);setProgress(0);
  try{for(let i=0;i<pending.length;i++){
   if(c.signal.aborted)break;const row=pending[i];patch(row.id,{error:undefined});
   try{const result=await optimizeImage(row.source,c.signal);if(c.signal.aborted)break;for(const key of Object.keys(defaults) as (keyof ImageMetadata)[]){if(!result.metadata[key]&&defaults[key])result.metadata[key]=defaults[key]!;}const preview=URL.createObjectURL(result.file);urls.current.add(preview);patch(row.id,{result,preview});}
   catch(e){if(c.signal.aborted)break;patch(row.id,{error:e instanceof Error?e.message:t('Processing failed','Error de procesamiento')});}
   setProgress(Math.round((i+1)/pending.length*100));
  }}finally{if(controller.current===c){controller.current=null;setBusy(false);}}
 }
 function remove(row:Row){if(row.preview){URL.revokeObjectURL(row.preview);urls.current.delete(row.preview);}patch(row.id,{removed:true,result:undefined,preview:undefined});}
 function edit(row:Row,key:keyof ImageMetadata,value:string){if(row.result)patch(row.id,{result:{...row.result,metadata:{...row.result.metadata,[key]:value}}});}
 const visible=rows.filter(row=>!row.removed),ready=visible.length>0&&visible.every(row=>row.result);
 const labels:Record<keyof ImageMetadata,string>={headline:t('Headline / Library title','Titular / título de biblioteca'),caption:t('Caption','Descripción'),credit:t('Credit','Crédito'),copyrightHolder:t('Copyright holder','Titular de derechos'),photographer:t('Photographer','Fotógrafo'),sourceName:t('Agency / source','Agencia / fuente')};
 const mib=(n:number)=>(n/1048576).toFixed(2)+' MiB';
 return <section className="space-y-3 rounded-xl border border-border bg-white p-4">
  <div className="flex flex-wrap items-center justify-between gap-2"><div><h3 className="text-sm font-bold">{t('Optimize images before uploading','Optimizar imágenes antes de subir')}</h3><p className="text-xs text-muted-foreground">{t('Local processing only. Review attribution and confirm before adding to the upload queue.','Procesamiento local. Revise los créditos y confirme antes de añadir a la cola.')}</p></div>
  <button type="button" disabled={busy} onClick={onDiscard} className="text-xs font-semibold text-muted-foreground underline disabled:opacity-50">{t('Discard batch','Descartar lote')}</button></div>
  {busy&&<div className="flex items-center gap-2" role="status"><progress className="flex-1 accent-primary" value={progress} max={100}/><span className="text-xs">{progress}%</span><button type="button" onClick={()=>controller.current?.abort()} className="text-xs underline">{t('Cancel processing','Cancelar')}</button></div>}
  {visible.map(row=><article key={row.id} className="space-y-2 rounded-lg border border-border p-3">
   <div className="flex items-center justify-between gap-2"><span className="min-w-0 break-all text-xs font-semibold">{row.source.name}</span><button type="button" disabled={busy} onClick={()=>remove(row)} className="text-xs text-muted-foreground underline disabled:opacity-50">{t('Remove','Quitar')}</button></div>
   {row.error&&<p role="alert" className="text-xs text-breaking">{row.error}</p>}
   {row.result?<><div className="flex items-center gap-3">{row.preview&&<Image src={row.preview} unoptimized alt="" width={100} height={75} className="h-[75px] w-[100px] rounded object-contain"/>}<div className="text-xs text-muted-foreground">{mib(row.result.originalBytes)} → {mib(row.result.file.size)} · {row.result.width} × {row.result.height}<p>{Math.round((1-row.result.file.size/row.result.originalBytes)*100)}% {t('size reduction','reducción')}</p><p>{row.result.metadataStatus==='extracted'?t('Embedded metadata found','Metadatos encontrados'):row.result.metadataStatus==='missing'?t('No recognized metadata','Sin metadatos reconocidos'):t('Partial metadata coverage','Metadatos parciales')}</p></div></div>
   {row.result.warnings.map(w=><p key={w} className="text-xs text-amber-700">{w}</p>)}
   <div className="grid gap-2 sm:grid-cols-2">{(Object.keys(labels) as (keyof ImageMetadata)[]).map(k=><label key={k} className="text-xs font-medium">{labels[k]}<input disabled={busy} maxLength={k==='caption'?4000:500} className="mt-1 w-full rounded-md border border-border px-2 py-1.5 text-sm" value={row.result!.metadata[k]} onChange={e=>edit(row,k,e.target.value)}/></label>)}</div>
   </>:<p className="text-xs text-muted-foreground">{row.error?t('Retry or remove this file.','Reintente o quite el archivo.'):mib(row.source.size)}</p>}
  </article>)}
  <div className="flex flex-wrap gap-2">{!ready&&visible.length>0&&<button type="button" disabled={busy} onClick={process} className="rounded-lg bg-primary px-3 py-2 text-xs font-semibold text-white disabled:opacity-50">{t('Process / retry images','Procesar / reintentar imágenes')}</button>}
   <button type="button" disabled={busy||!ready} onClick={()=>onUploadReady(visible.flatMap(row=>row.result?[row.result]:[]))} className="rounded-lg bg-primary px-3 py-2 text-xs font-semibold text-white disabled:opacity-50">{t('Confirm metadata and add to queue','Confirmar metadatos y añadir a la cola')}</button></div>
  <p className="text-xs text-muted-foreground">{t('Attribution does not establish permission to publish. Confirm rights separately.','Los créditos no acreditan permiso de publicación. Confirme los derechos por separado.')}</p>
 </section>;
}
