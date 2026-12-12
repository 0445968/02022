'use client';

import { LanguageTranslator } from '@/components/icons/public-header-icons';
import {useEffect,useId,useRef,useState} from 'react';
import type {Locale} from '@/types';
import {localizedPath,stripLocale} from '@/lib/i18n/config';

interface LanguageSwitcherProps {locale:Locale;label:string;onOpen?:()=>void;}
export function LanguageSwitcher({locale,label,onOpen}:LanguageSwitcherProps){
 const [open,setOpen]=useState(false);
 const root=useRef<HTMLDivElement>(null),trigger=useRef<HTMLButtonElement>(null);
 const id=useId();
 useEffect(()=>{
  if(!open)return;
  const outside=(event:PointerEvent)=>{if(!root.current?.contains(event.target as Node))setOpen(false);};
  document.addEventListener('pointerdown',outside);
  return()=>document.removeEventListener('pointerdown',outside);
 },[open]);
 function switchLocale(target:Locale){
  setOpen(false);
  if(target===locale){trigger.current?.focus();return;}
  const current=new URL(window.location.href);
  window.location.assign(localizedPath(target,stripLocale(current.pathname))+current.search+current.hash);
 }
 return <div ref={root} className="relative shrink-0" onBlur={event=>{if(!event.currentTarget.contains(event.relatedTarget as Node|null))setOpen(false);}} onKeyDown={event=>{if(event.key==='Escape'&&open){event.preventDefault();setOpen(false);trigger.current?.focus();}}}>
   <button ref={trigger} type="button" onClick={()=>{if(!open)onOpen?.();setOpen(!open);}} aria-expanded={open} aria-controls={id} aria-label={label} title={label} className="inline-flex h-9 w-8 items-center justify-center rounded-full bg-transparent text-foreground hover:bg-surface-muted hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
     <LanguageTranslator className="h-5 w-5" aria-hidden/>
   </button>
   <div id={id} hidden={!open} className="absolute right-0 top-full z-50 mt-1 w-36 rounded-lg border border-border/70 bg-white p-1 shadow-sm">
     {([{value:'en',name:'English'},{value:'es',name:'Español'}] as const).map(option=><button key={option.value} type="button" aria-pressed={locale===option.value} onClick={()=>switchLocale(option.value)} className={'flex w-full items-center justify-between rounded-md px-3 py-2 text-left text-sm text-foreground hover:bg-surface-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring '+(locale===option.value?'font-semibold':'')}>{option.name}{locale===option.value&&<span aria-hidden>✓</span>}</button>)}
   </div>
 </div>;
}
