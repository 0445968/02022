'use client';
import {BRAND_NAME,BRAND_LOGO,BRAND_LOGO_WIDTH,BRAND_LOGO_HEIGHT} from '@/lib/brand';
import Image from 'next/image';
import Link from 'next/link';
import {useRouter} from 'next/navigation';
import {useState,useRef,useEffect} from 'react';
import {ExternalLink,Search,Bell} from 'lucide-react';
import {newsroomNavigation} from '@/components/editorial/newsroom-sidebar';
import type {Dictionary} from '@/lib/i18n/dictionaries';
import type {Locale} from '@/types';
import type {WorkspaceNavKey} from '@/lib/permissions/workspace-policy';
export function NewsroomTopBar({dict,locale,scopedNav,showTeamNav=false}:{dict:Dictionary;locale:Locale;scopedNav?:WorkspaceNavKey[];showTeamNav?:boolean}){
 const es=locale==='es',siteHref='/'+locale,router=useRouter(),[query,setQuery]=useState(''),[open,setOpen]=useState(false),wrap=useRef<HTMLDivElement>(null),field=useRef<HTMLInputElement>(null);
 const items=newsroomNavigation(dict,locale,scopedNav,showTeamNav);
 const term=query.trim().toLocaleLowerCase(locale),matches=term?items.filter(i=>i.label.toLocaleLowerCase(locale).includes(term)).slice(0,6):items.slice(0,5);
 const canSearchStories=items.some(i=>i.key==='stories'),inbox=items.some(i=>i.key==='reviewInbox');
 useEffect(()=>{if(!open)return;function outside(e:PointerEvent){if(!wrap.current?.contains(e.target as Node))setOpen(false);}document.addEventListener('pointerdown',outside);return()=>document.removeEventListener('pointerdown',outside);},[open]);
 function go(href:string){setOpen(false);setQuery('');router.push(href);}
 return <header className="relative z-20 flex h-14 shrink-0 items-center justify-between gap-2 border-b border-border bg-white px-2 sm:px-4">
  <div className="flex min-w-0 shrink-0 items-center gap-3"><Link href={siteHref} aria-label={BRAND_NAME} className="inline-flex items-center focus-visible:ring-2 focus-visible:ring-ring"><Image src={BRAND_LOGO} unoptimized alt={BRAND_NAME} width={BRAND_LOGO_WIDTH} height={BRAND_LOGO_HEIGHT} priority className="h-auto max-h-6 w-auto max-w-[100px] object-contain sm:max-w-full"/></Link><span className="hidden border-l border-border pl-3 text-xs font-semibold uppercase tracking-wide text-muted-foreground lg:inline">{dict.newsroom.title}</span></div>
  <div ref={wrap} className="relative min-w-0 max-w-xl flex-1" onKeyDown={e=>{if(e.key==='Escape'){setOpen(false);field.current?.focus();}}}>
   <form onSubmit={e=>{e.preventDefault();if(canSearchStories&&query.trim())go('/newsroom/stories?search='+encodeURIComponent(query.trim()));else if(matches[0])go(matches[0].href);}} className="relative"><Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" aria-hidden/><input ref={field} type="search" value={query} maxLength={160} onFocus={()=>setOpen(true)} onChange={e=>{setQuery(e.target.value);setOpen(true);}} aria-label={es?'Buscar en redacción':'Search newsroom'} placeholder={es?'Buscar en redacción':'Search newsroom'} className="h-9 w-full rounded-xl border border-border bg-surface-muted/50 pl-9 pr-2 text-xs focus-visible:ring-2 focus-visible:ring-ring sm:text-sm"/></form>
   {open&&<div className="absolute left-0 right-0 top-full z-50 mt-1 min-w-[11rem] rounded-xl border border-border bg-white p-2 shadow-lg"><p className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">{es?'Ir a una página':'Go to a page'}</p>{matches.map(i=><button key={i.key} type="button" onClick={()=>go(i.href)} className="block w-full rounded-lg px-2 py-2 text-left text-sm hover:bg-surface-muted focus-visible:ring-2 focus-visible:ring-ring">{i.label}</button>)}{canSearchStories&&term&&<button type="button" onClick={()=>go('/newsroom/stories?search='+encodeURIComponent(query.trim()))} className="block w-full rounded-lg border-t border-border px-2 py-2 text-left text-sm font-semibold text-primary hover:bg-surface-muted">{es?'Buscar artículos':'Search stories'}: “{query.trim()}”</button>}{!matches.length&&(!canSearchStories||!term)&&<p className="px-2 py-1 text-xs text-muted-foreground">{es?'Sin páginas coincidentes':'No matching pages'}</p>}</div>}
  </div>
  <div className="flex shrink-0 items-center gap-1 sm:gap-2">{inbox&&<Link href="/newsroom/reviews" title={es?'Bandeja editorial':'Editorial inbox'} aria-label={es?'Bandeja editorial':'Editorial inbox'} className="rounded-xl p-2 text-muted-foreground hover:bg-surface-muted hover:text-primary focus-visible:ring-2 focus-visible:ring-ring"><Bell size={19}/></Link>}<Link href={siteHref} aria-label={dict.newsroom.backToSite} title={dict.newsroom.backToSite} className="inline-flex items-center gap-1.5 rounded-xl p-2 text-xs font-medium text-muted-foreground hover:bg-surface-muted hover:text-primary focus-visible:ring-2 focus-visible:ring-ring"><span className="hidden sm:inline">{dict.newsroom.backToSite}</span><ExternalLink size={16}/></Link></div>
 </header>;
}
