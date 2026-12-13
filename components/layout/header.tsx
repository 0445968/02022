'use client';

import {Menu,ChevronDown} from '@/components/icons/solar-icons';
import {ListSearch,ListenHeadset} from '@/components/icons/public-header-icons';
import Link from 'next/link';
import {useCallback,useEffect,useRef,useState} from 'react';
import {usePathname} from 'next/navigation';
import {Masthead} from '@/components/layout/masthead';
import {AccountButton} from '@/components/navigation/account-button';
import {DesktopNav} from '@/components/navigation/desktop-nav';
import {LanguageSwitcher} from '@/components/navigation/language-switcher';
import {MobileNav} from '@/components/navigation/mobile-nav';
import {SearchMegaMenu} from '@/components/navigation/search-mega-menu';
import {localizedPath} from '@/lib/i18n/config';
import type {Dictionary} from '@/lib/i18n/dictionaries';
import type {CurrentUser,Locale} from '@/types';

interface HeaderProps {
  dict: Dictionary;
  locale: Locale;
  user: CurrentUser | null;
  canOpenNewsroom?:boolean;
}

export function Header({dict,locale,user,canOpenNewsroom}:HeaderProps) {
  const pathname=usePathname();
  const [panel,setPanel]=useState<{path:string}|null>(null);
  const [mobileOpen,setMobileOpen]=useState(false);
  const [compact,setCompact]=useState(false);
  const compactMore=useRef<HTMLButtonElement>(null);
  useEffect(()=>{
    // Hysteresis exceeds the height of the collapsed navigation row.
    const update=()=>setCompact(previous=>previous?window.scrollY>24:window.scrollY>100);
    update();window.addEventListener('scroll',update,{passive:true});
    return()=>window.removeEventListener('scroll',update);
  },[]);
  const searchTrigger=useRef<HTMLButtonElement>(null);
  const headerRef=useRef<HTMLElement>(null);
  const [headerHeight,setHeaderHeight]=useState(56);
  useEffect(()=>{const node=headerRef.current;if(!node)return;const update=()=>setHeaderHeight(Math.ceil(node.getBoundingClientRect().height));update();const observer=new ResizeObserver(update);observer.observe(node);return()=>observer.disconnect();},[]);
  const activePanel=panel?.path===pathname;
  const searchOpen=activePanel;
  const moreOpen=activePanel;
  const opener=useRef<HTMLElement|null>(null);
  const togglePanel=()=>{if(activePanel){setPanel(null);return;}opener.current=document.activeElement as HTMLElement;setPanel({path:pathname});};
  const compactTopics=[{key:'politics',label:dict.nav.politics,href:'/category/politics'},{key:'sports',label:dict.nav.sports,href:'/category/sports'},{key:'world',label:dict.nav.world,href:'/category/world'},{key:'local',label:locale==='es'?'Local':'Local',href:'/category/community'}];
  const closeSearch=useCallback(()=>{setPanel(null);opener.current?.focus({preventScroll:true});},[]);
  const closeMore=useCallback(()=>{setPanel(null);},[]);
  useEffect(()=>{
    const mq=window.matchMedia('(min-width: 1024px)');
    const changed=()=>{if(mq.matches)setMobileOpen(false);};
    mq.addEventListener('change',changed);
    return()=>mq.removeEventListener('change',changed);
  },[]);
  useEffect(()=>{
    if(!activePanel)return;
    const outside=(event:FocusEvent)=>{if(!headerRef.current?.contains(event.target as Node))setPanel(null);};
    document.addEventListener('focusin',outside);
    return()=>document.removeEventListener('focusin',outside);
  },[activePanel]);

  return (
    <>
      {activePanel&&<button type="button" tabIndex={-1} aria-label={locale==='es'?'Cerrar menú':'Close menu'} data-public-header-backdrop className="fixed inset-0 z-[39] cursor-default bg-black/40 backdrop-blur-sm" onPointerDown={event=>event.preventDefault()} onClick={closeSearch}/>}
      <header ref={headerRef} className="sticky top-0 z-40 bg-white">
        <div className="container-wide grid h-14 grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-1 lg:h-[76px] lg:gap-3">
          <div className="flex min-w-0 items-center gap-0.5 sm:gap-2">
            <button id="public-mobile-menu-trigger" type="button" aria-expanded={mobileOpen} aria-haspopup="dialog" aria-controls={mobileOpen?'public-mobile-navigation':undefined} onClick={()=>{setPanel(null);setMobileOpen(true);}} aria-label={dict.nav.menu} className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-foreground transition-colors hover:bg-surface-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring lg:hidden">
              <Menu className="h-5 w-5" aria-hidden/>
            </button>
            <button ref={searchTrigger} type="button" aria-label={locale==='es'?'Buscar':'Search'} aria-expanded={searchOpen} aria-controls={searchOpen?'public-search-panel':undefined} onClick={togglePanel} className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-foreground transition-colors hover:bg-surface-muted hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
              <ListSearch className="h-7 w-7" aria-hidden/>
            </button>
            {compact&&<div className="hidden min-w-0 items-center gap-1 lg:flex" data-compact-topics>{compactTopics.map((topic,index)=><Link key={topic.key} href={localizedPath(locale,topic.href)} onClick={()=>setPanel(null)} className={(index===3?'hidden 2xl:inline-flex ':index===2?'hidden xl:inline-flex ':'inline-flex ')+'min-h-7 shrink-0 items-center whitespace-nowrap rounded-full bg-surface-muted px-2.5 py-1 text-xs font-semibold text-foreground hover:bg-primary/10 hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring'}>{topic.label}</Link>)}<button ref={compactMore} id="public-compact-more-trigger" type="button" aria-expanded={moreOpen} aria-controls={moreOpen?'public-search-panel':undefined} onClick={togglePanel} className="hidden min-h-8 shrink-0 items-center gap-1 rounded-full bg-surface-muted px-3 py-1 text-[13px] font-semibold text-foreground hover:bg-primary/10 hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring lg:inline-flex">
              {dict.nav.more}<ChevronDown className={'h-3.5 w-3.5 transition-transform '+(moreOpen?'rotate-180':'')} aria-hidden/>
            </button></div>}
          </div>
          <div className="flex max-w-[140px] items-center justify-center justify-self-center sm:max-w-none">
            <Masthead locale={locale} compact publicHeader/>
          </div>
          <div className="flex min-w-0 items-center justify-end gap-1 sm:gap-1.5">
            <Link href={localizedPath(locale,'/listen')} onClick={()=>setPanel(null)} className="hidden h-9 items-center gap-1 rounded-full px-1 text-sm font-semibold text-foreground hover:bg-surface-muted hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring lg:inline-flex">
              <ListenHeadset className="h-5 w-5" aria-hidden/>
              <span>{locale==='es'?'Escuchar':'Listen'}</span>
            </Link>
            <LanguageSwitcher locale={locale} label={dict.utility.language} onOpen={()=>setPanel(null)}/>
            <AccountButton canOpenNewsroom={canOpenNewsroom} user={user} dict={dict} locale={locale}/>
          </div>
        </div>
        {!compact&&<div aria-hidden="true" data-masthead-divider className="hidden ct-content-rule lg:block"/>}
        <div className="hidden lg:block">
          <DesktopNav dict={dict} locale={locale} inline collapsed={compact} moreOpen={moreOpen} onToggleMore={togglePanel} onCloseMore={closeMore}/>
        </div>
        <div aria-hidden="true" className="ct-content-rule"/>
        <SearchMegaMenu headerHeight={headerHeight} open={searchOpen} dict={dict} locale={locale} onClose={closeSearch}/>
      </header>
      <MobileNav canOpenNewsroom={canOpenNewsroom} open={mobileOpen} onClose={()=>setMobileOpen(false)} dict={dict} locale={locale} user={user}/>
    </>
  );
}
