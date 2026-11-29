'use client';
import {useState,useRef} from 'react';
import {useRouter} from 'next/navigation';
import {Pin,RefreshCw,Send} from 'lucide-react';
import {parseDirectInbox,type DirectInbox as Inbox,type DirectCommand,type DirectMessage} from '@/lib/permissions/direct-messages';
const empty={id:null,peer:null,message:null,body:null,pinned:null,readMessage:null};
export function DirectInbox({initial,locale}:{initial:Inbox;locale:'en'|'es'}){
 const router=useRouter(),t=(en:string,sp:string)=>locale==='es'?sp:en;
 const [data,setData]=useState(initial),[peer,setPeer]=useState(''),[body,setBody]=useState(''),[older,setOlder]=useState<DirectMessage[]>([]),[hasOlder,setHasOlder]=useState(initial.messages.length===51),[busy,setBusy]=useState(false),[error,setError]=useState(''),[blocked,setBlocked]=useState(false);
 const lock=useRef(false);
 const selected=data.conversations.find(c=>c.id===data.selected);
 async function request(path:string,command?:DirectCommand,append=false){
  if(lock.current)return;lock.current=true;setBusy(true);setError('');
  try{
   const r=await fetch(path,{cache:'no-store',...(command?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(command)}:{})});
   if(!r.ok)throw Error('Unavailable');
   const next=parseDirectInbox(await r.json());
   if(append){setOlder(old=>[...old,...next.messages.slice(0,50)]);setHasOlder(next.messages.length===51);return;}
   setData(next);setOlder([]);setHasOlder(next.messages.length===51);setBlocked(false);
   if(command?.action==='send')setBody('');
   if(command?.action==='start'&&next.selected){setPeer('');router.push('/newsroom/messages?id='+next.selected);}
   if(command)router.refresh();
  }catch{setBlocked(true);setError(t('Unable to confirm result. Refresh before retrying.','No se pudo confirmar el resultado. Actualice antes de reintentar.'));}
  finally{lock.current=false;setBusy(false);}
 }
 const api='/api/newsroom/messages',activePath=api+(data.selected?'?id='+data.selected:'');
 const rows=[...new Map([...data.messages.slice(0,50),...older].map(m=>[m.id,m])).values()];
 const oldest=rows[rows.length-1];
 return <div className="grid gap-3 md:grid-cols-[minmax(180px,1fr)_minmax(0,2fr)]">
 <section className="rounded-xl border border-border bg-white p-3">
 <form onSubmit={e=>{e.preventDefault();if(peer)void request(api,{...empty,action:'start',peer});}} className="mb-3 flex flex-wrap gap-2">
 <label className="w-full text-xs font-medium">{t('New conversation','Nueva conversación')}<select value={peer} onChange={e=>setPeer(e.target.value)} required className="mt-1 block w-full rounded-md border border-border p-2 text-sm"><option value="">{t('Select a staff member','Seleccione un integrante')}</option>{data.peers.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
 <button disabled={busy||blocked||!peer} className="rounded bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-50">{t('Open','Abrir')}</button></form>
 {data.conversations.map(c=><button type="button" key={c.id} disabled={busy} onClick={()=>router.push('/newsroom/messages?id='+c.id)} className={'flex w-full items-center gap-2 rounded-lg p-2 text-left text-sm '+(data.selected===c.id?'bg-blue-50 text-blue-800':'hover:bg-surface-muted')}>{c.pinned&&<Pin size={13}/>}<span className="min-w-0 flex-1 truncate">{c.name}</span>{c.unread>0&&<span className="rounded-full bg-blue-600 px-2 text-xs text-white">{c.unread}</span>}</button>)}
 <p className="mt-2 text-xs text-muted-foreground">{t('Up to 100 recent or pinned conversations.','Hasta 100 conversaciones recientes o fijadas.')}</p></section>
 <section className="min-w-0 rounded-xl border border-border bg-white p-3">
 <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-2"><h2 className="font-semibold">{selected?.name??(data.selected?t('Conversation','Conversación'):t('Select a conversation','Seleccione una conversación'))}</h2>
 <div className="flex gap-2"><button type="button" disabled={busy} onClick={()=>void request(activePath)} aria-label={t('Refresh','Actualizar')} className="rounded p-2 hover:bg-surface-muted"><RefreshCw size={16}/></button>{selected&&<button type="button" disabled={busy||blocked} onClick={()=>void request(api,{...empty,action:'pin',id:selected.id,pinned:!selected.pinned})} aria-pressed={selected.pinned} className="rounded p-2 text-xs hover:bg-surface-muted"><Pin size={16}/>{selected.pinned?t('Unpin','Desfijar'):t('Pin','Fijar')}</button>}</div></div>
 {data.selected&&<><div className="max-h-[55vh] space-y-2 overflow-auto py-3">{hasOlder&&oldest&&<button type="button" disabled={busy||blocked} onClick={()=>void request(activePath+'&before='+encodeURIComponent(oldest.sentAt)+'&beforeId='+oldest.id,undefined,true)} className="w-full text-xs text-primary underline">{t('Load older messages','Cargar mensajes anteriores')}</button>}
 {[...rows].reverse().map(m=><div key={m.id} className={'max-w-[85%] whitespace-pre-wrap break-words rounded-xl p-2 text-sm '+(m.mine?'ml-auto bg-blue-50 text-blue-900':'bg-surface-muted')}><p>{m.body}</p><p className="mt-1 text-[10px] text-muted-foreground">{new Intl.DateTimeFormat(locale,{dateStyle:'short',timeStyle:'short',timeZone:'America/Bogota'}).format(new Date(m.sentAt))}</p></div>)}</div>
 {rows[0]&&<button type="button" disabled={busy||blocked} onClick={()=>void request(api,{...empty,action:'read',id:data.selected,readMessage:rows[0].id})} className="mb-2 text-xs text-primary underline">{t('Mark displayed messages as read','Marcar mensajes mostrados como leídos')}</button>}
 {data.canSend?<form onSubmit={e=>{e.preventDefault();if(body.trim()&&data.selected)void request(api,{...empty,action:'send',id:data.selected,message:crypto.randomUUID(),body});}} className="flex items-end gap-2"><textarea maxLength={4000} rows={3} required value={body} onChange={e=>setBody(e.target.value)} aria-label={t('Message','Mensaje')} className="min-w-0 flex-1 rounded-lg border border-border p-2 text-sm"/><button disabled={busy||blocked||!body.trim()} type="submit" className="rounded-lg bg-blue-600 p-2 text-white disabled:opacity-50" aria-label={t('Send message','Enviar mensaje')}><Send size={18}/></button></form>:<p className="text-xs text-muted-foreground">{t('Sending is unavailable.','Envío no disponible.')}</p>}</>}
 {error&&<p role="alert" className="text-sm text-breaking">{error}</p>}</section></div>;
}
