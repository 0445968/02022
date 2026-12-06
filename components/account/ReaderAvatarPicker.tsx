'use client';
import Image from 'next/image';
import {READER_AVATAR_PRESETS,readerAvatarPresetPath} from '@/lib/permissions/reader-avatar-presets';
import {DEFAULT_READER_AVATAR} from '@/lib/public-reader-avatar';
import type {AvatarChoice,ReaderLocale} from '@/lib/permissions/reader-account-contract';
export function ReaderAvatarPicker({value,onChange,locale,disabled=false,allowKeep=false}:{value:AvatarChoice;onChange:(v:AvatarChoice)=>void;locale:ReaderLocale;disabled?:boolean;allowKeep?:boolean}){
 const es=locale==='es';
 const opts=[...(allowKeep?[{id:'keep' as const,en:'Keep current',es:'Conservar actual',src:null}]:[]),{id:'initials' as const,en:'Default avatar',es:'Avatar predeterminado',src:DEFAULT_READER_AVATAR},...READER_AVATAR_PRESETS.map(p=>({...p,src:readerAvatarPresetPath(p.id)}))];
 return <fieldset disabled={disabled} className="min-w-0 space-y-2"><legend className="text-sm font-semibold">{es?'Elige tu avatar público':'Choose your public avatar'}</legend><div className="flex flex-wrap gap-2">{opts.map(p=><label key={p.id} className="relative cursor-pointer"><input type="radio" name="reader-avatar-preset" checked={value===p.id} onChange={()=>onChange(p.id)} className="peer sr-only"/><span title={es?p.es:p.en} className="flex h-12 w-12 items-center justify-center overflow-hidden rounded-full border-2 border-transparent peer-checked:border-primary peer-focus-visible:ring-2 peer-focus-visible:ring-ring peer-disabled:opacity-50">{p.src?<Image src={p.src} width={42} height={42} unoptimized alt="" className="h-[42px] w-[42px] rounded-full object-cover"/>:<span className="px-1 text-center text-[9px]">{es?p.es:p.en}</span>}</span><span className="sr-only">{es?p.es:p.en}</span></label>)}</div></fieldset>;
}
