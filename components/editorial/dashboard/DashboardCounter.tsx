'use client';
import {useEffect,useId,useRef,useState} from 'react';
import {Upload,RotateCcw} from '@/components/icons/solar-icons';
import {COUNTER_ARTWORK} from './counter-artwork';

type Sample={day:string;value:number};
const valid=(s:unknown):s is Sample=>!!s&&typeof s==='object'&&typeof (s as Sample).day==='string'&&/^\d{4}-\d{2}-\d{2}$/.test((s as Sample).day)&&Number.isSafeInteger((s as Sample).value)&&(s as Sample).value>=0;
export function DashboardCounter({id,scope,label,value,locale,icon,tone,customizable=false,acquisition=null,demo=false}:{id:string;scope:string;label:string;value:number|null;locale:'en'|'es';icon:React.ReactNode;tone:string;customizable?:boolean;demo?:boolean;acquisition?:{newCount:number;total:number}|null}){
 const es=locale==='es',t=(a:string,b:string)=>es?b:a;
 const iconKey='ct-counter-png-v1:'+scope.split(':')[0]+':'+id;
 const historyKey='ct-counter-history-v1:'+scope+':'+id;
 const [custom,setCustom]=useState<string|null>(null),[baseline,setBaseline]=useState<Sample|null>(null),[error,setError]=useState('');
 const file=useRef<HTMLInputElement>(null),request=useRef(0),inputId=useId();
 useEffect(()=>{let alive=true;const timer=setTimeout(()=>{if(!alive)return;
  try{const stored=localStorage.getItem(iconKey);setCustom(stored?.startsWith('data:image/png;base64,')&&stored.length<=150000?stored:null);}catch{setCustom(null);}
  if(demo){setBaseline(null);return;}
  try{const raw:unknown=JSON.parse(localStorage.getItem(historyKey)??'[]'),samples=Array.isArray(raw)?raw.filter(valid):[];
   const parts=new Intl.DateTimeFormat('en-CA',{timeZone:'America/Bogota',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date());
   const today=['year','month','day'].map(k=>parts.find(p=>p.type===k)?.value??'').join('-');
   const previous=samples.filter(x=>x.day<today).sort((a,b)=>b.day.localeCompare(a.day))[0]??null;
   setBaseline(previous);
   if(value!==null&&Number.isSafeInteger(value)&&value>=0)localStorage.setItem(historyKey,JSON.stringify([...samples.filter(x=>x.day<today).slice(-90),{day:today,value}]));
  }catch{setBaseline(null);}
 },0);return()=>{alive=false;clearTimeout(timer);request.current++;};},[iconKey,historyKey,value,demo]);
 async function upload(f:File|undefined){
  if(!f)return;const ticket=++request.current;setError('');
  try{if(f.type!=='image/png'||f.size>2*1024*1024)throw Error();
   const header=new Uint8Array(await f.slice(0,24).arrayBuffer());
   if(header.length!==24||[137,80,78,71,13,10,26,10].some((v,i)=>header[i]!==v))throw Error();
   const view=new DataView(header.buffer),w=view.getUint32(16),h=view.getUint32(20);
   if(!w||!h||w>2048||h>2048)throw Error();
   const bitmap=await createImageBitmap(f);
   let url:string;
   try{const canvas=document.createElement('canvas');canvas.width=96;canvas.height=96;const ctx=canvas.getContext('2d');if(!ctx)throw Error();const ratio=Math.min(96/bitmap.width,96/bitmap.height);const width=bitmap.width*ratio,height=bitmap.height*ratio;ctx.drawImage(bitmap,(96-width)/2,(96-height)/2,width,height);url=canvas.toDataURL('image/png');}finally{bitmap.close();}
   if(ticket!==request.current)return;if(url.length>150000)throw Error();localStorage.setItem(iconKey,url);setCustom(url);
  }catch{if(ticket===request.current)setError(t('Use a valid PNG, up to 2 MB and 2048 px. Browser storage must be available.','Use un PNG válido, hasta 2 MB y 2048 px. El almacenamiento del navegador debe estar disponible.'));}
  finally{if(file.current)file.current.value='';}
 }
 const delta=value!==null&&baseline&&baseline.value>0?100*(value-baseline.value)/baseline.value:null;
 const fmt=new Intl.NumberFormat(locale,{maximumFractionDigits:1,signDisplay:'always'});
 const monthShare=acquisition&&acquisition.total>0?100*acquisition.newCount/acquisition.total:null;
 const artwork=custom??COUNTER_ARTWORK[id];
 return <div data-dashboard-counter={id} className="group relative flex min-h-[88px] min-w-0 flex-col overflow-hidden rounded-xl border border-border/70 bg-white py-2.5 pl-4 pr-0">
  <div className="relative z-10 flex min-w-0 flex-1 flex-col items-start">
   <p data-counter-label className="text-xs font-semibold leading-snug text-foreground">{label}</p>
   <p data-counter-comparison className="mt-0.5 pr-5 text-[10px] leading-snug text-muted-foreground">{demo?<span data-review-sample>{t('+12.4%','+12,4%')}</span>:monthShare!==null&&acquisition?<><span className="font-semibold text-emerald-700 tabular-nums">{new Intl.NumberFormat(locale,{maximumFractionDigits:1}).format(monthShare)}%</span> {t('new this month','nuevos este mes')} ({acquisition.newCount})</>:delta!==null&&baseline?<><span className="font-semibold tabular-nums">{fmt.format(delta)}%</span> {t('vs recorded','vs. registro')} {baseline.day}</>:baseline&&value!==null&&baseline.value===0?t('No percentage from zero baseline','Sin porcentaje desde cero'):t('Comparison unavailable','Comparación no disponible')}</p>
     <span data-counter-value className="mt-auto max-w-full pt-1.5 pr-8 text-2xl font-bold leading-none tabular-nums text-deep break-words [overflow-wrap:anywhere]">{value===null?'—':new Intl.NumberFormat(locale).format(value)}</span>
  </div>
  <div data-counter-artwork-frame className="pointer-events-none absolute bottom-[-3px] right-[-3px] flex h-[58px] w-[58px] items-center justify-center" aria-hidden>{artwork?<img data-counter-artwork={custom?'custom':'default'} src={artwork} alt="" width={80} height={80} className="h-full w-full object-contain"/>:<span className={'flex h-12 w-12 max-w-full items-center justify-center rounded-xl '+tone}>{icon}</span>}</div>
  {customizable&&<div className="absolute right-1.5 top-1.5 z-20 flex items-center gap-0.5 rounded-md bg-white/95 p-0.5 opacity-100 transition-opacity [@media(hover:hover)]:opacity-0 group-hover:opacity-100 group-focus-within:opacity-100"><input ref={file} id={inputId} type="file" accept="image/png" className="sr-only" tabIndex={-1} onChange={e=>void upload(e.target.files?.[0])}/><button type="button" aria-label={t('Upload PNG for ','Subir PNG para ')+label} title={t('Upload PNG','Subir PNG')} onClick={()=>file.current?.click()} className="inline-flex items-center gap-1 rounded-md p-1 text-[10px] text-muted-foreground hover:text-primary focus-visible:ring-2 focus-visible:ring-ring"><Upload size={13}/></button>{custom&&<button type="button" aria-label={t('Reset icon for ','Restablecer icono para ')+label} onClick={()=>{request.current++;try{localStorage.removeItem(iconKey);setCustom(null);}catch{setError(t('Unable to reset icon','No se pudo restablecer el icono'));}}} className="rounded-md p-1 text-muted-foreground hover:text-primary"><RotateCcw size={12}/></button>}</div>}
  {error&&<p role="alert" className="relative z-10 mt-1 text-[10px] text-breaking">{error}</p>}
 </div>;
}
