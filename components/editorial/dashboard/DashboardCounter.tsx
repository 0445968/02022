'use client';
import {useEffect,useId,useRef,useState} from 'react';
import {Upload,RotateCcw} from 'lucide-react';

type Sample={day:string;value:number};
const valid=(s:unknown):s is Sample=>!!s&&typeof s==='object'&&typeof (s as Sample).day==='string'&&/^\d{4}-\d{2}-\d{2}$/.test((s as Sample).day)&&Number.isSafeInteger((s as Sample).value)&&(s as Sample).value>=0;
export function DashboardCounter({id,scope,label,value,locale,icon,tone,customizable=false,acquisition=null}:{id:string;scope:string;label:string;value:number|null;locale:'en'|'es';icon:React.ReactNode;tone:string;customizable?:boolean;acquisition?:{newCount:number;total:number}|null}){
 const es=locale==='es',t=(a:string,b:string)=>es?b:a;
 const iconKey='ct-counter-png-v1:'+scope.split(':')[0]+':'+id;
 const historyKey='ct-counter-history-v1:'+scope+':'+id;
 const [custom,setCustom]=useState<string|null>(null),[baseline,setBaseline]=useState<Sample|null>(null),[error,setError]=useState('');
 const file=useRef<HTMLInputElement>(null),request=useRef(0),inputId=useId();
 useEffect(()=>{let alive=true;const timer=setTimeout(()=>{if(!alive)return;
  try{const stored=localStorage.getItem(iconKey);setCustom(stored?.startsWith('data:image/png;base64,')&&stored.length<=150000?stored:null);}catch{setCustom(null);}
  try{const raw:unknown=JSON.parse(localStorage.getItem(historyKey)??'[]'),samples=Array.isArray(raw)?raw.filter(valid):[];
   const parts=new Intl.DateTimeFormat('en-CA',{timeZone:'America/Bogota',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date());
   const today=['year','month','day'].map(k=>parts.find(p=>p.type===k)?.value??'').join('-');
   const previous=samples.filter(x=>x.day<today).sort((a,b)=>b.day.localeCompare(a.day))[0]??null;
   setBaseline(previous);
   if(value!==null&&Number.isSafeInteger(value)&&value>=0)localStorage.setItem(historyKey,JSON.stringify([...samples.filter(x=>x.day<today).slice(-90),{day:today,value}]));
  }catch{setBaseline(null);}
 },0);return()=>{alive=false;clearTimeout(timer);request.current++;};},[iconKey,historyKey,value]);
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
 return <div data-dashboard-counter={id} className="group min-w-0 rounded-xl border border-border/70 bg-white px-3 py-2.5">
  <div className="flex items-center justify-between gap-2"><span className={'flex h-9 w-9 shrink-0 items-center justify-center rounded-xl '+(custom?'bg-white':tone)}>{custom?<img src={custom} alt="" className="h-9 w-9 object-contain"/>:icon}</span><span data-counter-value className="text-2xl font-bold tabular-nums text-deep">{value===null?'—':new Intl.NumberFormat(locale).format(value)}</span></div>
  <p className="mt-1.5 text-xs font-medium leading-tight text-foreground">{label}</p>
  <p className="mt-1 text-[10px] leading-tight text-muted-foreground">{monthShare!==null&&acquisition?<><span className="font-semibold text-emerald-700 tabular-nums">{new Intl.NumberFormat(locale,{maximumFractionDigits:1}).format(monthShare)}%</span> {t('new this month','nuevos este mes')} ({acquisition.newCount})</>:delta!==null&&baseline?<><span className="font-semibold tabular-nums">{fmt.format(delta)}%</span> {t('vs recorded','vs. registro')} {baseline.day}</>:baseline&&value!==null&&baseline.value===0?t('No percentage from zero baseline','Sin porcentaje desde cero'):t('Comparison unavailable','Comparación no disponible')}</p>
  {customizable&&<div className="mt-1 flex items-center gap-1"><input ref={file} id={inputId} type="file" accept="image/png" className="sr-only" tabIndex={-1} onChange={e=>void upload(e.target.files?.[0])}/><button type="button" aria-label={t('Upload PNG for ','Subir PNG para ')+label} title={t('Upload PNG','Subir PNG')} onClick={()=>file.current?.click()} className="inline-flex items-center gap-1 rounded-md p-1 text-[10px] text-muted-foreground hover:text-primary focus-visible:ring-2 focus-visible:ring-ring"><Upload size={12}/>{t('Icon','Icono')}</button>{custom&&<button type="button" aria-label={t('Reset icon for ','Restablecer icono para ')+label} onClick={()=>{request.current++;try{localStorage.removeItem(iconKey);setCustom(null);}catch{setError(t('Unable to reset icon','No se pudo restablecer el icono'));}}} className="rounded-md p-1 text-muted-foreground hover:text-primary"><RotateCcw size={12}/></button>}</div>}
  {error&&<p role="alert" className="text-[10px] text-breaking">{error}</p>}
 </div>;
}
