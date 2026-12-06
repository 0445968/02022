'use client';
import {useState} from 'react';
import {useRouter} from 'next/navigation';
import Image from 'next/image';
import {parseQuickLinks,parseQuickLinkCommand,type QuickLink,type QuickLinks,type QuickLinkCommand} from '@/lib/permissions/quick-links';
export function QuickLinkEditor({initial,locale,compact=false,onSaved,previewSave}:{initial:QuickLinks;locale:'en'|'es';compact?:boolean;onSaved?:(value:QuickLinks)=>void;previewSave?:(command:QuickLinkCommand)=>Promise<QuickLinks>}){
 const router=useRouter(),t=(en:string,sp:string)=>locale==='es'?sp:en;
 const [data,setData]=useState(initial),[name,setName]=useState(''),[url,setUrl]=useState(''),[logo,setLogo]=useState<string|null>(null),[scope,setScope]=useState<'personal'|'shared'>('personal'),[editing,setEditing]=useState<QuickLink|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState(''),[blocked,setBlocked]=useState(false),[confirmDelete,setConfirmDelete]=useState<string|null>(null);
 // One stable creation identity per form attempt; server uniqueness and revisions
 // prevent duplicate records even if two submit events arrive before a render.
 const [createId,setCreateId]=useState<string|null>(null);
 function reset(){setEditing(null);setName('');setUrl('');setLogo(null);setScope('personal');setConfirmDelete(null);setCreateId(null);}
 async function save(action:'create'|'update'|'delete',row?:QuickLink){
  if(busy||blocked)return;
  const id=editing?.id??createId??crypto.randomUUID();
  if(action==='create'&&!createId)setCreateId(id);
  let command;try{command=parseQuickLinkCommand({action,...(row??{id,revision:editing?.revision??0,name,url,logo,scope})});}catch{setError(t('Enter a valid HTTPS link and name.','Ingrese un enlace HTTPS válido y un nombre.'));return;}
  setBusy(true);setError('');
  try{if(previewSave){const next=parseQuickLinks(await previewSave(command));setData(next);reset();onSaved?.(next);return;}const r=await fetch('/api/newsroom/quick-links',{method:'POST',cache:'no-store',headers:{'Content-Type':'application/json'},body:JSON.stringify(command)});if(!r.ok){setBlocked(r.status!==422);setError(r.status===422?t('Invalid link or limit reached.','Enlace inválido o límite alcanzado.'):t('Refresh before retrying.','Actualice antes de reintentar.'));return;}const next=parseQuickLinks(await r.json());setData(next);reset();router.refresh();onSaved?.(next);}catch{if(previewSave){setError(t('Unable to save bookmark. Check the browser storage and link limit.','No se pudo guardar el marcador. Revise el almacenamiento y el límite.'));}else{setBlocked(true);setError(t('Result uncertain. Refresh.','Resultado incierto. Actualice.'));}}finally{setBusy(false);}
 }
 async function file(f:File|undefined){if(!f)return;if(f.type!=='image/png'||f.size>16384){setError(t('Use a PNG logo up to 16 KiB.','Use un logotipo PNG de hasta 16 KiB.'));return;}const r=new FileReader();r.onload=()=>{if(typeof r.result==='string')setLogo(r.result);};r.onerror=()=>setError(t('Logo unavailable.','Logotipo no disponible.'));r.readAsDataURL(f);}
 return <div className="space-y-4"><form onSubmit={e=>{e.preventDefault();void save(editing?'update':'create');}} className={compact?"space-y-3":"space-y-3 rounded-xl border border-border bg-white p-4"}>
 <h2 className="font-semibold text-deep">{editing?t('Edit link','Editar enlace'):t('Add link','Añadir enlace')}</h2>
 <fieldset disabled={busy||blocked} className="grid gap-3 sm:grid-cols-2">
 <label className="text-sm">{t('Name','Nombre')}<input required maxLength={80} value={name} onChange={e=>setName(e.target.value)} className="mt-1 block w-full rounded-lg border border-border p-2"/></label>
 <label className="text-sm">{t('HTTPS address','Dirección HTTPS')}<input required type="url" maxLength={2048} value={url} onChange={e=>setUrl(e.target.value)} placeholder="https://" className="mt-1 block w-full rounded-lg border border-border p-2"/></label>
 <label className="text-sm">{t('Visibility','Visibilidad')}<select disabled={!!editing} value={scope} onChange={e=>setScope(e.target.value==='shared'?'shared':'personal')} className="mt-1 block w-full rounded-lg border border-border p-2"><option value="personal">{t('Only me','Solo yo')}</option>{data.canManageShared&&<option value="shared">{t('Everyone in newsroom','Toda la redacción')}</option>}</select></label>
 <label className="text-sm">{t('Logo (optional PNG, up to 16 KiB)','Logotipo (PNG opcional, hasta 16 KiB)')}<input type="file" accept="image/png" onChange={e=>void file(e.target.files?.[0])} className="mt-1 block w-full text-xs"/></label>
 {logo&&<div className="flex items-center gap-2"><Image src={logo} unoptimized alt="" width={32} height={32} className="rounded-lg object-contain"/><button type="button" onClick={()=>setLogo(null)} className="text-xs underline">{t('Remove logo','Quitar logotipo')}</button></div>}
 </fieldset>
 <button disabled={busy||blocked} type="submit" className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">{busy?t('Saving…','Guardando…'):t('Save link','Guardar enlace')}</button>{editing&&<button type="button" onClick={reset} className="ml-2 text-sm underline">{t('Cancel','Cancelar')}</button>}
 {error&&<p role="alert" className="text-sm text-breaking">{error}</p>}</form>
 {!compact&&(previewSave?(['personal'] as const):(['shared','personal'] as const)).map(s=><section key={s} className="rounded-xl border border-border bg-white p-4"><h2 className="mb-2 font-semibold text-deep">{s==='shared'?t('Shared links','Enlaces compartidos'):t('My links','Mis enlaces')}</h2>{!data.items.some(i=>i.scope===s)&&<p className="text-sm text-muted-foreground">{t('No links yet.','Aún no hay enlaces.')}</p>}
 <ul className="divide-y divide-border">{data.items.filter(i=>i.scope===s).map(i=><li key={i.id} className="flex flex-wrap items-center gap-2 py-2">{i.logo?<Image src={i.logo} unoptimized alt="" width={28} height={28} className="rounded object-contain"/>:<span className="rounded bg-surface-muted p-2 text-xs">{i.name.slice(0,1)}</span>}<a href={i.url} target="_blank" rel="noopener noreferrer" className="min-w-0 flex-1 truncate text-sm font-medium text-primary">{i.name}</a>{(s==='personal'||data.canManageShared)&&<><button type="button" disabled={busy||blocked} onClick={()=>{setEditing(i);setName(i.name);setUrl(i.url);setLogo(i.logo);setScope(i.scope);setConfirmDelete(null);}} className="text-xs underline">{t('Edit','Editar')}</button><button type="button" disabled={busy||blocked} onClick={()=>setConfirmDelete(i.id)} className="text-xs text-breaking">{t('Delete','Eliminar')}</button>{confirmDelete===i.id&&<><button type="button" disabled={busy||blocked} onClick={()=>void save('delete',i)} className="text-xs font-semibold text-breaking">{t('Confirm delete','Confirmar eliminación')}</button><button type="button" onClick={()=>setConfirmDelete(null)} className="text-xs underline">{t('Cancel','Cancelar')}</button></>}</>}</li>)}</ul></section>)}
 </div>;
}
