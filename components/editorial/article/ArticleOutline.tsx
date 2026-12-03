'use client';
import {useEffect,useState} from 'react';
import type {ArticleOutlineItem} from '@/lib/permissions/article-outline';

export function ArticleOutline({items,locale}:{items:ArticleOutlineItem[];locale:'en'|'es'}){
 const label=locale==='es'?'En esta página':'On this page';
 const [active,setActive]=useState('');
 useEffect(()=>{
  let frame=0;
  function update(){
   frame=0;
   let current='';
   for(const item of items){
    const el=document.getElementById(item.id);
    if(el&&el.getBoundingClientRect().top<=150)current=item.id;
   }
   setActive(current);
  }
  function schedule(){if(!frame)frame=requestAnimationFrame(update);}
  schedule();
  window.addEventListener('scroll',schedule,true);
  window.addEventListener('resize',schedule);
  window.addEventListener('hashchange',schedule);
  return()=>{if(frame)cancelAnimationFrame(frame);window.removeEventListener('scroll',schedule,true);window.removeEventListener('resize',schedule);window.removeEventListener('hashchange',schedule);};
 },[items]);
 if(!items.length)return null;
 return <nav data-article-outline aria-label={label} className="min-w-0 self-start rounded-lg border border-border bg-white p-3 font-interface lg:sticky lg:top-32">
  <p className="mb-3 text-sm font-semibold text-deep">{label}</p>
  <ol className="max-h-[min(60vh,28rem)] space-y-1 overflow-y-auto overscroll-contain">
   {items.map(item=><li key={item.id} className={item.depth?'pl-3':''}><a href={'#'+item.id} aria-current={active===item.id?'location':undefined} className={'block break-words rounded-md px-2 py-1.5 text-sm leading-snug focus-visible:ring-2 focus-visible:ring-ring '+(active===item.id?'bg-surface-muted font-semibold text-deep':item.depth?'text-muted-foreground hover:text-deep':'font-medium text-deep hover:bg-surface-muted')}>{item.title}</a></li>)}
  </ol>
 </nav>;
}
