'use client';
import {NewsroomToolbarActions} from '@/components/editorial/newsroom-page-toolbar';
import {useState,useRef,useEffect} from 'react';
import Link from 'next/link';
import {useRouter} from 'next/navigation';
import {Search,RefreshCw,MessageSquare,Check,EyeOff,RotateCcw,Trash2,History,X} from 'lucide-react';
import type {CommentArticle,CommentArticlesPage} from '@/lib/permissions/comment-article-groups';
import type {Locale} from '@/types';
import {parseModerationDetail,parseModerationCommand,type ModerationAction,type ModerationFilter,type ModerationPage,type ModerationDetail} from '@/lib/permissions/comment-moderation-contract';
import {bulkActions,parseBulkModerationCommand,parseBulkResult} from '@/lib/permissions/comment-bulk-contract';
import {availableCommentActions,commentQueueHref} from '@/lib/permissions/comment-moderation-ui';
const btn='inline-flex items-center justify-center gap-2 rounded-md border border-border bg-white px-3 py-2 text-sm font-medium hover:bg-surface-muted disabled:opacity-50';
const filters:ModerationFilter[]=['pending','reported','published','hidden','deleted','all'];
const icons={approve:Check,hide:EyeOff,restore:RotateCcw,remove:Trash2};
export function CommentsWorkspace({initial,status,storyId,query,page,locale,initialDetail=null,canOpenReports=false,returnReportHref=null,bulkEnabled=false,avatarQueue=false,view='article',articles=null,article=null,articlePreview=null}:{initial:ModerationPage;view?:'article'|'comments';articles?:CommentArticlesPage|null;article?:CommentArticle|null;articlePreview?:React.ReactNode;bulkEnabled?:boolean;avatarQueue?:boolean;initialDetail?:ModerationDetail|null;canOpenReports?:boolean;returnReportHref?:string|null;status:ModerationFilter;storyId:string|null;query:string;page:number;locale:Locale}){
 const es=locale==='es',router=useRouter();
 const queueHref=(filter:ModerationFilter,id:string|null,q:string,p=0)=>commentQueueHref(filter,id,q,p,view);
 const articleHref=(id:string)=>commentQueueHref('all',id,'',0,'article');
 const [search,setSearch]=useState(query),[detail,setDetail]=useState<ModerationDetail|null>(initialDetail);
 const [selected,setSelected]=useState<string|null>(initialDetail?.comment.id??null),[action,setAction]=useState<ModerationAction|null>(null);
 const [reason,setReason]=useState(''),[confirm,setConfirm]=useState(false),[busy,setBusy]=useState(false),[blocked,setBlocked]=useState(false);
 const [error,setError]=useState(''),[notice,setNotice]=useState('');
 const [bulk,setBulk]=useState<Record<string,number>>({}),[bulkAction,setBulkAction]=useState<ModerationAction|null>(null),[bulkReason,setBulkReason]=useState(''),[bulkConfirm,setBulkConfirm]=useState(false),[bulkBlocked,setBulkBlocked]=useState(false);
 const bulkItems=initial.items.filter(i=>bulk[i.id]===i.revision&&i.canModerate);
 const bulkCount=Object.keys(bulk).length,bulkCurrent=bulkItems.length===bulkCount,targets=bulkCurrent?bulkActions(bulkItems):[];
 const request=useRef<AbortController|null>(null),inFlight=useRef(false),detailPanel=useRef<HTMLElement>(null);
 useEffect(()=>{if(selected&&detail){detailPanel.current?.focus({preventScroll:true});detailPanel.current?.scrollIntoView({block:'nearest'});}},[selected,detail?.comment.id]);
 useEffect(()=>()=>request.current?.abort(),[]);
 const labels:Record<ModerationFilter,string>=es?{pending:'Pendientes',reported:'Denunciados',published:'Publicados',hidden:'Ocultos',deleted:'Eliminados',all:'Todos'}:{pending:'Pending',reported:'Reported',published:'Published',hidden:'Hidden',deleted:'Removed',all:'All'};
 const statusTone:Record<string,string>={pending:'bg-amber-50 text-amber-900',published:'bg-emerald-50 text-emerald-800',hidden:'bg-surface-muted text-muted-foreground',deleted:'bg-red-50 text-red-800'};
 const decisions:Record<ModerationAction,string>=es?{approve:'Aprobar',hide:'Ocultar',restore:'Restaurar',remove:'Eliminar'}:{approve:'Approve',hide:'Hide',restore:'Restore',remove:'Remove'};
 const explanations:Record<ModerationAction,string>=es?{approve:'El comentario será visible públicamente.',hide:'Se ocultará el comentario sin borrar su texto.',restore:'Volverá a pendientes y necesitará otra aprobación.',remove:'El texto se borrará permanentemente. Se conservarán el registro y las respuestas.'}:{approve:'The comment will become publicly visible.',hide:'Hide the comment while keeping its text.',restore:'Return to pending for fresh approval.',remove:'Permanently redact the text. Its record and replies remain.'};
 function guardNavigation(e:React.MouseEvent<HTMLAnchorElement>){if(inFlight.current)e.preventDefault();}
 function clearBulk(){setBulk({});setBulkAction(null);setBulkReason('');setBulkConfirm(false);}
 function toggleBulk(id:string,revision:number,checked:boolean){if(inFlight.current||bulkBlocked)return;setBulk(old=>{const next={...old};if(checked)next[id]=revision;else delete next[id];return next;});setBulkAction(null);setBulkConfirm(false);}
 function clearAction(){setAction(null);setReason('');setConfirm(false);}
 async function open(id:string,requestedAction:ModerationAction|null=null){
  if(inFlight.current)return;
  request.current?.abort();
  const controller=new AbortController();request.current=controller;
  setSelected(id);setDetail(null);clearAction();setBlocked(false);setError('');setNotice('');
  try{
   const r=await fetch('/api/newsroom/comments?commentId='+encodeURIComponent(id),{cache:'no-store',signal:controller.signal});
   if(!r.ok)throw Error();
   const parsed=parseModerationDetail(await r.json(),id);
   if(!controller.signal.aborted){setDetail(parsed);if(requestedAction&&availableCommentActions(parsed.comment).includes(requestedAction))setAction(requestedAction);}
  }catch{if(!controller.signal.aborted)setError(es?'No se pudo cargar el comentario. Actualice o seleccione otro.':'Unable to load comment. Refresh or select another.');}
 }
 function close(){if(inFlight.current)return;request.current?.abort();setSelected(null);setDetail(null);clearAction();setError('');setBlocked(false);}
 function refresh(){if(inFlight.current)return;clearBulk();setBulkBlocked(false);router.refresh();if(selected)void open(selected);}
 async function submit(){
  if(inFlight.current||busy||blocked||bulkCount>0||!detail||!action||!confirm||!availableCommentActions(detail.comment).includes(action))return;
  let command;
  try{command=parseModerationCommand({commentId:detail.comment.id,revision:detail.comment.revision,action,reason,commandId:crypto.randomUUID()});}
  catch{setError(es?'Introduzca un motivo válido de 12 a 1000 caracteres.':'Enter a valid reason of 12 to 1000 characters.');return;}
  inFlight.current=true;setBusy(true);setError('');setNotice('');
  try{
   const response=await fetch('/api/newsroom/comments',{method:'POST',cache:'no-store',headers:{'Content-Type':'application/json'},body:JSON.stringify(command)});
   if(!response.ok){
    setBlocked(response.status!==422);
    setError(response.status===409?(es?'El comentario cambió. Actualice antes de decidir.':'The comment changed. Refresh before deciding.'):(es?'No se pudo confirmar la decisión. Actualice antes de reintentar.':'Unable to confirm decision. Refresh before retrying.'));
    return;
   }
   setDetail(parseModerationDetail(await response.json(),command.commentId));clearAction();
   setNotice(es?'Decisión registrada.':'Decision recorded.');router.refresh();
  }catch{setBlocked(true);setError(es?'Resultado incierto. Actualice antes de reintentar.':'Uncertain result. Refresh before retrying.');}
  finally{inFlight.current=false;setBusy(false);}
 }
 async function submitBulk(){
  if(inFlight.current||busy||bulkBlocked||!bulkCurrent||!bulkAction||!bulkConfirm||!targets.includes(bulkAction))return;
  let command;
  try{command=parseBulkModerationCommand({action:bulkAction,reason:bulkReason,items:bulkItems.map(i=>({commentId:i.id,revision:i.revision,commandId:crypto.randomUUID()}))});}
  catch{setError(es?'Introduzca un motivo válido.':'Enter a valid reason.');return;}
  inFlight.current=true;setBusy(true);setError('');setNotice('');
  try{
   const r=await fetch('/api/newsroom/comments/bulk',{method:'POST',cache:'no-store',headers:{'Content-Type':'application/json'},body:JSON.stringify(command)});
   if(!r.ok){setBulkBlocked(r.status!==422);setError(r.status===409?(es?'Uno o más comentarios cambiaron. Actualice antes de reintentar.':'One or more comments changed. Refresh before retrying.'):(es?'No se pudo confirmar el lote. Actualice antes de reintentar.':'Unable to confirm batch. Refresh before retrying.'));return;}
   const result=parseBulkResult(await r.json(),command.items.length);
   clearBulk();request.current?.abort();setSelected(null);setDetail(null);clearAction();
   setNotice((es?'Decisiones registradas: ':'Decisions recorded: ')+result.changed);router.refresh();
  }catch{setBulkBlocked(true);setError(es?'Resultado incierto. Actualice antes de reintentar.':'Uncertain result. Refresh before retrying.');}
  finally{inFlight.current=false;setBusy(false);}
 }
 const valid=reason.trim().length>=12&&reason.trim().length<=1000&&!/[\u0000-\u001f\u007f]/.test(reason);
 const date=(s:string)=>new Date(s).toLocaleString(es?'es':'en');
 return <div className="w-full min-w-0 space-y-3 px-3 py-4 sm:px-5">
  <header className="flex flex-wrap items-start justify-between gap-3 border-b border-border pb-3">
   <div><h1 className="font-headline text-xl font-bold text-deep">{es?'Comentarios':'Comments'}</h1>
   </div>
   <NewsroomToolbarActions><div className="mt-2 flex flex-wrap gap-2">{canOpenReports&&<Link onClick={guardNavigation} prefetch={false} className={btn} href={returnReportHref??('/newsroom/reports'+(storyId?'?storyId='+encodeURIComponent(storyId):''))}>{returnReportHref?(es?'Volver a la denuncia':'Back to report'):(es?'Denuncias':'Reports')}</Link>}
   {avatarQueue&&<Link onClick={guardNavigation} prefetch={false} href="/newsroom/comments/profile-pictures" className={btn}>{es?'Fotos de perfil':'Profile Pictures'}</Link>}
   <button type="button" disabled={busy} className={btn} onClick={refresh}><RefreshCw className="h-4 w-4" aria-hidden/>{es?'Actualizar':'Refresh'}</button></div></NewsroomToolbarActions>
  </header>
  <NewsroomToolbarActions><div className="mt-2 space-y-2"><nav className="flex flex-wrap gap-1" aria-label={es?'Vista de comentarios':'Comment view'}>{(['article','comments'] as const).map(v=><Link key={v} onClick={guardNavigation} href={commentQueueHref('all',null,query,0,v)} prefetch={false} aria-current={view===v?'page':undefined} className={view===v?'rounded-md bg-deep px-3 py-2 text-sm font-semibold text-white':btn}>{v==='article'?(es?'Por artículo':'Article view'):(es?'Comentarios':'Comments view')}</Link>)}</nav><nav className="flex flex-wrap gap-2" aria-label={es?'Estados de comentarios':'Comment statuses'}>
   {filters.map(f=><Link onClick={guardNavigation} prefetch={false} key={f} href={queueHref(f,storyId,query)} aria-current={status===f?'page':undefined} className={status===f?'rounded-md bg-deep px-3 py-2 text-sm font-semibold text-white':btn}>{labels[f]}</Link>)}
  </nav></div>
  <form className="flex flex-wrap items-center gap-2" onSubmit={e=>{e.preventDefault();if(!inFlight.current)router.push(queueHref(status,storyId,search.trim()));}}>
   <label className="flex min-w-0 flex-1 items-center gap-2 rounded-md border border-border bg-white px-3 py-2"><Search className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden/>
    <input aria-label={es?'Buscar comentarios':'Search comments'} placeholder={es?'Buscar texto, lector o artículo':'Search text, reader or story'} value={search} disabled={busy} maxLength={120} onChange={e=>setSearch(e.target.value)} className="min-w-0 flex-1 bg-transparent text-sm outline-none"/></label>
   <button type="submit" disabled={busy} className={btn}>{es?'Buscar':'Search'}</button>
   {(query||storyId)&&<Link onClick={guardNavigation} prefetch={false} className={btn} href={queueHref(status,null,'')}>{es?'Borrar filtros':'Clear filters'}</Link>}
  </form></NewsroomToolbarActions>
  {storyId&&<p className="text-sm text-muted-foreground">{es?'Filtro de artículo activo':'Story filter active'} · <Link onClick={guardNavigation} className="underline" href={queueHref(status,null,query)} prefetch={false}>{es?'Todos los artículos':'All stories'}</Link></p>}
  {error&&<p role="alert" className="text-sm text-breaking">{error}</p>}{notice&&<p role="status" className="text-sm">{notice}</p>}
  {articles?<section className="rounded-2xl border border-border bg-white p-3" aria-label={es?'Artículos con comentarios':'Articles with comments'}>
   <h2 className="mb-2 text-sm font-semibold">{es?'Artículos con comentarios':'Articles with comments'} <span className="font-normal text-xs text-muted-foreground">· {articles.items.length} {es?'en esta página':'on this page'}</span></h2>
   <p className="mb-2 text-xs text-muted-foreground">{es?'Los totales incluyen todos los comentarios autorizados de cada artículo.':'Totals include all authorized comments for each article.'}</p>
   {!articles.items.length&&<p className="p-4 text-sm text-muted-foreground">{es?'No hay artículos con estos filtros.':'No articles match these filters.'}</p>}
   <div className="grid gap-2 xl:grid-cols-2">{articles.items.map(a=><Link onClick={guardNavigation} key={a.storyId} href={articleHref(a.storyId)} prefetch={false} className="rounded-lg border border-border p-2.5 hover:bg-surface-muted focus-visible:ring-2 focus-visible:ring-primary"><p className="break-words font-semibold text-deep">{a.headline}</p><p className="mt-1 text-xs uppercase text-muted-foreground">{a.language} · {new Date(a.publishedAt).toLocaleDateString(locale)}</p><div className="mt-2 flex flex-wrap gap-2 text-xs"><span className="rounded-md bg-surface-muted px-2 py-1">{es?'Total':'Total'} {a.total}</span><span className="rounded-md border border-border px-2 py-1">{es?'Publicados':'Published'} {a.published}</span><span className="rounded-md border border-primary/40 px-2 py-1">{es?'Pendientes':'Pending'} {a.pending}</span></div></Link>)}</div>
   <nav className="mt-3 flex items-center justify-between gap-2" aria-label={es?'Páginas de artículos':'Article pages'}>{page>0?<Link onClick={guardNavigation} href={queueHref(status,null,query,page-1)} className={btn}>{es?'Anterior':'Previous'}</Link>:<span/>}<span className="text-xs">{es?'Página':'Page'} {page+1}</span>{articles.hasMore?<Link onClick={guardNavigation} href={queueHref(status,null,query,page+1)} className={btn}>{es?'Siguiente':'Next'}</Link>:<span/>}</nav>
  </section>:<div className={article?'grid min-w-0 items-start gap-3 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]':'grid min-w-0 gap-3'}>
   {article&&<div className="min-w-0 space-y-3 xl:sticky xl:top-[9rem] xl:max-h-[calc(100dvh-15rem)] xl:overflow-auto xl:overscroll-contain"><ArticleMiniPreview article={article} es={es}/>{articlePreview?<section aria-label={es?'Vista previa del artículo publicado':'Published article preview'} className="min-w-0 overflow-hidden rounded-2xl border border-border bg-white p-4">{articlePreview}</section>:<p className="rounded-2xl border border-border bg-white p-4 text-sm text-muted-foreground">{es?'El texto publicado no está disponible para esta vista. No se muestran borradores ni contenido restringido.':'Published text is unavailable for this view. Drafts and restricted content are not shown.'}</p>}</div>}
   <div className="flex min-w-0 flex-col gap-3">
   <section className="min-w-0 rounded-2xl border border-border bg-white p-4">
    <div className="mb-3 flex flex-wrap items-center justify-between gap-2"><h2 className="font-semibold">{labels[status]}</h2>{article&&<div className="flex gap-2 text-xs"><span className="rounded-full bg-amber-100 px-2 py-1 text-amber-900">{article.pending} {labels.pending}</span><span className="rounded-full bg-emerald-100 px-2 py-1 text-emerald-900">{article.published} {labels.published}</span></div>}</div>
    {bulkEnabled&&initial.items.some(i=>i.canModerate)&&<div className="space-y-3 border-b border-border pb-3">
     <div className="flex flex-wrap items-center gap-2">
      <button type="button" disabled={busy||bulkBlocked} className={btn} onClick={()=>{setBulk(Object.fromEntries(initial.items.filter(i=>i.canModerate).map(i=>[i.id,i.revision])));setBulkAction(null);setBulkConfirm(false);}}>{es?'Seleccionar esta página':'Select this page'}</button>
      <button type="button" disabled={busy||bulkBlocked||!bulkCount} className={btn} onClick={clearBulk}>{es?'Limpiar selección':'Clear selection'}</button>
      <span className="text-sm text-muted-foreground">{bulkCount} {es?'seleccionados':'selected'}</span>
     </div>
     {bulkCount>0&&<><p className="text-xs text-muted-foreground">{es?'Solo los comentarios seleccionados en esta página. Si uno falla, no se aplicará ninguna decisión.':'Only selected comments on this page. If one fails, no decision is applied.'}</p>
      {!bulkCurrent?<p role="alert" className="text-sm text-breaking">{es?'La selección cambió. Actualice.':'Selection changed. Refresh.'}</p>:<div className="flex flex-wrap gap-2">{targets.map(a=><button key={a} type="button" disabled={busy||bulkBlocked} aria-pressed={bulkAction===a} className={btn+(bulkAction===a?' ring-2 ring-primary':'')} onClick={()=>{setBulkAction(a);setBulkConfirm(false);}}>{decisions[a]}</button>)}</div>}
      {bulkCurrent&&!targets.length&&<p className="text-xs text-muted-foreground">{es?'No hay una acción común para esta selección.':'No common action for this selection.'}</p>}
      {bulkAction&&targets.includes(bulkAction)&&<div className="space-y-2 rounded-md border border-border p-3"><p className={'text-sm '+(bulkAction==='remove'?'text-breaking':'')}>{explanations[bulkAction]}</p>
       <label className="block text-sm">{es?'Motivo común (12–1000 caracteres)':'Shared reason (12–1000 characters)'}<input value={bulkReason} maxLength={1000} disabled={busy||bulkBlocked} onChange={e=>setBulkReason(e.target.value)} className="mt-1 w-full rounded-md border border-border px-3 py-2"/></label>
       <label className="flex items-start gap-2 text-sm"><input type="checkbox" checked={bulkConfirm} disabled={busy||bulkBlocked} onChange={e=>setBulkConfirm(e.target.checked)}/>{bulkAction==='remove'?(es?'Confirmo el borrado irreversible del texto seleccionado.':'I confirm irreversible removal of the selected text.'):(es?'Confirmo la acción para todos los comentarios seleccionados.':'I confirm the action for every selected comment.')}</label>
       <button type="button" disabled={busy||bulkBlocked||!bulkConfirm||bulkReason.trim().length<12||bulkReason.trim().length>1000} className="rounded-md bg-deep px-3 py-2 text-sm font-semibold text-white disabled:opacity-50" onClick={()=>void submitBulk()}>{es?'Aplicar a':'Apply to'} {bulkCount}</button>
      </div>}
     </>}
    </div>}
    {!initial.items.length&&<div className="flex flex-col items-center gap-2 py-10 text-center text-sm text-muted-foreground"><MessageSquare className="h-6 w-6" aria-hidden/>{es?'No hay comentarios accesibles con estos filtros.':'No accessible comments match these filters.'}</div>}
    {initial.items.map(item=>{
     const current=detail?.comment.id===item.id?detail.comment:item;
     return <article key={item.id} className={'space-y-2 rounded-lg border p-3 mb-2 '+(selected===item.id?'border-primary bg-primary/5':'border-border bg-white')}>
      {bulkEnabled&&item.canModerate&&<label className="flex items-center gap-2 text-xs text-muted-foreground"><input type="checkbox" checked={bulk[item.id]!==undefined} disabled={busy||bulkBlocked} onChange={e=>toggleBulk(item.id,item.revision,e.target.checked)}/>{es?'Seleccionar comentario':'Select comment'}</label>}
      <div className="flex flex-wrap justify-between gap-2"><strong className="break-words text-sm">{current.author}</strong><span className={'rounded-md px-2 py-1 text-xs font-semibold '+(statusTone[current.status]??'bg-surface-muted')}>{labels[current.status]}</span></div>
      <p className="text-xs text-muted-foreground">{date(current.createdAt)}{current.parentId&&(es?' · Respuesta':' · Reply')}{current.openReports!==null&&current.openReports>0&&(es?' · Denuncias abiertas: ':' · Open reports: ')+current.openReports}</p>
      <Link onClick={guardNavigation} prefetch={false} className="break-words text-xs font-medium text-primary underline" href={queueHref(status,current.storyId,query)}>{current.headline}</Link>
      <p className="line-clamp-3 whitespace-pre-wrap break-words text-sm">{current.body}</p>
      <div className="flex flex-wrap items-center gap-1.5">{availableCommentActions(current).map(a=>{const Icon=icons[a];return <button key={a} type="button" disabled={busy||bulkCount>0} onClick={()=>void open(item.id,a)} title={decisions[a]} aria-label={decisions[a]+": "+current.author} className={btn+(a==="remove"?" text-breaking":a==="approve"?" text-emerald-700":"")}><Icon size={15} aria-hidden/>{decisions[a]}</button>;})}<button type="button" className={btn} disabled={busy} aria-pressed={selected===item.id} onClick={()=>void open(item.id)}>{es?'Ver detalles':'View details'}</button></div>
     </article>;
    })}
    <div className="flex items-center justify-between gap-2 border-t border-border pt-3">
     {page>0?<Link onClick={guardNavigation} prefetch={false} className={btn} href={queueHref(status,storyId,query,page-1)}>{es?'Anterior':'Previous'}</Link>:<span/>}
     <span className="text-xs text-muted-foreground">{es?'Página':'Page'} {page+1}</span>
     {initial.hasMore?<Link onClick={guardNavigation} prefetch={false} className={btn} href={queueHref(status,storyId,query,page+1)}>{es?'Siguiente':'Next'}</Link>:<span/>}
    </div>
   </section>
   {selected&&<section ref={detailPanel} tabIndex={-1} className="order-first min-w-0 space-y-4 rounded-2xl border border-border bg-white p-4 focus:outline-none">
    <header className="flex items-center justify-between"><h2 className="font-semibold">{es?'Detalle del comentario':'Comment details'}</h2><button type="button" className={btn} disabled={busy} onClick={close} aria-label={es?'Cerrar':'Close'}><X className="h-4 w-4" aria-hidden/></button></header>
    {!detail?<p className="text-sm text-muted-foreground">{es?'Cargando o no disponible…':'Loading or unavailable…'}</p>:<>
     <div className="rounded-md border border-border bg-surface-muted p-3"><p className="text-xs text-muted-foreground">{es?'Artículo':'Article'}</p><p className="break-words text-sm font-semibold text-deep">{detail.comment.headline}</p><Link onClick={guardNavigation} href={articleHref(detail.comment.storyId)} className="text-xs text-primary underline">{es?'Ver todos los comentarios del artículo':'View all article comments'}</Link></div>
     <div className="space-y-2"><p className="break-words text-sm font-semibold">{detail.comment.author} · {labels[detail.comment.status]}</p><p className="break-words text-xs text-muted-foreground">{detail.comment.headline} · {date(detail.comment.updatedAt)}</p><p className="whitespace-pre-wrap break-words text-sm">{detail.comment.body}</p></div>
     {availableCommentActions(detail.comment).length>0&&<div className="flex flex-wrap gap-2 border-t border-border pt-3">
      {availableCommentActions(detail.comment).map(a=>{const Icon=icons[a];return <button key={a} type="button" disabled={busy||blocked||bulkCount>0} aria-pressed={action===a} className={btn+(action===a?' ring-2 ring-primary':'')+(a==='remove'?' text-breaking':'')} onClick={()=>{setAction(a);setReason('');setConfirm(false);}}><Icon className="h-4 w-4" aria-hidden/>{decisions[a]}</button>;})}
     </div>}
     {action&&availableCommentActions(detail.comment).includes(action)&&<div className="space-y-3 rounded-md border border-border p-3">
      <h3 className="font-semibold">{decisions[action]}</h3><p className={'text-sm '+(action==='remove'?'text-breaking':'text-muted-foreground')}>{explanations[action]}</p>
      <label className="block text-sm">{es?'Motivo (12–1000 caracteres)':'Reason (12–1000 characters)'}<input className="mt-1 w-full rounded-md border border-border px-3 py-2" value={reason} maxLength={1000} disabled={busy||blocked||bulkCount>0} onChange={e=>setReason(e.target.value)}/></label>
      <label className="flex items-start gap-2 text-sm"><input type="checkbox" checked={confirm} disabled={busy||blocked||bulkCount>0} onChange={e=>setConfirm(e.target.checked)}/>{action==='remove'?(es?'Entiendo que no se podrá recuperar el texto.':'I understand the text cannot be recovered.'):(es?'Confirmo esta decisión sobre la versión actual.':'I confirm this decision on the current version.')}</label>
      <button type="button" disabled={busy||blocked||bulkCount>0||!valid||!confirm} className="rounded-md bg-deep px-3 py-2 text-sm font-semibold text-white disabled:opacity-50" onClick={()=>void submit()}>{busy?(es?'Guardando…':'Saving…'):(es?'Registrar decisión':'Record decision')}</button>
     </div>}
     <div className="space-y-3 border-t border-border pt-3"><h3 className="flex items-center gap-2 font-semibold"><History className="h-4 w-4" aria-hidden/>{es?'Historial de moderación':'Moderation history'}</h3>
      {!detail.history.length&&<p className="text-sm text-muted-foreground">{es?'No hay decisiones registradas.':'No recorded decisions.'}</p>}
      {detail.history.map(event=><article key={event.id} className="space-y-1 border-t border-border py-2"><p className="text-sm font-semibold">{decisions[event.action]} · {labels[event.fromStatus]} → {labels[event.toStatus]}</p><p className="text-xs text-muted-foreground">{date(event.at)}{event.byMe&&(es?' · Por usted':' · By you')}</p><p className="break-words text-sm">{event.reason}</p></article>)}
     </div>
    </>}
   </section>}
  </div></div>}
 </div>;
}
function ArticleMiniPreview({article,es}:{article:CommentArticle;es:boolean}){return <section className="rounded-2xl border border-border bg-white p-3"><p className="text-xs uppercase text-muted-foreground">{es?'Artículo seleccionado':'Selected article'} · {article.language}</p><h2 className="break-words font-semibold text-deep">{article.headline}</h2><p className="text-xs text-muted-foreground">{new Date(article.publishedAt).toLocaleDateString(es?'es':'en')} · {article.total} {es?'comentarios':'comments'} · {article.pending} {es?'pendientes':'pending'} · {article.published} {es?'publicados':'published'}</p>{article.publicPath&&<Link href={article.publicPath} target="_blank" rel="noopener noreferrer" className="text-xs text-primary underline">{es?'Abrir artículo publicado':'Open published article'}</Link>}</section>;}
