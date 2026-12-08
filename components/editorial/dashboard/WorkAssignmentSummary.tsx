import Link from 'next/link';
import {WidgetScrollArea} from './WidgetScrollArea';
import {WidgetArrow} from './WidgetArrow';
import {readWorkOverview,readWorkAssignments,readRenderWorkAssignmentPage,workOverviewEnabled,workAssignmentModes} from '@/lib/services/work-assignments';
import {ASSIGNMENT_WORK_STATUSES,ASSIGNMENT_PRIORITIES,type WorkOverview} from '@/lib/permissions/standalone-assignment-contract';

import {WorkDeadlineList} from '@/components/editorial/WorkDeadlineList';
export async function WorkAssignmentSummary({locale,mode,compact=false,demo=false}:{locale:'en'|'es';mode?:'team'|'personal';compact?:boolean;demo?:boolean}){
 const es=locale==='es';
 function priorityBars(priority:string,label:string){
  const level=({low:1,normal:2,high:3,urgent:4} as Record<string,number>)[priority]??0;
  const tone=priority==='urgent'?'var(--ct-priority-urgent,#b91c1c)':priority==='high'?'var(--ct-priority-high,#b45309)':'hsl(var(--color-deep))';
  return <span data-assignment-priority={priority} role="img" aria-label={label} title={label} className="inline-flex h-4 items-end gap-0.5">{[5,8,11,14].map((height,i)=><span key={i} aria-hidden style={{height,width:3,borderRadius:1,backgroundColor:i<level?tone:'hsl(var(--color-border))'}}/>)}</span>;
 }
 const samples=[['Verify festival interview','In progress','MR','High'],['Update weekend guide','Open','DP','Normal'],['Review library photographs','Blocked','AM','High'],
 ['Confirm ferry timetable','Open','LC','Normal'],['Interview cultural center director','In progress','SV','High'],
 ['Check coastal cleanup facts','Open','MG','Normal'],['Prepare sports roundup','In progress','IT','Normal'],
 ['Verify market vendor quotes','Open','CB','Low'],['Edit school reading feature','Open','EF','High'],
 ['Confirm recycling collection locations','Blocked','DH','Normal'],['Draft musician profile','In progress','CD','Normal'],
 ['Review weekend event listings','Open','JS','Low'],['Transcribe heritage interview','In progress','VN','High'],
 ['Check public transport map','Open','NA','Normal'],['Prepare community health brief','Open','LE','High']];
 const sampleRows=(count:number)=>samples.slice(0,count).map(([title,status,initials,priority])=><tr key={title} data-review-sample className="ct-widget-table-row"><td className="px-2 py-2 font-medium">{title}</td><td className="px-2 py-2 whitespace-nowrap">{status}</td><td className="px-2 py-2"><span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-surface-muted text-[9px]">{initials}</span></td><td className="px-2 py-2">—</td><td className="px-2 py-2">{priorityBars(priority.toLowerCase(),es?(priority==='High'?'Alta':priority==='Low'?'Baja':'Normal'):priority)}</td></tr>);
 const unavailable=<section data-widget-tall={compact?true:undefined} className="rounded-xl border border-border/70 bg-surface p-3"><h2 className="text-sm font-semibold text-deep">{es?'Asignaciones':'Assignments'}</h2><p className="mt-2 text-xs text-muted-foreground">{es?'Resumen no disponible.':'Assignment summary unavailable.'}</p></section>;
 if(!workOverviewEnabled())return compact?unavailable:null;
 const modes=await workAssignmentModes(),chosen=mode??(modes.team?'team':'personal');
 if(!modes[chosen])return compact?unavailable:null;
 let data:WorkOverview;try{data=await readWorkOverview(chosen,null,true);}catch{return compact?unavailable:<p role="alert" className="mt-3 text-xs text-muted-foreground">{es?'Resumen de asignaciones no disponible.':'Assignment summary unavailable.'}</p>;}
 const visibleRows=data.items.slice(0,15);
 const resolvedDetails=compact?await (async()=>{
  const output:(Awaited<ReturnType<typeof readWorkAssignments>>['items'][number]|null)[]=[];
  const firstPage=await readRenderWorkAssignmentPage(chosen).catch(()=>null);
  const already=new Map((firstPage?.items??[]).map(row=>[row.id,row]));
  // Keep the existing per-record authorization and bound concurrent requests.
  for(let offset=0;offset<visibleRows.length;offset+=5)output.push(...await Promise.all(visibleRows.slice(offset,offset+5).map(async row=>{try{return already.get(row.id)??(await readWorkAssignments(chosen,0,row.id)).items.find(x=>x.id===row.id)??null;}catch{return null;}})));
  return output;
 })():[];
 const labels=(es?['Nombre','Estado','Responsable','Vence','Prioridad']:['Name','Status','Assignee','Due date','Priority']);
 return <section data-widget-tall={compact?true:undefined} className="mt-3 min-w-0 rounded-xl border border-border/70 bg-surface p-3">
 <div className="flex min-h-7 flex-wrap items-center justify-between gap-2"><h2 className={compact?"ct-widget-heading text-sm font-semibold":"font-headline text-lg font-semibold text-deep"}>{compact?(es?'Asignaciones':'Assignments'):<>{es?'Asignaciones de trabajo':'Work assignments'} · {chosen==='team'?(es?'Equipo':'Team'):(es?'Personal':'Personal')}</>}</h2>{compact?<WidgetArrow href={'/newsroom/assignments?mode='+chosen} label={es?'Ver asignaciones':'View assignments'}/>:<Link className="text-xs font-medium text-primary hover:underline" href={'/newsroom/assignments?mode='+chosen}>{es?'Ver asignaciones':'View assignments'}</Link>}</div>
 {compact?<WidgetScrollArea table label={es?'Próximas asignaciones':'Upcoming assignments'}>
 {(data.items.length||demo)?<table className="ct-widget-assignment-table w-full min-w-[400px] table-fixed text-left text-[11px]"><colgroup>{[38,21,15,14,12].map((width,i)=><col key={i} style={{width:width+'%'}}/>)}</colgroup><thead className="bg-surface-muted text-muted-foreground"><tr>{labels.map(label=><th key={label} scope="col" className="whitespace-normal px-1.5 py-2 font-medium">{label}</th>)}</tr></thead><tbody>{visibleRows.map((row,i)=>{const detail=resolvedDetails[i],status=ASSIGNMENT_WORK_STATUSES.find(x=>x[0]===row.status)?.[es?2:1]??row.status,priority=ASSIGNMENT_PRIORITIES.find(x=>x[0]===row.priority)?.[es?2:1]??row.priority;return <tr key={row.id} className="ct-widget-table-row ct-widget-table-link-row"><td className="px-2 py-2"><Link data-widget-row-link href={'/newsroom/assignments?mode='+chosen+'&id='+row.id} className="ct-widget-table-link font-medium text-deep"><span className="line-clamp-2">{row.title}</span></Link></td><td className="px-2 py-2"><span className={'inline-flex whitespace-nowrap rounded-md px-1.5 py-1 font-medium '+(row.status==='in_progress'?'bg-emerald-100 text-emerald-800':row.status==='blocked'?'bg-amber-100 text-amber-800':'bg-sky-100 text-sky-800')}>{status}</span></td><td className="px-2 py-2">{detail?<div className="flex -space-x-1" aria-label={detail.assignees.map(a=>a.name).join(', ')}>{detail.assignees.slice(0,3).map(a=><span key={a.id} title={a.name} className="flex h-6 w-6 items-center justify-center rounded-full border border-white bg-surface-muted text-[9px] font-semibold text-deep">{a.name.trim().split(/\s+/).slice(0,2).map(x=>x[0]).join('').toUpperCase()}</span>)}{detail.assignees.length>3&&<span className="flex h-6 w-6 items-center justify-center rounded-full bg-surface-muted">+{detail.assignees.length-3}</span>}</div>:<span title={es?'No disponible':'Unavailable'}>—</span>}</td><td className="whitespace-nowrap px-2 py-2"><time dateTime={row.dueAt}>{new Intl.DateTimeFormat(locale,{timeZone:'America/Bogota',month:'short',day:'numeric'}).format(new Date(row.dueAt))}</time></td><td className="px-2 py-2">{priorityBars(row.priority,priority)}</td></tr>;})}{demo&&sampleRows(Math.max(0,15-visibleRows.length))}</tbody></table>:<p className="py-3 text-xs text-muted-foreground">{es?'Sin próximas asignaciones.':'No upcoming assignments.'}</p>}
 </WidgetScrollArea>:<> <dl className={compact?"mt-2 grid grid-cols-2 gap-1.5":"mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4"}>{([[es?'Activas':'Active',data.counts.active],[es?'Bloqueadas':'Blocked',data.counts.blocked],[es?'Vencidas':'Overdue',data.counts.overdue],[es?'En 48 horas':'Due in 48 hours',data.counts.dueSoon]] as const).map(([label,value])=><div key={label} className={compact?"rounded-lg bg-surface-muted px-2 py-1":"rounded-lg bg-surface-muted p-2"}><dt className="text-xs text-muted-foreground">{label}</dt><dd className="text-lg font-semibold text-deep">{value}</dd></div>)}</dl>
 <WorkDeadlineList locale={locale} rows={data.items.slice(0,compact?3:5)} mode={chosen} zone="America/Bogota"/><p className="mt-2 text-xs text-muted-foreground">{compact?(es?'Hasta tres próximas o vencidas.':'Up to three upcoming or overdue deadlines.'):(es?'Totales de todas las asignaciones autorizadas; hasta cinco próximas o vencidas.':'Totals across authorized work; up to five upcoming or overdue deadlines.')}</p></>}

 </section>;
}
