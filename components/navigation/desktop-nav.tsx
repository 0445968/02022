'use client';

import {useEffect,useRef} from 'react';
import {usePathname} from 'next/navigation';
import Link from 'next/link';
import {ChevronDown} from '@/components/icons/solar-icons';
import {localizedPath} from '@/lib/i18n/config';
import {getPrimaryNav,type NavItem} from '@/lib/navigation/nav-config';
import type {Dictionary} from '@/lib/i18n/dictionaries';
import type {Locale} from '@/types';

interface DesktopNavProps {
  dict:Dictionary;
  locale:Locale;
  inline?:boolean;
  moreOpen:boolean;
  onToggleMore:()=>void;
  onCloseMore:()=>void;
}

const PRIMARY_KEYS=['latest','news','sanAndres','oldProvidence','politics','sports','colombia','world','opinion','caribbean'];
const SECTION_KEYS=['latest','news','politics','opinion','business','sports','environment','health','culture','education','community','religion','entertainment'];
const LOCAL_KEYS=['sanAndres','oldProvidence','saintCatalina','raizal','colombia','caribbean','world'];
const MEDIA_KEYS=['watch','listen','music','vault'];
const FEATURE_KEYS=['travel','tourism','wellness','events'];

export function DesktopNav({dict,locale,inline=false,moreOpen,onToggleMore,onCloseMore}:DesktopNavProps){
 const pathname=usePathname();
 const trigger=useRef<HTMLButtonElement>(null);
 const all=getPrimaryNav(dict,locale);
 const items=(keys:string[])=>keys.map(key=>all.find(item=>item.key===key)).filter((item):item is NavItem=>!!item);
 const groups=[
  {label:locale==='es'?'Secciones':'Sections',items:items(SECTION_KEYS),large:true},
  {label:locale==='es'?'Regiones':'Regions',items:items(LOCAL_KEYS),large:false},
  {label:locale==='es'?'Multimedia':'Media',items:items(MEDIA_KEYS),large:false},
  {label:locale==='es'?'Destacados':'Featured',items:items(FEATURE_KEYS),large:false},
 ];
 useEffect(()=>{
  if(!moreOpen)return;
  const close=(event:KeyboardEvent)=>{if(event.key==='Escape'){event.preventDefault();onCloseMore();trigger.current?.focus({preventScroll:true});}};
  window.addEventListener('keydown',close);
  return()=>window.removeEventListener('keydown',close);
 },[moreOpen,onCloseMore]);
 const home={key:'home',label:locale==='es'?'Inicio':'Home',href:localizedPath(locale,'/')};
 return <nav aria-label={locale==='es'?'Navegación principal':'Primary'} className={'hidden lg:block '+(inline?'':'border-b border-border bg-white')}>
  <div className="container-wide flex flex-wrap items-center justify-center gap-1.5 py-2 xl:gap-2">
   {[home,...items(PRIMARY_KEYS)].map(item=><Link key={item.key} href={item.href} onClick={onCloseMore} aria-current={pathname===item.href?'page':undefined} className={'inline-flex min-h-8 shrink-0 items-center whitespace-nowrap rounded-full px-3 py-1 text-[13px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring '+(pathname===item.href?'bg-deep text-white':'bg-surface-muted text-foreground hover:bg-primary/10 hover:text-primary')}>{item.label}</Link>)}
   <button ref={trigger} type="button" aria-expanded={moreOpen} aria-controls={moreOpen?'public-more-panel':undefined} onClick={onToggleMore} className={'inline-flex min-h-8 shrink-0 items-center gap-1 rounded-full px-3 py-1 text-[13px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring '+(moreOpen?'bg-deep text-white':'bg-surface-muted text-foreground hover:bg-primary/10 hover:text-primary')}>
    {dict.nav.more}<ChevronDown className={'h-3.5 w-3.5 transition-transform '+(moreOpen?'rotate-180':'')} aria-hidden/>
   </button>
  </div>
  {moreOpen&&<div id="public-more-panel" role="region" aria-label={dict.nav.more} className="absolute inset-x-0 top-full z-50 max-h-[calc(100dvh-150px)] overflow-y-auto overscroll-contain border-t border-border bg-white shadow-lg">
   <div className="container-wide grid grid-cols-[minmax(0,2fr)_repeat(3,minmax(0,1fr))] gap-6 py-7 xl:gap-8 xl:py-9">
    {groups.map(group=><section key={group.label} className="min-w-0">
     <h2 className="border-b border-border pb-2 text-[11px] font-medium tracking-wide text-muted-foreground">{group.label}</h2>
     <ul className={'mt-5 grid '+(group.large?'grid-cols-2 gap-x-5 gap-y-3':'gap-y-3')}>
      {group.items.map(item=><li key={item.key}><Link href={item.href} onClick={onCloseMore} aria-current={pathname===item.href?'page':undefined} className={'block rounded-sm font-semibold leading-tight transition-colors hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring '+(group.large?'text-lg xl:text-xl':'text-sm')+' '+(pathname===item.href?'text-primary':'text-foreground')}>{item.label}</Link></li>)}
     </ul>
    </section>)}
   </div>
  </div>}
 </nav>;
}
