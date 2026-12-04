'use client';
import {useState} from 'react';
import {CalendarDays,LayoutGrid} from 'lucide-react';
import type {DailyUsagePoint} from '@/lib/permissions/dashboard-history-contract';

export function DailyDotChart({points,locale,unit,format}:{points:DailyUsagePoint[];locale:'en'|'es';unit:string;format?:(v:number)=>string}){
 const es=locale==='es',fmt=format??((n:number)=>new Intl.NumberFormat(locale).format(n));
 const displayed=points.slice(-14),known=displayed.filter((p):p is {day:string;value:number}=>p.value!==null);
 const peak=Math.max(1,...known.map(p=>p.value));
 const last=displayed.at(-1),average=known.length?known.reduce((sum,p)=>sum+p.value,0)/known.length:null;
 return <div className="rounded-xl bg-[#202124] p-3 text-white">
  <div className="mb-2 flex flex-wrap items-center justify-between gap-1 text-[10px] text-white/65"><span>{es?'Últimos 14 días':'Last 14 days'} · {unit}</span><span>{es?'Máximo':'Peak'} {known.length?fmt(peak===1&&known.every(p=>p.value===0)?0:peak):'—'}</span></div>
  {displayed.length?<div className="grid gap-1" style={{gridTemplateColumns:'repeat('+displayed.length+', minmax(0,1fr))'}} role="img" aria-label={(es?'Uso diario. ':'Daily usage. ')+displayed.map(p=>p.day+': '+(p.value===null?(es?'sin dato':'unavailable'):fmt(p.value))).join('; ')}>
    {displayed.map(p=><div key={p.day} className="min-w-0" title={p.day+' · '+(p.value===null?(es?'No disponible':'Unavailable'):fmt(p.value)+' '+unit)}><div className="flex flex-col items-center gap-0.5">{Array.from({length:10},(_,i)=><span key={i} aria-hidden className={'aspect-square w-full max-w-[15px] rounded-full '+(p.value===null?'border border-white/10':p.value>0&&i>=10-Math.max(1,Math.ceil(p.value/peak*10))?'bg-red-500':'bg-white/10')}/>)}</div><p aria-hidden className="mt-1 text-center text-[9px] tabular-nums text-white/70">{p.day.slice(-2)}</p></div>)}
  </div>:<p className="py-5 text-center text-xs text-white/75">{es?'Historial diario no disponible.':'Daily history unavailable.'}</p>}
  <div className="mt-3 grid grid-cols-2 gap-2 border-t border-white/10 pt-2"><div><p className="text-lg font-semibold tabular-nums">{last?.value==null?'—':fmt(last.value)}</p><p className="text-[10px] uppercase tracking-wide text-white/60">{es?'Último día':'Latest day'}</p></div><div><p className="text-lg font-semibold tabular-nums">{average===null?'—':fmt(Math.round(average))}</p><p className="text-[10px] uppercase tracking-wide text-white/60">{es?'Promedio registrado':'Recorded average'}</p></div></div>
  <details className="mt-2 text-[10px] text-white/75"><summary className="cursor-pointer">{es?'Valores diarios':'Daily values'}</summary><ul className="mt-1 divide-y divide-white/10">{displayed.map(p=><li key={p.day} className="flex justify-between gap-2 py-1"><span>{p.day}</span><span>{p.value===null?'—':fmt(p.value)}</span></li>)}</ul></details>
 </div>;
}
export function AzureUsageDots({locale,percentage,remaining,periodStart,periodEnd,reserved,limit,history=null,compact=false}:{locale:'en'|'es';percentage:number;remaining:number;periodStart:string;periodEnd:string;reserved:number;limit:number;history?:DailyUsagePoint[]|null;compact?:boolean}){
 const [mode,setMode]=useState<'monthly'|'daily'>('monthly'),es=locale==='es',t=(a:string,b:string)=>es?b:a;
 const fmt=new Intl.NumberFormat(locale,{maximumFractionDigits:1});
 const short=new Intl.DateTimeFormat(locale,{timeZone:'UTC',month:'short',day:'numeric'});
 const filled=Math.min(100,Math.max(0,Math.round(percentage)));
 const currentDay=new Date().toISOString().slice(0,10);
 const points=history??(reserved===0?Array.from({length:31},(_,i)=>new Date(Date.parse(periodStart)+i*86400000).toISOString().slice(0,10)).filter(day=>day<periodEnd.slice(0,10)&&day<=currentDay).map(day=>({day,value:0})):[]);
 if(compact){
  const displayed=points.slice(-14),peak=Math.max(1,...displayed.map(p=>p.value??0));
  const columns=27,rows=8,dotCount=columns*rows,usedDots=Math.round(Math.min(100,Math.max(0,percentage))*dotCount/100);
  return <div data-azure-compact className="min-w-0 space-y-2 text-foreground">
   <div className="flex flex-wrap items-start justify-between gap-2">
    <div><p className="text-3xl font-bold leading-none tabular-nums text-deep">{fmt.format(percentage)}<span className="ml-0.5 text-base">%</span></p><p className="mt-1 text-[10px] text-muted-foreground">{t('Monthly budget used','Presupuesto mensual usado')}</p></div>
    <div className="flex flex-col items-end gap-1.5">
     <div className="flex gap-0.5 rounded-md bg-surface-muted p-0.5" aria-label={t('Usage chart view','Vista de uso')}>{(['monthly','daily'] as const).map(v=><button key={v} type="button" aria-pressed={mode===v} onClick={()=>setMode(v)} className={'rounded px-1.5 py-0.5 text-[10px] font-medium focus-visible:ring-2 focus-visible:ring-ring '+(mode===v?'bg-surface text-foreground shadow-sm':'text-muted-foreground')}>{v==='monthly'?t('Monthly','Mensual'):t('Daily','Diario')}</button>)}</div>
     <span className="rounded-full bg-surface-muted px-2 py-1 text-[10px] font-medium tabular-nums">{fmt.format(remaining)} {t('remaining','restantes')}</span>
    </div>
   </div>
   {mode==='monthly'?<svg data-azure-monthly-grid className="ct-azure-monthly-grid" viewBox={`0 0 ${columns*12} ${rows*12}`} role="img" aria-label={fmt.format(reserved)+' / '+fmt.format(limit)+' '+t('reserved characters','caracteres reservados')}>{Array.from({length:dotCount},(_,i)=><circle key={i} data-azure-dot={i<usedDots?'used':'unused'} aria-hidden="true" cx={(i%columns)*12+6} cy={Math.floor(i/columns)*12+6} r={3.25} className={i<usedDots?'ct-azure-dot-used':'ct-azure-dot-unused'}/>)}</svg>:displayed.length?<svg className="ct-azure-daily-grid" style={{maxWidth:displayed.length*12}} viewBox={`0 0 ${displayed.length*12} 132`} role="img" aria-label={t('Daily usage. ','Uso diario. ')+displayed.map(p=>p.day+': '+(p.value===null?t('unavailable','sin dato'):fmt.format(p.value))).join('; ')}>{displayed.map((p,col)=><g key={p.day}><title>{p.day+' · '+(p.value===null?'—':fmt.format(p.value))}</title>{Array.from({length:10},(_,i)=><circle key={i} aria-hidden="true" cx={col*12+6} cy={i*12+6} r={3.25} className={p.value===null?'ct-azure-dot-missing':p.value>0&&i>=10-Math.ceil(p.value/peak*10)?'ct-azure-dot-used':'ct-azure-dot-unused'}/>)}<text x={col*12+6} y={130} textAnchor="middle" fontSize={7} className="ct-azure-daily-label">{p.day.slice(-2)}</text></g>)}</svg>:<p className="py-2 text-xs text-muted-foreground">{t('Daily history unavailable.','Historial diario no disponible.')}</p>}
   <div className="flex flex-wrap justify-between gap-1 border-t border-border/60 pt-1.5 text-[10px] text-muted-foreground"><span>{short.format(new Date(periodStart))}</span><span>{t('Resets','Reinicio')} {short.format(new Date(periodEnd))} UTC</span></div>
   <p className="sr-only">{t('Application character reservations, not Azure billed usage.','Reservas de caracteres de la aplicación, no facturación de Azure.')}</p>
  </div>;
 }
 return <div className="min-w-0 space-y-2">
  <div className="flex justify-end gap-1" aria-label={t('Usage chart view','Vista de uso')}>{(['monthly','daily'] as const).map(v=><button key={v} type="button" aria-pressed={mode===v} onClick={()=>setMode(v)} className={'inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-medium '+(mode===v?'border-deep text-deep':'border-border text-muted-foreground hover:bg-surface-muted')}>{v==='monthly'?<LayoutGrid size={12}/>:<CalendarDays size={12}/>} {v==='monthly'?t('Monthly','Mensual'):t('Daily','Diario')}</button>)}</div>
  {mode==='monthly'?<div className="rounded-xl bg-[#410c1d] p-3 text-[#ffd0c9]">
   <div className="flex flex-wrap items-start justify-between gap-2"><div><p className="text-4xl font-bold leading-none tabular-nums">{fmt.format(percentage)}<span className="ml-0.5 text-lg">%</span></p><p className="mt-1 text-[10px] uppercase tracking-wide text-[#ffd0c9]/75">{t('Monthly budget used','Presupuesto mensual usado')}</p></div><div className="rounded-lg bg-[#ffb3a7] px-2 py-1.5 text-right text-[#410c1d]"><p className="text-[10px] font-semibold uppercase">{t('Remaining','Restantes')}</p><p className="text-sm font-bold tabular-nums">{fmt.format(remaining)}</p></div></div>
   <div className="mt-3 grid grid-cols-10 gap-1 sm:grid-cols-20" style={{gridTemplateColumns:'repeat(20,minmax(0,1fr))'}} role="img" aria-label={fmt.format(reserved)+' / '+fmt.format(limit)+' '+t('reserved characters','caracteres reservados')}>{Array.from({length:100},(_,i)=><span key={i} aria-hidden className={'aspect-square w-full rounded-full '+(i<filled?'bg-[#ffb3a7]':'bg-[#74172b]')}/>)}</div>
   <div className="mt-2 flex flex-wrap justify-between gap-2 text-[10px] uppercase tracking-wide"><span>{short.format(new Date(periodStart))}</span><span>{t('Resets','Reinicio')} {short.format(new Date(periodEnd))} UTC</span></div>
  </div>:<><DailyDotChart points={points} locale={locale} unit={t('characters reserved','caracteres reservados')}/><p className="text-[10px] text-muted-foreground">{t('Daily UTC application reservations, not storage bytes or Azure billed usage.','Reservas diarias UTC de la aplicación, no almacenamiento ni facturación de Azure.')}</p></>}
 </div>;
}
