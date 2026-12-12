'use client';
import {DEFAULT_READER_AVATAR} from '@/lib/public-reader-avatar';
import {isReaderAvatarPreset,readerAvatarPresetPath} from '@/lib/permissions/reader-avatar-presets';
import {ReaderAvatarPicker} from './ReaderAvatarPicker';
import {ReaderAvatarUpload} from './ReaderAvatarUpload';
import {useState,useRef,useSyncExternalStore} from 'react';
import {useRouter} from 'next/navigation';
import Link from 'next/link';
import type {AvatarChoice,ReaderAccount,ReaderLocale} from '@/lib/permissions/reader-account-contract';
import {parseReaderAccount} from '@/lib/permissions/reader-account-contract';
// Server-rendered controls stay disabled until React can own their values.
const subscribeHydration=()=>()=>{};
const clientHydrated=()=>true;
const serverHydrated=()=>false;
export function ReaderProfileForm({initial,avatarV2=false,customAvatar=false,fallbackAvatar=null}:{initial:ReaderAccount;avatarV2?:boolean;customAvatar?:boolean;fallbackAvatar?:string|null}){
 const router=useRouter(),lock=useRef(false);
 const hydrated=useSyncExternalStore(subscribeHydration,clientHydrated,serverHydrated);
 const [state,setState]=useState(initial),[name,setName]=useState(initial.displayName),[locale,setLocale]=useState<ReaderLocale>(initial.locale),[avatar,setAvatar]=useState<AvatarChoice>('keep'),[busy,setBusy]=useState(false),[error,setError]=useState(false),[saved,setSaved]=useState(false),[uncertain,setUncertain]=useState(false);
 const formDisabled=!hydrated||busy||uncertain;
 const dirty=name!==state.displayName||locale!==state.locale||avatar!=='keep';
 const es=state.locale==='es',preview=avatar==='keep'?(state.image??fallbackAvatar):avatar==='initials'?fallbackAvatar:isReaderAvatarPreset(avatar)?readerAvatarPresetPath(avatar):'/avatars/reader-'+avatar+'.svg';
 async function save(e:React.FormEvent){e.preventDefault();if(!hydrated||lock.current||uncertain)return;lock.current=true;setBusy(true);setError(false);setSaved(false);try{
  const response=await fetch('/api/account/profile',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'profile',displayName:name,locale,avatar,expectedUpdatedAt:state.updatedAt})});
  if(!response.ok)throw Error();const next=parseReaderAccount(await response.json());setState(next);setName(next.displayName);setLocale(next.locale);setAvatar('keep');setSaved(true);router.refresh();
 }catch{setError(true);setUncertain(true);}finally{lock.current=false;setBusy(false);}}
 return <form onSubmit={save} aria-busy={!hydrated||busy} className="min-w-0 space-y-4 rounded-xl border border-border bg-white p-4 sm:p-5">
  <p className="text-sm text-muted-foreground">{es?'Tu foto de lector también se usa en tu firma editorial vinculada. Si no eliges una, se muestra la foto pública del autor o el avatar predeterminado. Los permisos y nombres no cambian.':'Your reader picture is also used on your linked author byline. Without a selection, your existing public author photo or the default avatar is used. Names and permissions are unchanged.'}</p>
  <label className="block space-y-1 text-sm font-semibold">{es?'Nombre visible':'Display name'}<input className="block w-full rounded-md border border-border p-2 font-normal" value={name} onChange={e=>setName(e.target.value)} required maxLength={80} disabled={!hydrated||busy||uncertain}/></label>
  <label className="block space-y-1 text-sm font-semibold">{es?'Idioma de la cuenta':'Account language'}<select aria-label={es?'Idioma de la cuenta':'Account language'} className="block w-full rounded-md border border-border p-2 font-normal" value={locale} onChange={e=>setLocale(e.target.value as ReaderLocale)} disabled={!hydrated||busy||uncertain}><option value="en">English</option><option value="es">Español</option></select></label>
  <div className="space-y-2"><p className="text-sm font-semibold">{es?'Avatar':'Avatar'}</p><div className="flex flex-wrap items-center gap-4"><span className="flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-full bg-deep text-lg font-bold text-white"><img src={preview||DEFAULT_READER_AVATAR} alt="" className="h-full w-full object-cover"/></span>{avatarV2?<ReaderAvatarPicker value={avatar} onChange={setAvatar} locale={state.locale} allowKeep disabled={formDisabled}/>:<select aria-label={es?'Elegir avatar':'Choose avatar'} className="min-w-0 max-w-full rounded-md border border-border p-2 text-sm" value={avatar} onChange={e=>setAvatar(e.target.value as AvatarChoice)} disabled={!hydrated||busy||uncertain}><option value="keep">{es?'Conservar actual':'Keep current'}</option><option value="initials">{es?'Avatar predeterminado':'Default avatar'}</option><option value="ocean">{es?'Océano':'Ocean'}</option><option value="sun">{es?'Sol':'Sun'}</option><option value="island">{es?'Isla':'Island'}</option></select>}</div></div>
  {fallbackAvatar&&<p className="text-xs text-muted-foreground">{es?'El avatar predeterminado usa tu foto editorial vinculada.':'Default avatar uses your linked author photo.'}</p>}
  {customAvatar&&<ReaderAvatarUpload key={state.updatedAt} locale={state.locale} disabled={formDisabled}/>}
  <div className="text-sm"><p className="font-semibold">{es?'Correo de acceso':'Sign-in email'}</p><p className="break-all">{state.email}</p><Link href="/account/security" className="text-primary underline">{es?'Administrar seguridad':'Manage security'}</Link></div>
  {error&&<p role="alert" className="text-sm text-breaking">{es?'No se pudo confirmar el guardado. Recargue antes de reintentar.':'Save could not be confirmed. Reload before retrying.'}</p>}
  {dirty&&<p role="status" className="text-xs text-amber-700">{es?'Cambios sin guardar':'Unsaved changes'}</p>}
  {saved&&!dirty&&<p role="status" className="text-sm text-live">{es?'Perfil guardado.':'Profile saved.'}</p>}
  <div className="flex flex-wrap gap-2"><button type="submit" disabled={!hydrated||busy||uncertain||!name.trim()} className="rounded-md bg-primary px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">{busy?(es?'Guardando…':'Saving…'):(es?'Guardar perfil':'Save profile')}</button>{dirty&&<button type="button" disabled={formDisabled} onClick={()=>{setName(state.displayName);setLocale(state.locale);setAvatar('keep');setSaved(false);}} className="rounded-md border border-border px-4 py-2 text-sm font-semibold disabled:opacity-50">{es?'Descartar cambios':'Discard changes'}</button>}</div>
 </form>;
}
