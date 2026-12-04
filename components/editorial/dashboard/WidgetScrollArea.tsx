'use client';
import {useEffect,useRef,useState,type ReactNode} from 'react';

export function WidgetScrollArea({children,label,table=false}:{children:ReactNode;label:string;table?:boolean}){
 const [scrolling,setScrolling]=useState(false),timer=useRef<ReturnType<typeof setTimeout>|null>(null);
 useEffect(()=>()=>{if(timer.current!==null)clearTimeout(timer.current);},[]);
 function reveal(){setScrolling(true);if(timer.current!==null)clearTimeout(timer.current);timer.current=setTimeout(()=>setScrolling(false),850);}
 return <div data-widget-scroll-area data-scrolling={scrolling?'true':'false'} className={'ct-widget-scroll-area'+(table?' ct-widget-scroll-table':'')} role="region" aria-label={label} tabIndex={0} onScroll={reveal}>{children}</div>;
}
