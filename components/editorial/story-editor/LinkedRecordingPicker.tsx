'use client';
import {useState,useRef} from 'react';
import type {SupabaseClient} from '@supabase/supabase-js';
import {createClient} from '@/lib/db/supabase-client';
import {parseLinkedRecordingSources,type LinkedRecordingSources} from '@/lib/permissions/editorial-media';
export function LinkedRecordingPicker({storyId,userId,locale,format,disabled,onSelect}:{storyId:string;userId:string;locale:'en'|'es';format:string;disabled:boolean;onSelect:(v:LinkedRecordingSources)=>void}){
 const t=(en:string,es:string)=>locale==='es'?es:en;
 const [busy,setBusy]=useState(false),[message,setMessage]=useState('');
 const lock=useRef(false);
 async function load(){if(disabled||lock.current)return;lock.current=true;setBusy(true);setMessage('');
 try{const db=createClient() as unknown as SupabaseClient;const {data:{user},error:authError}=await db.auth.getUser();if(authError||user?.id!==userId)throw Error();
 const {data,error}=await db.rpc('staff_read_linked_recording_sources',{p_target:storyId});if(error)throw Error();
 const v=parseLinkedRecordingSources(data);if(!v){setMessage(t('No current published linked recording is available.','No hay una grabación vinculada publicada y vigente.'));return;}
 if(v.format!==format){setMessage(t('Choose the same recording format as the source story first.','Primero elija el mismo formato de la historia original.'));return;}
 if(!window.confirm(t('Reuse the original recording, cover and available captions from ','Reutilizar la grabación original, portada y subtítulos disponibles de ')+v.sourceTitle+'?'))return;
 onSelect(v);setMessage(t('Original files selected. Save the draft before preparing publication.','Archivos originales seleccionados. Guarde el borrador antes de preparar la publicación.'));
 }catch{setMessage(t('Linked recording unavailable.','Grabación vinculada no disponible.'));}finally{lock.current=false;setBusy(false);}}
 return <div className="mx-auto max-w-3xl px-6 pt-3 lg:px-12"><button type="button" disabled={disabled||busy} className="rounded-lg border border-border bg-white px-3 py-2 text-xs font-semibold disabled:opacity-40" onClick={()=>void load()}>{busy?t('Checking…','Comprobando…'):t('Reuse linked story recording','Reutilizar grabación vinculada')}</button>{message&&<p className="mt-1 text-xs text-muted-foreground" role="status">{message}</p>}</div>;
}
