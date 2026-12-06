'use client';
import Link from 'next/link';
import {useEffect,useRef,useState} from 'react';
import {createPortal} from 'react-dom';
import {MoreHorizontal,Pencil,Eye,ExternalLink,Copy} from '@/components/icons/solar-icons';
export function MyStoryActions({locale,editHref,previewHref,liveHref}:{locale:'en'|'es';editHref:string|null;previewHref:string|null;liveHref:string|null}){
 const es=locale==='es',t=(en:string,sp:string)=>es?sp:en;
 const trigger=useRef<HTMLButtonElement>(null),panel=useRef<HTMLDivElement>(null);
 const [position,setPosition]=useState<{top:number;left:number}|null>(null),[notice,setNotice]=useState('');
 function close(focus=false){setPosition(null);if(focus)trigger.current?.focus();}
 useEffect(()=>{if(!position)return;
  const key=(e:KeyboardEvent)=>{if(e.key==='Escape'){e.preventDefault();setPosition(null);trigger.current?.focus();}};
  const outside=(e:PointerEvent)=>{const target=e.target as Node;if(!panel.current?.contains(target)&&!trigger.current?.contains(target))setPosition(null);};
  const dismiss=()=>setPosition(null);
  document.addEventListener('keydown',key);document.addEventListener('pointerdown',outside);window.addEventListener('resize',dismiss);window.addEventListener('scroll',dismiss,true);
  panel.current?.querySelector<HTMLElement>('a,button:not(:disabled)')?.focus();
  return()=>{document.removeEventListener('keydown',key);document.removeEventListener('pointerdown',outside);window.removeEventListener('resize',dismiss);window.removeEventListener('scroll',dismiss,true);};
 },[position]);
 function open(){if(position){close(true);return;}const r=trigger.current?.getBoundingClientRect();if(!r)return;setNotice('');setPosition({left:Math.max(8,Math.min(window.innerWidth-200,r.right-192)),top:Math.max(8,Math.min(window.innerHeight-180,r.bottom+4))});}
 const item='flex w-full items-center gap-2 rounded-md px-2 py-2 text-left text-xs text-foreground hover:bg-surface-muted focus-visible:ring-2 focus-visible:ring-ring';
 return <><button ref={trigger} type="button" aria-label={t('Story actions','Acciones del artículo')} aria-expanded={!!position} disabled={!previewHref} title={!previewHref?t('Actions unavailable for example story','Acciones no disponibles para artículo de ejemplo'):t('Story actions','Acciones del artículo')} onClick={open} className="shrink-0 rounded-md p-1.5 text-muted-foreground hover:bg-surface-subtle focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-40"><MoreHorizontal size={17}/></button>
 {position&&createPortal(<div ref={panel} role="group" aria-label={t('Story actions','Acciones del artículo')} style={{position:'fixed',...position,width:192,zIndex:100}} className="rounded-lg border border-border bg-surface p-1 shadow-lg">
 {editHref&&<Link href={editHref} className={item} onClick={()=>close()}><Pencil size={15}/>{t('Edit','Editar')}</Link>}
 {previewHref&&<Link href={previewHref} className={item} onClick={()=>close()}><Eye size={15}/>{t('Preview','Vista previa')}</Link>}
 {liveHref&&<><Link href={liveHref} target="_blank" rel="noopener noreferrer" className={item} onClick={()=>close()}><ExternalLink size={15}/>{t('Open live article','Abrir artículo publicado')}</Link><button type="button" className={item} onClick={async()=>{try{await navigator.clipboard.writeText(new URL(liveHref,window.location.origin).href);setNotice(t('Link copied','Enlace copiado'));}catch{setNotice(t('Unable to copy link','No se pudo copiar el enlace'));}}}><Copy size={15}/>{t('Copy live link','Copiar enlace publicado')}</button></>}
 {notice&&<p role="status" className="px-2 py-1 text-[10px] text-muted-foreground">{notice}</p>}
 </div>,document.body)}</>;
}
