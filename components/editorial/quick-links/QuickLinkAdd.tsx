'use client';
import {useRef,useState} from 'react';
import Link from 'next/link';
import {Plus,X} from 'lucide-react';
import {QuickLinkEditor} from './QuickLinkEditor';
import type {QuickLinks} from '@/lib/permissions/quick-links';
export function QuickLinkAdd({initial,locale,onSaved}:{initial:QuickLinks;locale:'en'|'es';onSaved:(data:QuickLinks)=>void}){
 const es=locale==='es',ref=useRef<HTMLDialogElement>(null),trigger=useRef<HTMLButtonElement>(null),[open,setOpen]=useState(false);
 function show(){setOpen(true);ref.current?.showModal();}
 function close(){ref.current?.close();}
 return <><button ref={trigger} type="button" onClick={show} title={es?'Añadir acceso':'Add quick link'} aria-label={es?'Añadir acceso':'Add quick link'} className={'flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-border bg-white text-primary transition-opacity focus-visible:opacity-100 focus-visible:ring-2 focus-visible:ring-ring '+(initial.items.length?'[@media(hover:hover)]:opacity-0 group-hover/links:opacity-100 group-focus-within/links:opacity-100':'opacity-100')}><Plus size={16}/></button>
 <dialog ref={ref} onClose={()=>{setOpen(false);trigger.current?.focus();}} aria-labelledby="quick-link-dialog-title" className="fixed inset-0 m-auto max-h-[85dvh] w-[min(28rem,calc(100%-2rem))] overflow-auto rounded-2xl border border-border bg-white p-4 shadow-xl backdrop:bg-black/30">
 <div className="mb-3 flex items-center justify-between gap-2"><h2 id="quick-link-dialog-title" className="text-base font-semibold text-deep">{es?'Accesos rápidos':'Quick links'}</h2><button type="button" onClick={close} aria-label={es?'Cerrar':'Close'} className="rounded-lg p-2 hover:bg-surface-muted"><X size={18}/></button></div>
 {open&&<QuickLinkEditor initial={initial} locale={locale} compact onSaved={data=>{onSaved(data);close();}}/>}
 <Link onClick={close} href="/newsroom/settings/quick-links" className="mt-3 inline-block text-xs text-primary underline">{es?'Administrar todos los accesos':'Manage all quick links'}</Link>
 </dialog></>;
}
