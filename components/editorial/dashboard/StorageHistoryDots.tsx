'use client';
import {useEffect,useState} from 'react';
import {DailyDotChart} from './AzureUsageDots';
import {parseDailyUsage,type DailyUsagePoint} from '@/lib/permissions/dashboard-history-contract';
export function StorageHistoryDots({scope,bytes,locale}:{scope:string;bytes:number;locale:'en'|'es'}){
 const [points,setPoints]=useState<DailyUsagePoint[]>([]),[open,setOpen]=useState(false);
 const es=locale==='es',t=(a:string,b:string)=>es?b:a;
 useEffect(()=>{const timer=setTimeout(()=>{try{
  const key='ct-library-size-history-v1:'+scope,today=new Date().toISOString().slice(0,10);
  const prior=parseDailyUsage(JSON.parse(localStorage.getItem(key)??'[]'))??[];
  const days=Array.from({length:14},(_,i)=>new Date(Date.parse(today+'T00:00:00Z')-(13-i)*86400000).toISOString().slice(0,10));
  const next=days.map(day=>({day,value:day===today?bytes:prior.find(p=>p.day===day)?.value??null}));
  setPoints(next);localStorage.setItem(key,JSON.stringify(next));
 }catch{setPoints([]);}},0);return()=>clearTimeout(timer);},[scope,bytes]);
 return <div className="space-y-2"><button type="button" onClick={()=>setOpen(v=>!v)} aria-expanded={open} className="rounded-lg border border-border px-2 py-1 text-xs font-medium text-deep hover:bg-surface-muted">{open?t('Hide daily storage','Ocultar almacenamiento diario'):t('Daily storage history','Historial diario de almacenamiento')}</button>
 {open&&<><DailyDotChart points={points} locale={locale} unit="MiB" format={n=>new Intl.NumberFormat(locale,{maximumFractionDigits:2}).format(n/1048576)}/><p className="text-[10px] text-muted-foreground">{t('Known object size snapshots recorded when this browser opens the dashboard. Missing days are not zero. This is total stored size, not uploads or provider billing.','Tamaños conocidos registrados al abrir el panel en este navegador. Los días sin datos no son cero. Es tamaño total almacenado, no cargas ni facturación.')}</p></>}
 </div>;
}
