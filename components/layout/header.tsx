'use client';

import {Headphones,Menu,Search} from '@/components/icons/solar-icons';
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
  const [panel,setPanel]=useState<{kind:'search'|'more';path:string}|null>(null);
  const [mobileOpen,setMobileOpen]=useState(false);
  const searchTrigger=useRef<HTMLButtonElement>(null);
  const headerRef=useRef<HTMLElement>(null);
  const activePanel=panel?.path===pathname?panel.kind:null;
  const searchOpen=activePanel==='search';
  const moreOpen=activePanel==='more';
  const closeSearch=useCallback(()=>{setPanel(null);searchTrigger.current?.focus({preventScroll:true});},[]);
  const closeMore=useCallback(()=>{setPanel(null);},[]);
  useEffect(()=>{
    const mq=window.matchMedia('(min-width: 1024px)');
    const changed=()=>{if(mq.matches)setMobileOpen(false);else setPanel(current=>current?.kind==='more'?null:current);};
    mq.addEventListener('change',changed);
    return()=>mq.removeEventListener('change',changed);
  },[]);
  useEffect(()=>{
    if(!activePanel)return;
    const outside=(event:PointerEvent)=>{if(!headerRef.current?.contains(event.target as Node))setPanel(null);};
    document.addEventListener('pointerdown',outside);
    return()=>document.removeEventListener('pointerdown',outside);
  },[activePanel]);

  return (
    <>
      <header ref={headerRef} className="sticky top-0 z-40 border-b border-border bg-white/95 backdrop-blur supports-[backdrop-filter]:bg-white/90">
        <div className="container-wide grid h-14 grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-1 lg:h-[76px] lg:gap-3">
          <div className="flex min-w-0 items-center gap-0.5 sm:gap-2">
            <button id="public-mobile-menu-trigger" type="button" aria-expanded={mobileOpen} aria-haspopup="dialog" aria-controls={mobileOpen?'public-mobile-navigation':undefined} onClick={()=>{setPanel(null);setMobileOpen(true);}} aria-label={dict.nav.menu} className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-foreground transition-colors hover:bg-surface-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring lg:hidden">
              <Menu className="h-5 w-5" aria-hidden/>
            </button>
            <button ref={searchTrigger} type="button" aria-label={locale==='es'?'Buscar':'Search'} aria-expanded={searchOpen} aria-controls={searchOpen?'public-search-panel':undefined} onClick={()=>setPanel(searchOpen?null:{kind:'search',path:pathname})} className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-foreground transition-colors hover:bg-surface-muted hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
              <Search className="h-5 w-5" aria-hidden/>
            </button>
            <Link href={localizedPath(locale,'/listen')} onClick={()=>setPanel(null)} className="hidden h-9 items-center gap-1.5 rounded-full px-2.5 text-sm font-semibold text-foreground hover:bg-surface-muted hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring md:inline-flex">
              <Headphones className="h-[17px] w-[17px]" aria-hidden/>
              <span>{locale==='es'?'Escuchar':'Listen'}</span>
            </Link>
          </div>
          <div className="flex max-w-[112px] items-center justify-center justify-self-center sm:max-w-none">
            <Masthead locale={locale} compact publicHeader/>
          </div>
          <div className="flex min-w-0 items-center justify-end gap-0.5 sm:gap-2">
            <LanguageSwitcher locale={locale} label={dict.utility.language}/>
            <AccountButton canOpenNewsroom={canOpenNewsroom} user={user} dict={dict} locale={locale}/>
          </div>
        </div>
        <div className="hidden border-t border-border lg:block">
          <DesktopNav dict={dict} locale={locale} inline moreOpen={moreOpen} onToggleMore={()=>setPanel(moreOpen?null:{kind:'more',path:pathname})} onCloseMore={closeMore}/>
        </div>
        <SearchMegaMenu open={searchOpen} locale={locale} onClose={closeSearch}/>
      </header>
      <MobileNav canOpenNewsroom={canOpenNewsroom} open={mobileOpen} onClose={()=>setMobileOpen(false)} dict={dict} locale={locale} user={user}/>
    </>
  );
}
