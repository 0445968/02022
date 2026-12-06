'use client';
import {useRef,useState} from 'react';
import Link from 'next/link';
import {Plus,X,Bookmark} from '@/components/icons/solar-icons';
import {QuickLinkEditor} from './QuickLinkEditor';
import type {QuickLinks,QuickLinkCommand} from '@/lib/permissions/quick-links';
export function QuickLinkAdd({initial,locale,onSaved,previewSave}:{initial:QuickLinks;locale:'en'|'es';onSaved:(data:QuickLinks)=>void;previewSave?:(command:QuickLinkCommand)=>Promise<QuickLinks>}){
 const es=locale==='es',ref=useRef<HTMLDialogElement>(null),trigger=useRef<HTMLButtonElement>(null),[open,setOpen]=useState(false);
 function show(){setOpen(true);ref.current?.showModal();}
 function close(){ref.current?.close();}
 return <><button ref={trigger} type="button" onClick={show} title={es?'Administrar marcadores':'Manage bookmarks'} aria-label={es?'Administrar marcadores':'Manage bookmarks'} data-rail-bookmark-add className="relative flex h-8 w-8 shrink-0 items-center justify-center rounded-[4px] text-muted-foreground hover:bg-white hover:text-deep focus-visible:ring-2 focus-visible:ring-ring"><Bookmark size={18}/><Plus size={10} className="absolute bottom-0.5 right-0.5 rounded bg-white"/></button>
 <dialog ref={ref} onClose={()=>{setOpen(false);trigger.current?.focus();}} aria-labelledby="quick-link-dialog-title" className="fixed inset-0 m-auto max-h-[85dvh] w-[min(28rem,calc(100%-2rem))] overflow-auto rounded-2xl border border-border bg-white p-4 shadow-xl backdrop:bg-black/30">
 <div className="mb-3 flex items-center justify-between gap-2"><h2 id="quick-link-dialog-title" className="text-base font-semibold text-deep">{es?'Marcadores':'Bookmarks'}</h2><button type="button" onClick={close} aria-label={es?'Cerrar':'Close'} className="rounded-lg p-2 hover:bg-surface-muted"><X size={18}/></button></div>
 {previewSave&&<p className="mb-3 text-xs text-muted-foreground">{es?'Los marcadores de esta vista previa se guardan solo en este navegador.':'Preview bookmarks are saved only in this browser.'}</p>}
 {open&&<QuickLinkEditor initial={initial} locale={locale} compact={!previewSave} previewSave={previewSave} onSaved={data=>{onSaved(data);if(!previewSave)close();}}/>}
 {!previewSave&&<Link onClick={close} href="/newsroom/settings/quick-links" className="mt-3 inline-block text-xs text-primary underline">{es?'Administrar todos los accesos':'Manage all quick links'}</Link>}
 </dialog></>;
}
