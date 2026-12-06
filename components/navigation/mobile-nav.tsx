'use client';

import Link from 'next/link';
import { X } from '@/components/icons/solar-icons';
import * as Dialog from '@radix-ui/react-dialog';
import {usePathname} from 'next/navigation';
import { getMobileNav } from '@/lib/navigation/nav-config';
import { LanguageSwitcher } from '@/components/navigation/language-switcher';
import type { Dictionary } from '@/lib/i18n/dictionaries';
import type { Locale, CurrentUser } from '@/types';
import { AccountButton } from '@/components/navigation/account-button';
import { Masthead } from '@/components/layout/masthead';

interface MobileNavProps {
  open: boolean;
  onClose: () => void;
  dict: Dictionary;
  locale: Locale;
  user: CurrentUser | null;
  canOpenNewsroom?:boolean;
}

export function MobileNav({ open, onClose, dict, locale, user, canOpenNewsroom }: MobileNavProps) {
  const items = getMobileNav(dict, locale);
  const pathname=usePathname();
  return (
    <Dialog.Root open={open} onOpenChange={value=>{if(!value)onClose();}}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-deep/60 lg:hidden"/>
        <Dialog.Content
          id="public-mobile-navigation"
          aria-describedby={undefined}
          className="fixed bottom-0 left-0 top-0 z-[51] flex h-dvh w-[85%] max-w-sm flex-col bg-white shadow-xl lg:hidden"
          onCloseAutoFocus={event=>{event.preventDefault();document.getElementById('public-mobile-menu-trigger')?.focus({preventScroll:true});}}
        >
          <Dialog.Title className="sr-only">{dict.nav.menu}</Dialog.Title>
          <div className="flex h-14 shrink-0 items-center justify-between gap-2 border-b border-border px-4">
            <Masthead locale={locale} compact/>
            <Dialog.Close aria-label={dict.nav.close} className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-foreground hover:bg-surface-muted focus-visible:ring-2 focus-visible:ring-ring">
              <X className="h-5 w-5" aria-hidden />
            </Dialog.Close>
          </div>
          <nav className="min-h-0 flex-1 overflow-y-auto overscroll-contain py-2" aria-label={locale==='es'?'Navegación móvil':'Mobile primary'}>
            <ul>
              {items.map(item=>{
                const active=pathname===item.href;
                return <li key={item.key}><Link href={item.href} onClick={onClose} aria-current={active?'page':undefined} className={'block border-b border-border/60 px-4 py-3 text-base font-medium transition-colors hover:bg-surface-muted hover:text-primary focus-visible:bg-surface-muted focus-visible:outline-none '+(active?'bg-primary/10 text-primary':'text-foreground')}>{item.label}</Link></li>;
              })}
            </ul>
          </nav>
          <div className="flex shrink-0 items-center justify-between gap-3 border-t border-border px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
            <LanguageSwitcher locale={locale} label={dict.utility.language} />
            <AccountButton user={user} dict={dict} locale={locale} canOpenNewsroom={canOpenNewsroom} placement="above"/>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
