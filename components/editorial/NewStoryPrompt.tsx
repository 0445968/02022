'use client';
import {createContext,useContext,useRef,useState,type ComponentProps,type ReactNode} from 'react';
import Link from 'next/link';
import {usePathname,useRouter,useSearchParams} from 'next/navigation';
import * as Dialog from '@radix-ui/react-dialog';
import {X} from '@/components/icons/solar-icons';
import {NewStoryForm} from '@/components/forms/new-story-form';
import type {Dictionary} from '@/lib/i18n/dictionaries';
import type {Locale} from '@/types';

import type {RecordingStart} from '@/lib/permissions/story-recording-start';
const RecordingContext=createContext<((start:RecordingStart)=>void)|null>(null);
export function RecordingDraftButton({start,disabled,children}:{start:RecordingStart;disabled?:boolean;children:ReactNode}){
 const launch=useContext(RecordingContext);
 if(!launch)return null;
 return <button type="button" disabled={disabled} className="rounded-lg border border-border px-3 py-1.5 text-sm font-semibold text-primary hover:bg-surface-muted disabled:opacity-40" onClick={()=>launch(start)}>{children}</button>;
}
const PromptContext=createContext<(()=>boolean)|null>(null);
export const useNewStoryPrompt=()=>useContext(PromptContext);
export function NewStoryLink({onClick,children,...props}:ComponentProps<typeof Link>){
 const prompt=useNewStoryPrompt();
 return <Link {...props} aria-haspopup={prompt?'dialog':undefined} onClick={e=>{onClick?.(e);if(!e.defaultPrevented&&e.button===0&&!e.metaKey&&!e.ctrlKey&&!e.shiftKey&&!e.altKey&&prompt?.())e.preventDefault();}}>{children}</Link>;
}
export function NewStoryPromptProvider({children,dict,locale,authorId,enabled,storyTypesEnabled,unifiedEditorial=false}:{children:ReactNode;dict:Dictionary;locale:Locale;authorId:string;enabled:boolean;storyTypesEnabled:boolean;unifiedEditorial?:boolean}){
 const router=useRouter(),pathname=usePathname(),params=useSearchParams(),es=locale==='es';
 const [openAt,setOpenAt]=useState<string|null>(null),[busy,setBusy]=useState(false);
 const opener=useRef<HTMLElement|null>(null),locked=useRef(false);
 const queryOpen=params.get('newStory')==='1',open=enabled&&(openAt===pathname||queryOpen);
 const [seed,setSeed]=useState<RecordingStart>();
 function launch(start?:RecordingStart){if(!enabled)return false;if(open)return true;setSeed(start);opener.current=document.activeElement instanceof HTMLElement?document.activeElement:null;setOpenAt(pathname);return true;}
 function busyChanged(value:boolean){locked.current=value;setBusy(value);}
 function close(){if(locked.current)return;setOpenAt(null);if(queryOpen){const next=new URLSearchParams(params.toString());next.delete('newStory');router.replace(pathname+(next.size?'?'+next.toString():''),{scroll:false});}}
 function created(id:string){busyChanged(false);setOpenAt(null);const href='/newsroom/stories/'+encodeURIComponent(id)+'/edit';if(queryOpen)router.replace(href);else router.push(href);}
 return <PromptContext.Provider value={enabled?()=>launch():null}><RecordingContext.Provider value={enabled&&storyTypesEnabled&&unifiedEditorial?launch:null}>{children}</RecordingContext.Provider>
 <Dialog.Root open={open} onOpenChange={value=>{if(!value)close();}}>
  <Dialog.Portal><Dialog.Overlay className="fixed inset-0 z-[90] bg-black/40"/>
   <Dialog.Content data-new-story-prompt onEscapeKeyDown={e=>{if(locked.current)e.preventDefault();}} onInteractOutside={e=>{if(locked.current)e.preventDefault();}} onCloseAutoFocus={e=>{e.preventDefault();const target=opener.current;if(target?.isConnected)target.focus();else document.getElementById('newsroom-main')?.focus();opener.current=null;}} className="fixed left-1/2 top-1/2 z-[100] max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-xl -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-2xl border border-border bg-white p-5 shadow-xl focus:outline-none sm:p-6">
    <div className="flex items-start justify-between gap-4"><div><Dialog.Title className="font-headline text-xl font-bold text-deep">{dict.story.newStory}</Dialog.Title><Dialog.Description className="mt-1 text-sm text-muted-foreground">{es?'Define los detalles iniciales del artículo. Podrás editarlos después.':'Set the initial story details. You can change them later in the editor.'}</Dialog.Description></div><Dialog.Close asChild><button type="button" disabled={busy} aria-label={es?'Cerrar':'Close'} className="shrink-0 rounded-md p-1.5 text-muted-foreground hover:bg-surface-muted focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-40"><X size={20}/></button></Dialog.Close></div>
    <NewStoryForm seed={queryOpen?undefined:seed} dict={dict} locale={locale} defaultAuthorId={authorId} storyTypesEnabled={storyTypesEnabled} unifiedEditorial={unifiedEditorial} onBusyChange={busyChanged} onCancel={close} onCreated={created}/>
   </Dialog.Content></Dialog.Portal>
 </Dialog.Root></PromptContext.Provider>;
}
