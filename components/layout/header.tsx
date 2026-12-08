'use client';

import {
  CalendarDays,
  Headphones,
  Menu,
  Search,
} from '@/components/icons/solar-icons';

import Link from 'next/link';

import {
  useEffect,
  useRef,
  useCallback,
  useState,
} from 'react';

import {
  Masthead,
} from '@/components/layout/masthead';

import {
  AccountButton,
} from '@/components/navigation/account-button';

import {
  DesktopNav,
} from '@/components/navigation/desktop-nav';

import {
  LanguageSwitcher,
} from '@/components/navigation/language-switcher';

import {
  MobileNav,
} from '@/components/navigation/mobile-nav';

import {
  SearchMegaMenu,
} from '@/components/navigation/search-mega-menu';

import {
  localizedPath,
} from '@/lib/i18n/config';

import type {
  Dictionary,
} from '@/lib/i18n/dictionaries';

import type {
  CurrentUser,
  Locale,
} from '@/types';

interface HeaderProps {
  dict: Dictionary;
  locale: Locale;
  user: CurrentUser | null;
  canOpenNewsroom?:boolean;
}

export function Header({
  dict,
  locale,
  user,
  canOpenNewsroom,
}: HeaderProps) {
  const [
    mobileOpen,
    setMobileOpen,
  ] = useState(false);

  const [
    searchOpen,
    setSearchOpen,
  ] = useState(false);

  const searchTrigger=useRef<HTMLButtonElement>(null);
  const closeSearch=useCallback(()=>{setSearchOpen(false);searchTrigger.current?.focus({preventScroll:true});},[]);
  const [editionDate,setEditionDate]=useState<string>('');
  useEffect(()=>{const update=()=>setEditionDate(new Intl.DateTimeFormat(locale==='es'?'es-CO':'en-US',{timeZone:'America/Bogota',weekday:'long',month:'long',day:'numeric',year:'numeric'}).format(new Date()));const first=window.setTimeout(update,0),interval=window.setInterval(update,60_000);return()=>{window.clearTimeout(first);window.clearInterval(interval);};},[locale]);

  useEffect(()=>{const mq=window.matchMedia('(min-width: 1024px)');const changed=()=>{if(mq.matches)setMobileOpen(false);};mq.addEventListener('change',changed);return()=>mq.removeEventListener('change',changed);},[]);

  function toggleSearch() {
    setSearchOpen(
      (current) =>
        !current
    );
  }

  function openMobileMenu() {
    setSearchOpen(
      false
    );

    setMobileOpen(
      true
    );
  }

  return (
    <>
      <header
        className="
          sticky
          top-0
          z-40
          border-b
          border-border
          bg-white/95
          backdrop-blur
          supports-[backdrop-filter]:bg-white/90
        "
      >
        <div
          className="
            container-wide
            relative
            flex
            h-14
            items-center
            gap-1.5
            sm:gap-3
            lg:h-[76px]
            lg:justify-between
          "
        >
          {/* Mobile menu */}
          <button
            id="public-mobile-menu-trigger"
            aria-expanded={mobileOpen}
            aria-haspopup="dialog"
            aria-controls={mobileOpen?'public-mobile-navigation':undefined}
            type="button"
            onClick={
              openMobileMenu
            }
            className="
              inline-flex
              h-9
              w-9
              shrink-0
              items-center
              justify-center
              rounded-lg
              text-foreground
              transition-colors
              hover:bg-surface-muted
              focus-visible:outline-none
              focus-visible:ring-2
              focus-visible:ring-ring
              lg:hidden
            "
            aria-label={
              dict.nav.menu
            }
          >
            <Menu
              className="
                h-5
                w-5
              "
              aria-hidden
            />
          </button>

          {/* Logo */}
          <div
            className="
              min-w-0
              flex-1
              sm:flex-none
            "
          >
            <Masthead
              locale={
                locale
              }
              compact
            />
          </div>

          {/* Reference-inspired edition/date utility block; Colombia publication time. */}
          <div className="hidden min-w-0 flex-1 items-center gap-2 border-l border-border pl-4 text-foreground lg:flex">
            <CalendarDays className="h-5 w-5 shrink-0 text-muted-foreground" aria-hidden/>
            <div className="min-w-0"><p className="truncate text-xs font-semibold capitalize">{editionDate}</p><p className="text-[10px] text-muted-foreground">{locale==='es'?'Edición de Colombia':'Colombia edition'}</p></div>
          </div>

          {/* Right controls */}
          <div
            className="
              ml-auto
              flex
              shrink-0
              items-center
              gap-1
              lg:ml-0
              lg:justify-self-end
              lg:gap-2
            "
          >
            {/* Search */}
            <button
              ref={searchTrigger}
              type="button"
              onClick={
                toggleSearch
              }
              className="
                inline-flex
                h-9
                w-9
                items-center
                justify-center
                gap-2
                rounded-full
                text-foreground
                xl:w-auto xl:bg-surface-muted xl:px-4
                transition-colors
                hover:bg-surface-muted
                hover:text-primary
                focus-visible:outline-none
                focus-visible:ring-2
                focus-visible:ring-ring
              "
              aria-label={
                locale === 'es'
                  ? 'Buscar'
                  : 'Search'
              }
              aria-expanded={
                searchOpen
              }
              aria-controls={searchOpen?'public-search-panel':undefined}
            >
              <Search
                className="
                  h-[18px]
                  w-[18px]
                "
                aria-hidden
              />
              <span className="hidden text-xs font-medium text-muted-foreground xl:inline">{locale==='es'?'Buscar noticias':'Search news'}</span>
            </button>

            {/* Listen */}
            <Link
              href={localizedPath(
                locale,
                '/listen'
              )}
              onClick={() =>
                setSearchOpen(
                  false
                )
              }
              className="
                hidden
                h-9
                items-center
                gap-1.5
                rounded-lg
                px-2.5
                text-sm
                font-semibold
                text-foreground
                transition-colors
                hover:bg-surface-muted
                hover:text-primary
                focus-visible:outline-none
                focus-visible:ring-2
                focus-visible:ring-ring
                sm:inline-flex
              "
            >
              <Headphones
                className="
                  h-[17px]
                  w-[17px]
                "
                aria-hidden
              />

              <span>
                {locale === 'es'
                  ? 'Escuchar'
                  : 'Listen'}
              </span>
            </Link>

            <LanguageSwitcher
              locale={
                locale
              }
              label={
                dict.utility
                  .language
              }
            />

            <AccountButton
              canOpenNewsroom={canOpenNewsroom}
              user={
                user
              }
              dict={
                dict
              }
              locale={
                locale
              }
            />
          </div>
        </div>

        <div className="container-wide hidden border-t border-border lg:block"><div className="flex h-11 items-center gap-2"><DesktopNav dict={dict} locale={locale} inline/></div></div>

        {/* Search mega menu */}
        <SearchMegaMenu
          open={
            searchOpen
          }
          locale={
            locale
          }
          onClose={closeSearch}
        />
      </header>

      <MobileNav
        canOpenNewsroom={canOpenNewsroom}
        open={
          mobileOpen
        }
        onClose={() =>
          setMobileOpen(
            false
          )
        }
        dict={
          dict
        }
        locale={
          locale
        }
        user={
          user
        }
      />
    </>
  );
}