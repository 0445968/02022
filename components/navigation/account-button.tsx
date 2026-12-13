'use client';

import {useEffect,useId,useRef,useState} from 'react';
import Link from 'next/link';
import Image from 'next/image';
import {safeAvatar} from '@/lib/permissions/reader-account-contract';
import {DEFAULT_READER_AVATAR} from '@/lib/public-reader-avatar';
import { LogOut, User, LayoutDashboard } from '@/components/icons/solar-icons';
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
        title={dict.nav.signIn}
        className="inline-flex min-h-8 shrink-0 items-center justify-center whitespace-nowrap rounded-[7px] bg-[#0008D5] px-3 py-[5px] text-xs shadow-[2px_2px_0_#000] font-semibold text-white transition-opacity hover:opacity-85 sm:px-4 sm:text-[13px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        {locale==='es'?'Entrar':'Sign in'}
      </Link>
    );
  }

  const ownAvatar=safeAvatar(user.profile?.image)??DEFAULT_READER_AVATAR;
  const avatar=user.publicAvatarUrl??ownAvatar;

  return (
    <div ref={root} className="relative" onBlur={event=>{if(!event.currentTarget.contains(event.relatedTarget as Node|null))setOpen(false);}} onKeyDown={event=>{if(event.key==='Escape'&&open){event.preventDefault();setOpen(false);trigger.current?.focus();}}}>
      <button
        type="button"
        className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-transparent transition-opacity hover:opacity-80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        ref={trigger}
        aria-controls={panelId}
        aria-expanded={open}
        onClick={()=>setOpen(value=>!value)}
        aria-label={dict.nav.account}
      >
        <Image src={avatar} alt="" width={32} height={32} unoptimized className="h-8 w-8 rounded-full object-cover ring-2 ring-[#0567F3] ring-offset-1 ring-offset-white"/>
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
