'use client';

import {useEffect,useId,useRef,useState} from 'react';
import Link from 'next/link';
import { LogIn, LogOut, User, LayoutDashboard } from '@/components/icons/solar-icons';
import { createClient } from '@/lib/db/supabase-client';
import { localizedPath } from '@/lib/i18n/config';
import { isStaff } from '@/lib/permissions';
import type { Dictionary } from '@/lib/i18n/dictionaries';
import type { Locale, CurrentUser } from '@/types';

interface AccountButtonProps {
  user: CurrentUser | null;
  canOpenNewsroom?:boolean;
  placement?:'above'|'below';
  dict: Dictionary;
  locale: Locale;
}

export function AccountButton({ user, dict, locale, canOpenNewsroom, placement='below' }: AccountButtonProps) {
  const lock=useRef(false),root=useRef<HTMLDivElement>(null),trigger=useRef<HTMLButtonElement>(null);
  const panelId=useId();
  const [open,setOpen]=useState(false);
  useEffect(()=>{
    if(!open)return;
    const outside=(event:PointerEvent)=>{if(!root.current?.contains(event.target as Node))setOpen(false);};
    document.addEventListener('pointerdown',outside);
    return()=>document.removeEventListener('pointerdown',outside);
  },[open]);
  const [isPending,setPending]=useState(false),[error,setError]=useState(false);
  async function handleSignOut(){
    if(lock.current)return;
    lock.current=true;setPending(true);setError(false);
    try{
      const {error:failure}=await createClient().auth.signOut();
      if(failure)throw failure;
      window.location.replace(localizedPath(locale,'/'));
    }catch{setError(true);setPending(false);lock.current=false;}
  }

  if (!user) {
    return (
      <Link
        href={localizedPath(locale, '/auth/sign-in')}
        aria-label={dict.nav.signIn}
        className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-primary px-3 text-xs font-semibold uppercase tracking-wide text-white transition-colors hover:bg-primary/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <LogIn className="h-3.5 w-3.5" aria-hidden />
        <span className="hidden sm:inline">{dict.nav.signIn}</span>
      </Link>
    );
  }

  const initials = (user.profile?.name ?? user.email ?? '?')
    .split(' ')
    .map((p) => p[0])
    .slice(0, 2)
    .join('')
    .toUpperCase();

  return (
    <div ref={root} className="relative" onBlur={event=>{if(!event.currentTarget.contains(event.relatedTarget as Node|null))setOpen(false);}} onKeyDown={event=>{if(event.key==='Escape'&&open){event.preventDefault();setOpen(false);trigger.current?.focus();}}}>
      <button
        type="button"
        className="inline-flex h-9 items-center gap-1.5 rounded-sm border border-border bg-white px-2 text-xs font-semibold text-foreground transition-colors hover:border-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        ref={trigger}
        aria-controls={panelId}
        aria-expanded={open}
        onClick={()=>setOpen(value=>!value)}
        aria-label={dict.nav.account}
      >
        <span className="flex h-6 w-6 items-center justify-center rounded-full bg-deep text-[0.625rem] font-bold text-white">
          {initials}
        </span>
        <span className="hidden max-w-[80px] truncate sm:inline">
          {user.profile?.name ?? user.email}
        </span>
      </button>

      <div id={panelId} hidden={!open} className={"absolute right-0 z-50 w-56 max-w-[calc(100vw-2rem)] rounded-lg border border-border bg-white shadow-lg "+(placement==='above'?'bottom-full mb-1':'top-full mt-1')}>
        <div className="border-b border-border px-3 py-2.5">
          <p className="text-[0.6875rem] font-semibold uppercase tracking-wide text-muted-foreground">
            {dict.account.signedInAs}
          </p>
          <p className="truncate text-sm font-medium text-foreground">
            {user.profile?.name ?? user.email}
          </p>
        </div>
        <ul className="py-1">
          {(canOpenNewsroom??isStaff(user)) && (
            <li>
              <Link
                href="/newsroom"
                className="flex items-center gap-2 px-3 py-2 text-sm text-foreground transition-colors hover:bg-surface-muted hover:text-primary focus-visible:bg-surface-muted focus-visible:outline-none"
              >
                <LayoutDashboard className="h-4 w-4" aria-hidden />
                {dict.nav.newsroom}
              </Link>
            </li>
          )}
          <li>
            <Link
              href="/account"
              className="flex items-center gap-2 px-3 py-2 text-sm text-foreground transition-colors hover:bg-surface-muted hover:text-primary focus-visible:bg-surface-muted focus-visible:outline-none"
            >
              <User className="h-4 w-4" aria-hidden />
              {dict.nav.account}
            </Link>
          </li>
          <li className="border-t border-border">
            <button
              type="button"
              onClick={handleSignOut}
              disabled={isPending}
              className="flex w-full items-center gap-2 px-3 py-2 text-left text-sm text-foreground transition-colors hover:bg-surface-muted hover:text-breaking focus-visible:bg-surface-muted focus-visible:outline-none disabled:opacity-50"
            >
              <LogOut className="h-4 w-4" aria-hidden />
              {dict.nav.signOut}
            </button>
            {error&&<p role="alert" className="px-3 py-2 text-xs text-breaking">{locale==='es'?'No se pudo cerrar sesión. Intente de nuevo.':'Sign-out could not be confirmed. Try again.'}</p>}
          </li>
        </ul>
      </div>
    </div>
  );
}
