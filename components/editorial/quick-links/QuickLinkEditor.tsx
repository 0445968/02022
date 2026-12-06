'use client';
import {useRef,useState} from 'react';
import {useRouter} from 'next/navigation';
import Image from 'next/image';
import {parseQuickLinks,parseQuickLinkCommand,moveQuickLink,safeQuickLogo,QUICK_LOGO_INPUT_LIMIT,QUICK_LOGO_EDGE_LIMIT,QUICK_LOGO_OUTPUT_EDGE,type QuickLink,type QuickLinks,type QuickLinkMutation} from '@/lib/permissions/quick-links';
export function QuickLinkEditor({initial,locale,compact=false,onSaved,previewSave}:{initial:QuickLinks;locale:'en'|'es';compact?:boolean;onSaved?:(value:QuickLinks)=>void;previewSave?:(command:QuickLinkMutation)=>Promise<QuickLinks>}){
 const router=useRouter(),t=(en:string,sp:string)=>locale==='es'?sp:en;
 const [data,setData]=useState(initial),[name,setName]=useState(''),[url,setUrl]=useState(''),[logo,setLogo]=useState<string|null>(null),[scope,setScope]=useState<'personal'|'shared'>('personal'),[editing,setEditing]=useState<QuickLink|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState(''),[blocked,setBlocked]=useState(false),[confirmDelete,setConfirmDelete]=useState<string|null>(null),[dragged,setDragged]=useState<string|null>(null),[over,setOver]=useState<string|null>(null),[notice,setNotice]=useState('');
 const lock=useRef(false);
 const [createId,setCreateId]=useState<string|null>(null);
 function reset(){setEditing(null);setName('');setUrl('');setLogo(null);setScope('personal');setConfirmDelete(null);setCreateId(null);}
 async function persist(command:QuickLinkMutation){
  if(lock.current||blocked)return;lock.current=true;setBusy(true);setError('');setNotice('');
  try{
   let next:QuickLinks;
   if(previewSave){next=parseQuickLinks(await previewSave(command));}
   else {const r=await fetch('/api/newsroom/quick-links',{method:'POST',cache:'no-store',headers:{'Content-Type':'application/json'},body:JSON.stringify(command)});if(!r.ok){setBlocked(r.status!==422);setError(r.status===422?t('Invalid link or limit reached.','Enlace inválido o límite alcanzado.'):t('Refresh before retrying.','Actualice antes de reintentar.'));return;}next=parseQuickLinks(await r.json());}
   setData(next);reset();onSaved?.(next);if(command.action==='reorder')setNotice(t('Bookmark order saved.','Orden de marcadores guardado.'));if(!previewSave)router.refresh();
  }catch{if(previewSave){setError(t('Unable to save bookmark. Check browser storage and refresh if needed.','No se pudo guardar el marcador. Revise el almacenamiento y actualice si es necesario.'));}else{setBlocked(true);setError(t('Result uncertain. Refresh.','Resultado incierto. Actualice.'));}}finally{lock.current=false;setBusy(false);}
 }
 async function save(action:'create'|'update'|'delete',row?:QuickLink){
  if(lock.current||blocked)return;
  const id=editing?.id??createId??crypto.randomUUID();if(action==='create'&&!createId)setCreateId(id);
  let command;try{command=parseQuickLinkCommand({action,...(row??{id,revision:editing?.revision??0,name,url,logo,scope})});}catch{setError(t('Enter a valid HTTPS link and name.','Ingrese un enlace HTTPS válido y un nombre.'));return;}
  await persist(command);
 }
 async function file(f:File|undefined){
  if(!f||lock.current||blocked)return;lock.current=true;setBusy(true);setError('');
  try{
   if(f.type!=='image/png'||f.size>QUICK_LOGO_INPUT_LIMIT)throw Error();
   const header=new Uint8Array(await f.slice(0,24).arrayBuffer());if(header.length!==24||[137,80,78,71,13,10,26,10].some((v,i)=>header[i]!==v))throw Error();
   const view=new DataView(header.buffer),w=view.getUint32(16),h=view.getUint32(20);if(!w||!h||w>QUICK_LOGO_EDGE_LIMIT||h>QUICK_LOGO_EDGE_LIMIT)throw Error();
   const bitmap=await createImageBitmap(f);
   try{const canvas=document.createElement('canvas');canvas.width=canvas.height=QUICK_LOGO_OUTPUT_EDGE;const ctx=canvas.getContext('2d');if(!ctx)throw Error();const side=Math.min(bitmap.width,bitmap.height);ctx.drawImage(bitmap,(bitmap.width-side)/2,(bitmap.height-side)/2,side,side,0,0,canvas.width,canvas.height);const value=canvas.toDataURL('image/png');if(!safeQuickLogo(value))throw Error();setLogo(value);}finally{bitmap.close();}
  }catch{setError(t('Use a valid PNG up to 5 MiB and 4096 px.','Use un PNG válido de hasta 5 MiB y 4096 px.'));}finally{lock.current=false;setBusy(false);}
 }
 function endDrag(){setDragged(null);setOver(null);}
 function handleDrop(event:React.DragEvent<HTMLLIElement>){event.preventDefault();const from=event.dataTransfer.getData('text/plain'),to=event.currentTarget.dataset.quickLinkRow;endDrag();if(!from||!to||dragged!==from)return;const target=data.items.find(item=>item.id===to),source=data.items.find(item=>item.id===from);if(!target||!source||target.scope!==source.scope||(target.scope==='shared'&&!data.canManageShared)||busy)return;reorder(from,to);}
 function deleteFromButton(event:React.MouseEvent<HTMLButtonElement>){const id=event.currentTarget.dataset.deleteId;const item=data.items.find(row=>row.id===id);if(item&&confirmDelete===id&&(item.scope==='personal'||data.canManageShared))void save('delete',item);}
 function moveByArrow(event:React.MouseEvent<HTMLButtonElement>){const from=event.currentTarget.dataset.from,to=event.currentTarget.dataset.to;if(from&&to)reorder(from,to);}
 function reorder(from:string,to:string){if(lock.current||blocked||editing)return;const command=moveQuickLink(data,from,to);if(command)void persist(command);}
 return <div className="space-y-4"><form onSubmit={e=>{e.preventDefault();void save(editing?'update':'create');}} className={compact?"space-y-3":"space-y-3 rounded-xl border border-border bg-white p-4"}>
 <h2 className="font-semibold text-deep">{editing?t('Edit link','Editar enlace'):t('Add link','Añadir enlace')}</h2>
 <fieldset disabled={busy||blocked} className="grid gap-3 sm:grid-cols-2">
 <label className="text-sm">{t('Name','Nombre')}<input required maxLength={80} value={name} onChange={e=>setName(e.target.value)} className="mt-1 block w-full rounded-lg border border-border p-2"/></label>
 <label className="text-sm">{t('HTTPS address','Dirección HTTPS')}<input required type="url" maxLength={2048} value={url} onChange={e=>setUrl(e.target.value)} placeholder="https://" className="mt-1 block w-full rounded-lg border border-border p-2"/></label>
 <label className="text-sm">{t('Visibility','Visibilidad')}<select disabled={!!editing} value={scope} onChange={e=>setScope(e.target.value==='shared'?'shared':'personal')} className="mt-1 block w-full rounded-lg border border-border p-2"><option value="personal">{t('Only me','Solo yo')}</option>{data.canManageShared&&<option value="shared">{t('Everyone in newsroom','Toda la redacción')}</option>}</select></label>
 <label className="text-sm">{t('Logo (optional PNG, up to 5 MiB)','Logotipo (PNG opcional, hasta 5 MiB)')}<input type="file" accept="image/png" onChange={e=>{const f=e.target.files?.[0];e.target.value='';void file(f);}} className="mt-1 block w-full text-xs"/></label>
 {logo&&<div className="flex items-center gap-2"><Image src={logo} unoptimized alt="" width={44} height={44} className="h-11 w-11 rounded-[4px] object-cover"/><button type="button" onClick={()=>setLogo(null)} className="text-xs underline">{t('Remove logo','Quitar logotipo')}</button></div>}
 </fieldset>
 <button disabled={busy||blocked} type="submit" className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">{busy?t('Saving…','Guardando…'):t('Save link','Guardar enlace')}</button>{editing&&<button type="button" disabled={busy} onClick={reset} className="ml-2 text-sm underline">{t('Cancel','Cancelar')}</button>}
 {error&&<p role="alert" className="text-sm text-breaking">{error}</p>}</form>
 {notice&&<p role="status" className="text-sm text-muted-foreground">{notice}</p>}
 {!compact&&(previewSave?(['personal'] as const):(['shared','personal'] as const)).map(s=>{const rows=data.items.filter(i=>i.scope===s),allowed=s==='personal'||data.canManageShared,sortable=allowed&&!busy&&!blocked&&!editing;return <section key={s} className="rounded-xl border border-border bg-white p-4"><h2 className="mb-2 font-semibold text-deep">{s==='shared'?t('Shared links','Enlaces compartidos'):t('My links','Mis enlaces')}</h2>{!rows.length&&<p className="text-sm text-muted-foreground">{t('No links yet.','Aún no hay enlaces.')}</p>}{allowed&&rows.length>1&&<p className="mb-2 text-xs text-muted-foreground">{t('Drag a handle to reorder, or use the arrows. Order saves automatically.','Arrastre para ordenar o use las flechas. El orden se guarda automáticamente.')}</p>}
 <ul className="divide-y divide-border">{rows.map((i,index)=><li key={i.id} data-quick-link-row={i.id} onDragOver={e=>{if(sortable&&dragged&&rows.some(r=>r.id===dragged)&&dragged!==i.id){e.preventDefault();e.dataTransfer.dropEffect='move';setOver(i.id);}}} onDrop={handleDrop} className={'flex flex-wrap items-center gap-2 py-2 '+(over===i.id?'bg-surface-muted ring-1 ring-primary ': '')+(dragged===i.id?'opacity-50':'')}>
 {allowed&&rows.length>1&&<span draggable={sortable} onDragStart={e=>{if(!sortable){e.preventDefault();return;}setDragged(i.id);e.dataTransfer.effectAllowed='move';e.dataTransfer.setData('text/plain',i.id);}} onDragEnd={endDrag} title={t('Drag to reorder','Arrastrar para ordenar')} aria-hidden="true" className={'select-none text-xl text-muted-foreground '+(sortable?'cursor-grab active:cursor-grabbing':'opacity-40')}>⠿</span>}
 {i.logo?<Image src={i.logo} unoptimized alt="" width={40} height={40} draggable={false} className="h-10 w-10 shrink-0 rounded-[4px] object-cover"/>:<span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[4px] bg-surface-muted text-xs">{i.name.slice(0,1)}</span>}<a href={i.url} target="_blank" rel="noopener noreferrer" draggable={false} className="min-w-0 flex-1 truncate text-sm font-medium text-primary">{i.name}</a>
 {allowed&&<>{rows.length>1&&<span className="flex gap-1"><button type="button" aria-label={t('Move up: ','Subir: ')+i.name} disabled={!sortable||index===0} data-from={i.id} data-to={rows[index-1]?.id} onClick={moveByArrow} className="px-1 text-sm disabled:opacity-30">↑</button><button type="button" aria-label={t('Move down: ','Bajar: ')+i.name} disabled={!sortable||index===rows.length-1} data-from={i.id} data-to={rows[index+1]?.id} onClick={moveByArrow} className="px-1 text-sm disabled:opacity-30">↓</button></span>}<button type="button" disabled={busy||blocked} onClick={()=>{setEditing(i);setName(i.name);setUrl(i.url);setLogo(i.logo);setScope(i.scope);setConfirmDelete(null);}} className="text-xs underline">{t('Edit','Editar')}</button><button type="button" disabled={busy||blocked} onClick={()=>setConfirmDelete(i.id)} className="text-xs text-breaking">{t('Delete','Eliminar')}</button>{confirmDelete===i.id&&<><button type="button" disabled={busy||blocked} data-delete-id={i.id} onClick={deleteFromButton} className="text-xs font-semibold text-breaking">{t('Confirm delete','Confirmar eliminación')}</button><button type="button" onClick={()=>setConfirmDelete(null)} className="text-xs underline">{t('Cancel','Cancelar')}</button></>}</>}</li>)}</ul></section>;})}
 </div>;
}
