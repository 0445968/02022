'use client';

import { LanguageTranslator } from '@/components/icons/public-header-icons';
import { useSyncExternalStore } from 'react';
const subscribe=()=>()=>{};
const clientReady=()=>true;
const serverReady=()=>false;
import type { Locale } from '@/types';
import { localizedPath, stripLocale } from '@/lib/i18n/config';

interface LanguageSwitcherProps {
  locale: Locale;
  label: string;
}

/**
 * Toggles between English and Spanish. Persists the choice via the
 * `sr_locale` cookie (set by middleware on every locale-prefixed request)
 * and navigates to the same page under the new locale.
 */
export function LanguageSwitcher({ locale, label }: LanguageSwitcherProps) {
  const ready=useSyncExternalStore(subscribe,clientReady,serverReady);
  const target: Locale = locale === 'en' ? 'es' : 'en';

  function switchLocale() {
    const current = new URL(window.location.href);
    const rest = stripLocale(current.pathname);
    const next = localizedPath(target, rest) + current.search + current.hash;
    // A locale change is a document navigation. This avoids carrying the
    // App Router's previous fragment into the target and refreshes the
    // server language, metadata, and locale cookie together.
    window.location.assign(next);
  }

  return (
    <button
      type="button"
      disabled={!ready}
      onClick={switchLocale}
      className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-transparent text-foreground transition-colors hover:bg-surface-muted hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50"
      aria-label={label}
      title={label}
    >
      <LanguageTranslator className="h-5 w-5" aria-hidden />
    </button>
  );
}
