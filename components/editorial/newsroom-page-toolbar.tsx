'use client';
import {useEffect,useState} from 'react';
import {createPortal} from 'react-dom';
import Link from 'next/link';
import {NewStoryLink} from '@/components/editorial/NewStoryPrompt';
import {usePathname} from 'next/navigation';
import {ChevronRight,Plus,ArrowLeft} from 'lucide-react';
import {newsroomNavigation} from '@/components/editorial/newsroom-sidebar';
import type {Dictionary} from '@/lib/i18n/dictionaries';
import type {Locale} from '@/types';
import type {WorkspaceNavKey} from '@/lib/permissions/workspace-policy';
const SLOT='newsroom-page-toolbar-actions';
export function NewsroomPageToolbar({dict,locale,scopedNav,showTeamNav}:{dict:Dictionary;locale:Locale;scopedNav?:WorkspaceNavKey[];showTeamNav?:boolean}){
 const pathname=usePathname(),es=locale==='es';
 if(pathname==='/newsroom'||pathname==='/newsroom/contributor'||pathname==='/newsroom/page-editor')return null;
 const nav=newsroomNavigation(dict,locale,scopedNav,showTeamNav);
 const page=nav.filter(i=>pathname===i.href||(i.href!=='/newsroom'&&pathname.startsWith(i.href+'/'))).sort((a,b)=>b.href.length-a.href.length)[0];
 const parent=page&&page.href!==pathname?page.href:pathname==='/newsroom/stories/new'&&nav.some(i=>i.key==='stories')?'/newsroom/stories':null;
 const label=page?.label??(pathname.startsWith('/newsroom/translation-settings')?(es?'Traducción':'Translation'):pathname.startsWith('/newsroom/onboarding')?(es?'Incorporación':'Onboarding'):(es?'Herramientas':'Workspace'));
 return <div role="region" aria-label={es?'Barra de herramientas de página':'Page toolbar'} className="z-10 min-w-0 border-b border-border bg-white/95 px-3 py-2 backdrop-blur lg:sticky lg:top-0 sm:px-4">
  <div className="flex min-w-0 flex-wrap items-center justify-between gap-2">
   <div className="flex min-w-0 items-center gap-1.5 text-xs font-medium text-muted-foreground"><Link href={nav.find(i=>i.key==='dashboard'||i.key==='contributor')?.href??'/newsroom'} className="hover:text-primary focus-visible:underline">{dict.newsroom.title}</Link><ChevronRight size={13} aria-hidden/><span className="truncate font-semibold text-deep">{label}</span>{parent&&<Link href={parent} title={es?'Volver':'Back'} aria-label={es?'Volver':'Back'} className="rounded-lg p-1.5 hover:bg-surface-muted"><ArrowLeft size={15}/></Link>}</div>
   {pathname==='/newsroom/stories'&&nav.some(i=>i.key==='newStory')&&<NewStoryLink href="/newsroom/stories/new" className="inline-flex h-8 items-center gap-1.5 rounded-xl bg-primary px-3 text-xs font-semibold text-white focus-visible:ring-2 focus-visible:ring-ring"><Plus size={15}/>{dict.stories.newStory}</NewStoryLink>}
  </div>
  <div id={SLOT} className="min-w-0 empty:hidden"/>
 </div>;
}
/** Move actual page controls into the shared sticky desktop toolbar. During hydration
 * render them inline until the toolbar is mounted; never create a second active copy. */
export function NewsroomToolbarActions({children}:{children:React.ReactNode}){
 const pathname=usePathname(),[target,setTarget]=useState<HTMLElement|null>(null);
 useEffect(()=>{const timer=setTimeout(()=>setTarget(document.getElementById(SLOT)),0);return()=>clearTimeout(timer);},[pathname]);
 return target&&target.isConnected?createPortal(children,target):children;
}
