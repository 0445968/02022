'use client';
import {NewsroomToolbarActions} from '@/components/editorial/newsroom-page-toolbar';
import Link from 'next/link';
import type {PollBypassCommand} from '@/lib/permissions/poll-review-tools';
import type {PlacementKind} from '@/lib/permissions/poll-placement-contract';
import {useState,useRef,useEffect} from 'react';
import type {Locale} from '@/types';
import type {StaffPoll,StaffPollPage,PollCopy,PollAction,PollCommand} from '@/lib/permissions/polls-contract';
const input='mt-1 block w-full rounded-xl border border-border bg-white px-3 py-2 text-sm';
const button='rounded-xl border border-border bg-white px-3 py-2 text-sm font-medium hover:bg-surface-muted disabled:opacity-50';
const labels={draft:['Draft','Borrador'],in_review:['In review','En revisión'],approved:['Approved','Aprobada'],published:['Published','Publicada'],retired:['Retired','Retirada']};
function PollForm({poll,locale,disabled,send}:{poll?:StaffPoll;locale:Locale;disabled:boolean;send:(c:PollCommand)=>Promise<void>}){
 const es=locale==='es';
 const [question,setQuestion]=useState(poll?.question??''),[language,setLanguage]=useState<'en'|'es'>(poll?.language??locale);
 const [options,setOptions]=useState(poll?.options??['','']),[start,setStart]=useState(poll?.opensAt.slice(0,16)??''),[end,setEnd]=useState(poll?.closesAt.slice(0,16)??''),[cap,setCap]=useState(poll?.cap??1000);
 const [error,setError]=useState('');
 function submit(){
  const opens=new Date(start+':00Z'),closes=new Date(end+':00Z');
  if(!Number.isFinite(opens.getTime())||!Number.isFinite(closes.getTime())||opens.toISOString().slice(0,16)!==start||closes.toISOString().slice(0,16)!==end||closes<=opens||closes.getTime()<=Date.now()||options.some(o=>!o.trim())||new Set(options.map(o=>o.trim().toLowerCase())).size!==options.length){setError(es?'Revise las fechas UTC y las opciones únicas.':'Check UTC dates and unique options.');return;}
  const copy:PollCopy={language,question,options:options.map(o=>o.trim()),opensAt:opens.toISOString(),closesAt:closes.toISOString(),cap};
  setError('');void send({action:poll?'save':'create',id:poll?.id??null,version:poll?.version??null,copy});
 }
 return <form className="space-y-3" onSubmit={e=>{e.preventDefault();submit();}}>
  <label className="block text-sm">{es?'Pregunta':'Question'}<input className={input} value={question} minLength={3} maxLength={240} required disabled={disabled} onChange={e=>setQuestion(e.target.value)}/></label>
  <label className="block text-sm">{es?'Idioma del contenido':'Content language'}<select className={input} value={language} disabled={disabled} onChange={e=>setLanguage(e.target.value==='es'?'es':'en')}><option value="en">English</option><option value="es">Español</option></select></label>
  <fieldset className="space-y-2"><legend className="text-sm">{es?'Opciones (2–8)':'Options (2–8)'}</legend>{options.map((o,i)=><div key={i} className="flex gap-2"><input aria-label={(es?'Opción ':'Option ')+(i+1)} className={input} value={o} maxLength={120} required disabled={disabled} onChange={e=>setOptions(v=>v.map((x,n)=>n===i?e.target.value:x))}/>{options.length>2&&<button type="button" className={button} disabled={disabled} onClick={()=>setOptions(v=>v.filter((_,n)=>n!==i))}>{es?'Quitar':'Remove'}</button>}</div>)}
  {options.length<8&&<button type="button" className={button} disabled={disabled} onClick={()=>setOptions(v=>[...v,''])}>{es?'Añadir opción':'Add option'}</button>}</fieldset>
  <div className="grid gap-3 md:grid-cols-2"><label className="text-sm">{es?'Apertura UTC':'Opens UTC'}<input className={input} type="datetime-local" required value={start} disabled={disabled} onChange={e=>setStart(e.target.value)}/></label><label className="text-sm">{es?'Cierre UTC':'Closes UTC'}<input className={input} type="datetime-local" required value={end} disabled={disabled} onChange={e=>setEnd(e.target.value)}/></label></div>
  <label className="block text-sm">{es?'Límite de respuestas':'Response cap'}<input type="number" className={input} min={5} max={100000} required value={cap} disabled={disabled} onChange={e=>setCap(Number(e.target.value))}/></label>
  {error&&<p role="alert" className="text-sm text-breaking">{error}</p>}
  <button type="submit" disabled={disabled} className={button}>{poll?(es?'Guardar borrador':'Save draft'):(es?'Crear borrador':'Create draft')}</button>
 </form>;
}
export function PollManager({data,locale,initialNow,translationsEnabled=false,placementsEnabled=false,placementContext=null,reviewView=false,filteredReview=false,bypassIds=[],page=0}:{data:StaffPollPage;reviewView?:boolean;filteredReview?:boolean;bypassIds?:string[];page?:number;locale:Locale;initialNow:number;translationsEnabled?:boolean;placementsEnabled?:boolean;placementContext?:{kind:PlacementKind;target:string}|null}){
 const es=locale==='es',lang=es?1:0;
 const [busy,setBusy]=useState(false),[locked,setLocked]=useState(false),[error,setError]=useState(''),[editing,setEditing]=useState<string|null>(null),[creating,setCreating]=useState(false);
 const inFlight=useRef(false);
 async function send(c:PollCommand|PollBypassCommand){
  if(inFlight.current||locked)return;
  if(['publish','publish_without_review','close','retire','release_results'].includes(c.action)&&!window.confirm(es?'¿Confirmar esta acción editorial?':'Confirm this editorial action?'))return;
  inFlight.current=true;setBusy(true);setError('');
  try{
   const response=await fetch('/api/newsroom/polls',{method:'POST',cache:'no-store',headers:{'Content-Type':'application/json'},body:JSON.stringify(c)});
   if(!response.ok){setLocked(response.status!==422);setError(response.status===422?(es?'Datos o resultados insuficientes.':'Invalid data or insufficient responses.'):(es?'No se confirmó el cambio. Actualice antes de continuar.':'Change not confirmed. Refresh before continuing.'));return;}
   const result=await response.json();if(!result||typeof result.id!=='string'||c.id&&result.id!==c.id)throw Error();
   window.location.reload();
  }catch{setLocked(true);setError(es?'Resultado incierto. Actualice la página.':'Uncertain result. Refresh the page.');}
  finally{inFlight.current=false;setBusy(false);}
 }
 const [now,setNow]=useState(initialNow);
 useEffect(()=>{const timer=window.setInterval(()=>setNow(Date.now()),1000);return()=>window.clearInterval(timer);},[]);
 const [bypass,setBypass]=useState<string|null>(null),[reason,setReason]=useState('');
 const disabled=busy||locked;
 const [query,setQuery]=useState(''),[filter,setFilter]=useState('all');
 const reviewRows=data.items.filter(p=>p.status==='in_review'),rows=reviewView?reviewRows:data.items;
 const visible=rows.filter(p=>(filter==='all'||p.status===filter)&&[p.question,...p.options].join(' ').toLocaleLowerCase(locale).includes(query.trim().toLocaleLowerCase(locale)));
 const tone:Record<StaffPoll['status'],string>={draft:'bg-surface-muted text-deep',in_review:'bg-amber-50 text-amber-900',approved:'bg-blue-50 text-blue-800',published:'bg-emerald-50 text-emerald-800',retired:'bg-surface-muted text-muted-foreground'};
 const href=(review:boolean)=>'/newsroom/polls?'+new URLSearchParams({page:String(review===reviewView?page:0),...(review?{view:'review'}:{}),...(placementContext??{})}).toString();
 const act=(p:StaffPoll,action:PollAction,label:string)=><button type="button" className={button} disabled={disabled} onClick={()=>void send({action,id:p.id,version:p.version,copy:null})}>{label}</button>;
 return <div className="space-y-3">
  {error&&<p role="alert" className="text-sm text-breaking">{error}</p>}
  <NewsroomToolbarActions><div className="mt-2 flex flex-wrap items-center gap-2"><nav className="flex gap-1" aria-label={es?'Vista de encuestas':'Poll view'}><Link href={href(false)} aria-current={!reviewView?'page':undefined} className={button+(!reviewView?' bg-surface-muted ring-1 ring-primary':'')}>{es?'Todas las encuestas':'All polls'}</Link><Link href={href(true)} aria-current={reviewView?'page':undefined} className={button+(reviewView?' bg-surface-muted ring-1 ring-primary':'')}>{es?'Solicitudes de revisión':'Review requests'} · {reviewRows.length}</Link></nav>{data.canEdit&&<button type="button" disabled={disabled} className={button+" mt-2"} onClick={()=>setCreating(x=>!x)}>{es?'Nueva encuesta':'New poll'}</button>}</div></NewsroomToolbarActions>
  {creating&&<section className="rounded-xl border border-border bg-white p-4"><PollForm locale={locale} disabled={disabled} send={send}/></section>}
  {reviewView&&!filteredReview&&<p className="rounded-xl border border-border bg-amber-50 p-3 text-xs text-amber-950">{es?'Solicitudes en esta página de resultados. Use la paginación para consultar otras páginas. La aprobación ordinaria requiere otro revisor autorizado.':'Requests on this results page. Use pagination to check other pages. Ordinary approval requires another authorized reviewer.'}</p>}
  <div className="flex flex-wrap items-center gap-2"><input type="search" aria-label={es?'Buscar en esta página':'Search current page'} placeholder={es?'Buscar encuestas…':'Search polls…'} value={query} onChange={event=>setQuery(event.target.value)} className="min-w-0 flex-1 rounded-lg border border-border bg-white px-3 py-2 text-sm"/>{!reviewView&&<select aria-label={es?'Estado':'Status'} value={filter} onChange={event=>setFilter(event.target.value)} className="rounded-lg border border-border bg-white px-3 py-2 text-xs"><option value="all">{es?'Todos los estados':'All statuses'}</option>{Object.entries(labels).map(([key,names])=><option key={key} value={key}>{names[lang]}</option>)}</select>}<span className="text-xs text-muted-foreground">{visible.length}/{rows.length} {es?'en esta página':'on this page'}</span></div>
  {!visible.length&&<p className="text-sm text-muted-foreground">{es?'No hay encuestas con esta vista en esta página.':'No polls match this view on this page.'}</p>}
  {visible.map(p=><article id={'poll-'+p.id} key={p.id} className="space-y-3 rounded-xl border border-border bg-white p-4">
   <div className="flex flex-wrap items-center justify-between gap-2"><h2 className="font-headline text-base font-semibold text-deep break-words">{p.question}</h2><span className="inline-flex items-center gap-2 text-xs text-muted-foreground"><span className={'rounded-md px-2 py-1 font-medium '+tone[p.status]}>{labels[p.status][lang]}</span>{p.language.toUpperCase()} · v{p.version}</span></div>
   <p className="text-xs text-muted-foreground">UTC: {new Date(p.opensAt).toISOString()} — {new Date(p.closesAt).toISOString()} · {es?'Límite':'Cap'} {p.cap}{p.closedAt?' · '+(es?'Cerrada':'Closed'):''}</p>
   <ol className="space-y-2 text-sm">{p.options.map((o,i)=>{const total=p.counts?.reduce((sum,n)=>sum+n,0)??0,percent=p.counts&&total>0?p.counts[i]/total*100:0;return <li key={i} className="space-y-1"><div className="flex justify-between gap-3"><span className="break-words">{i+1}. {o}</span>{p.counts&&<span className="shrink-0 text-xs tabular-nums text-muted-foreground">{p.counts[i]} {es?'votos':'votes'} · {percent.toFixed(1)}%</span>}</div>{p.counts&&<div className="h-1.5 overflow-hidden rounded-full bg-surface-muted" aria-hidden><div className="h-full rounded-full bg-primary" style={{width:percent+'%'}}/></div>}</li>;})}</ol>
   {p.resultsReleased&&<p className="text-xs text-muted-foreground">{es?'Resultados autorizados para publicación (mínimo cinco respuestas).':'Results authorized for public release (minimum five responses).'}</p>}
   <div className="flex flex-wrap gap-2">
    {translationsEnabled&&p.status==='published'&&<Link className={button} href={'/newsroom/polls/'+p.id+'/translation'}>{es?'Traducción':'Translation'}</Link>}
    {placementsEnabled&&<Link className={button} href={'/newsroom/polls/'+p.id+'/placements'+(placementContext?'?'+new URLSearchParams(placementContext).toString():'')}>{es?'Ubicaciones':'Placements'}</Link>}
    {data.canEdit&&p.status==='draft'&&<><button type="button" className={button} disabled={disabled} onClick={()=>setEditing(editing===p.id?null:p.id)}>{es?'Editar':'Edit'}</button>{act(p,'submit',es?'Enviar a revisión':'Submit for review')}</>}
    {data.canEdit&&['in_review','approved'].includes(p.status)&&act(p,'withdraw',es?'Volver a borrador':'Withdraw to draft')}
    {data.canPublish&&p.status==='in_review'&&<>{p.canApprove?act(p,'approve',es?'Aprobar':'Approve'):<span className="self-center rounded-lg bg-amber-100 px-2 py-1 text-xs text-amber-900">{es?'Requiere otro revisor autorizado':'Needs another authorized reviewer'}</span>}{act(p,'return',es?'Devolver':'Return to draft')}</>}
    {bypassIds.includes(p.id)&&<button type="button" className={button+' border-amber-300 text-amber-900'} disabled={disabled} onClick={()=>{setBypass(bypass===p.id?null:p.id);setReason('');}}>{es?'Publicar sin revisión':'Publish without review'}</button>}
    {data.canPublish&&p.status==='approved'&&act(p,'publish',es?'Publicar':'Publish')}
    {data.canPublish&&p.status==='published'&&<>{!p.closedAt&&Date.parse(p.closesAt)>now&&act(p,'close',es?'Cerrar votación':'Close voting')}{act(p,'retire',es?'Retirar':'Retire')}</>}
    {data.canManageResults&&p.status==='published'&&!p.resultsReleased&&(p.closedAt||Date.parse(p.closesAt)<=now)&&act(p,'release_results',es?'Publicar resultados':'Release results')}
   </div>
   {bypass===p.id&&bypassIds.includes(p.id)&&<form className="space-y-2 rounded-xl border border-amber-300 bg-amber-50 p-3" onSubmit={e=>{e.preventDefault();if(!disabled&&reason.trim().length>=12)void send({action:'publish_without_review',id:p.id,version:p.version,reason:reason.trim()});}}><p className="text-xs text-amber-950">{es?'Excepción editorial auditada. No se registra una aprobación independiente.':'Audited editorial exception. No independent approval will be recorded.'}</p><label className="block text-sm">{es?'Motivo de la excepción':'Reason for bypass'}<textarea required minLength={12} maxLength={1000} value={reason} disabled={disabled} onChange={e=>setReason(e.target.value)} className={input}/></label><button type="submit" disabled={disabled||reason.trim().length<12} className={button}>{es?'Confirmar publicación':'Confirm publication'}</button></form>}
   {editing===p.id&&data.canEdit&&p.status==='draft'&&<PollForm poll={p} locale={locale} disabled={disabled} send={send}/>}
  </article>)}
 </div>;
}
