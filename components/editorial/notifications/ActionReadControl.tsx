'use client';
import {useState,useRef,useSyncExternalStore} from 'react';
import {useRouter} from 'next/navigation';
import {Check,Mail} from 'lucide-react';
import {parseActionReceipt,receiptKey,type ActionReceipt} from '@/lib/permissions/action-notification-contract';
import type {Locale} from '@/types';
const subscribe=()=>()=>{};
export function ActionReadControl({receipt,locale}:{receipt:ActionReceipt;locale:Locale}){
 const router=useRouter(),es=locale==='es',t=(en:string,sp:string)=>es?sp:en;
 const hydrated=useSyncExternalStore(subscribe,()=>true,()=>false);
 const [busy,setBusy]=useState(false),[error,setError]=useState(''),[blocked,setBlocked]=useState(false);
 const [confirmed,setConfirmed]=useState<string|null>(null),lock=useRef(false);
 const read=Boolean(receipt.readAt||confirmed);
 async function mark(){
  if(!hydrated||read||lock.current||blocked)return;
  lock.current=true;setBusy(true);setError('');
  try{
   const response=await fetch('/api/newsroom/notifications/read',{method:'POST',cache:'no-store',headers:{'Content-Type':'application/json'},body:JSON.stringify({source:receipt.source,id:receipt.id,revision:receipt.revision})});
   if(!response.ok){setBlocked(true);setError(response.status===409?t('Item changed. Refresh.','El elemento cambió. Actualice.'):t('Unable to confirm. Refresh.','No se pudo confirmar. Actualice.'));return;}
   const next=parseActionReceipt(await response.json());
   if(receiptKey(next)!==receiptKey(receipt)||next.revision!==receipt.revision||!next.readAt)throw Error();
   setConfirmed(next.readAt);router.refresh();
  }catch{setBlocked(true);setError(t('Uncertain result. Refresh.','Resultado incierto. Actualice.'));}finally{lock.current=false;setBusy(false);}
 }
 return <div className="shrink-0 space-y-1">
 {read?<span className="inline-flex items-center gap-1 rounded-lg bg-emerald-50 px-2 py-1 text-xs text-emerald-800"><Check size={13} aria-hidden/>{t('Read','Leído')}</span>:<button type="button" onClick={()=>void mark()} disabled={!hydrated||busy||blocked} className="inline-flex items-center gap-1 rounded-lg border border-border px-2 py-1 text-xs font-medium text-primary hover:bg-surface-muted disabled:opacity-50 focus-visible:ring-2 focus-visible:ring-ring"><Mail size={13} aria-hidden/>{busy?t('Saving…','Guardando…'):t('Mark read','Marcar leído')}</button>}
 {error&&<span role="alert" className="block max-w-[9rem] text-xs text-breaking">{error}</span>}
 </div>;
}
