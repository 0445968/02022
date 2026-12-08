'use client';
import Link from 'next/link';
import {useState} from 'react';
import {ChevronLeft,ChevronRight,CalendarDays} from '@/components/icons/solar-icons';
import {calendarMonth,monthCells,shiftMonth} from '@/lib/permissions/calendar-view';
import {WidgetArrow} from './WidgetArrow';
import type {Locale} from '@/types';

export type DashboardCalendarEvent={id:string;day:string;time:string;headline:string;href:string|null;kind:'assignment'|'publication'|'legacy'};
export function DashboardCalendarView({locale,month,today,events,personal,allowed,unavailable,partial}:{locale:Locale;month:string;today:string;events:DashboardCalendarEvent[];personal:boolean;allowed:boolean;unavailable:boolean;partial:boolean}){
 const es=locale==='es',t=(en:string,sp:string)=>es?sp:en;
 const [selected,setSelected]=useState(today.startsWith(month)?today:month+'-01');
 const date=new Date(selected+'T00:00:00Z'),items=events.filter(e=>e.day===selected);
 const monthTitle=new Intl.DateTimeFormat(locale,{month:'long',timeZone:'UTC'}).format(new Date(month+'-01T00:00:00Z'));
 const weekdays=es?['Lu','Ma','Mi','Ju','Vi','Sá','Do']:['Mo','Tu','We','Th','Fr','Sa','Su'];
 const href=(value:string)=>'/newsroom?'+new URLSearchParams({...personal?{mode:'personal'}:{},calendarMonth:value}).toString();
 const prev=shiftMonth(month,-1),next=shiftMonth(month,1);
 return <section data-dashboard-calendar className="ct-dashboard-lower-card min-w-0 overflow-hidden rounded-xl border border-border/70 bg-surface">
  <div className="ct-calendar-layout">
   <div className="ct-calendar-sidebar flex min-w-0 flex-col">
    <div className="flex items-center justify-between gap-1 p-3"><h2 className="ct-widget-heading text-sm font-semibold">{t('Calendar','Calendario')}</h2>{allowed&&<WidgetArrow href={'/newsroom/schedule?month='+month} label={t('Open editorial calendar','Abrir calendario editorial')}/>}</div>
    <div className="flex min-h-0 flex-1 flex-col justify-end px-3 pb-3"><p className="text-xs text-muted-foreground">{month.slice(0,4)}</p><p className="mt-2 text-base font-bold leading-tight text-deep capitalize">{new Intl.DateTimeFormat(locale,{weekday:'long',timeZone:'UTC'}).format(date)}</p><p className="text-sm font-semibold capitalize text-foreground">{new Intl.DateTimeFormat(locale,{month:'long',day:'numeric',timeZone:'UTC'}).format(date)}</p></div>
    <div className="ct-calendar-agenda min-h-[85px] bg-deep px-3 py-3 text-white">
     {items.length?<div className="max-h-[94px] space-y-2 overflow-auto">{items.map(e=><div key={e.id}><p className="text-xs font-bold tabular-nums">{new Intl.DateTimeFormat(locale,{timeZone:'America/Bogota',hour:'numeric',minute:'2-digit'}).format(new Date(e.time))}</p>{e.href?<Link href={e.href} className="line-clamp-2 text-[11px] leading-snug hover:underline">{e.headline}</Link>:<p data-review-sample className="line-clamp-2 text-[11px] leading-snug">{e.headline}</p>}</div>)}</div>:<><CalendarDays size={16} aria-hidden/><p className="mt-2 text-[11px]">{unavailable?t('Schedule unavailable','Calendario no disponible'):partial?t('No loaded events','Sin eventos cargados'):t('No events on this day','Sin eventos este día')}</p></>}
    </div>
   </div>
   <div className="min-w-0 p-3">
    <div className="mb-3 flex items-center justify-between gap-1"><span className="text-xs font-semibold capitalize text-foreground">{monthTitle}</span><div className="flex items-center gap-1">{calendarMonth(prev)&&<Link href={href(prev)} scroll={false} className="rounded-md p-1 hover:bg-surface-muted" aria-label={t('Previous month','Mes anterior')}><ChevronLeft size={15}/></Link>}{calendarMonth(next)&&<Link href={href(next)} scroll={false} className="rounded-md p-1 hover:bg-surface-muted" aria-label={t('Next month','Mes siguiente')}><ChevronRight size={15}/></Link>}</div></div>
    <div className="grid grid-cols-7 gap-y-1 text-center">{weekdays.map(d=><span key={d} className="text-[10px] font-semibold text-muted-foreground">{d}</span>)}{monthCells(month).map((day,i)=>day?<button key={day} type="button" onClick={()=>setSelected(day)} aria-pressed={day===selected} aria-label={day+' · '+events.filter(e=>e.day===day).length+' '+t('events','eventos')} className={'ct-calendar-day relative mx-auto flex aspect-square w-full max-w-[30px] flex-col items-center justify-center rounded-[7px] text-[11px] tabular-nums focus-visible:ring-2 focus-visible:ring-ring '+(day===selected?'bg-deep text-white':day===today?'font-bold text-deep ring-1 ring-deep':'text-foreground hover:bg-surface-muted')}><span>{Number(day.slice(-2))}</span>{events.some(e=>e.day===day)&&<span aria-hidden className={'absolute bottom-0.5 h-1 w-1 rounded-full '+(day===selected?'bg-white':'bg-deep')}/>}</button>:<span key={'empty-'+i} aria-hidden/>)}</div>
   </div>
  </div>
 </section>;
}
