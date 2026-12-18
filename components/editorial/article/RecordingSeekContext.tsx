'use client';
import {createContext,useCallback,useContext,useMemo,useRef,useState,type ReactNode} from 'react';
import {transcriptSeconds} from '@/lib/permissions/transcript-timecode';
type Handler=(seconds:number)=>void;
type SeekContext={available:boolean;register:(handler:Handler)=>()=>void;seek:Handler};
const Context=createContext<SeekContext|null>(null);
export const useRecordingSeek=()=>useContext(Context);
/** One scope per public article. Homepage players, previews and written
 * interviews never share or receive a transcript seek command. */
export function RecordingSeekProvider({children}:{children:ReactNode}){
 const handler=useRef<Handler|null>(null),[available,setAvailable]=useState(false);
 const register=useCallback((next:Handler)=>{
  handler.current=next;setAvailable(true);
  return()=>{if(handler.current===next){handler.current=null;setAvailable(false);}};
 },[]);
 const seek=useCallback((seconds:number)=>handler.current?.(seconds),[]);
 const value=useMemo(()=>({available,register,seek}),[available,register,seek]);
 return <Context.Provider value={value}>{children}</Context.Provider>;
}
export function TranscriptTimestamp({label,locale}:{label:string;locale:'en'|'es'}){
 const control=useRecordingSeek(),seconds=transcriptSeconds(label);
 if(seconds===null||!control?.available)return <span className="font-mono tabular-nums">{label}</span>;
 return <button type="button" className="rounded font-mono tabular-nums text-primary underline underline-offset-2 hover:no-underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2" aria-label={(locale==='es'?'Reproducir desde ':'Play from ')+label} onClick={()=>control.seek(seconds)}>{label}</button>;
}
