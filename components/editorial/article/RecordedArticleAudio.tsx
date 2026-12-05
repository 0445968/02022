'use client';
import {useEffect,useState} from 'react';
export function RecordedArticleAudio({storyId,audioId,locale}:{storyId:string;audioId:string;locale:'en'|'es'}){
 const [data,setData]=useState<{caption:string;credit:string;transcript:string}|null>(null),[failed,setFailed]=useState(false);
 const href='/api/articles/'+storyId+'/audio/'+audioId;
 useEffect(()=>{const c=new AbortController();void fetch(href+'?metadata=1',{cache:'no-store',signal:c.signal}).then(async r=>{if(!r.ok)return;const d=await r.json();if(!c.signal.aborted&&typeof d.caption==='string'&&typeof d.credit==='string'&&typeof d.transcript==='string')setData(d);}).catch(()=>{});return()=>c.abort();},[href]);
 if(!data)return null;
 return <section className="mb-5 space-y-2 rounded-xl border border-border bg-white p-4"><h2 className="text-sm font-semibold text-deep">{locale==='es'?'Grabación del artículo':'Article recording'}</h2>{data.caption&&<p className="text-sm">{data.caption}</p>}{data.credit&&<p className="text-xs text-muted-foreground">{data.credit}</p>}<audio controls preload="none" src={href} className="w-full" onError={()=>setFailed(true)} aria-label={locale==='es'?'Reproducir grabación':'Play recording'}/>{failed&&<p role="status" className="text-xs text-muted-foreground">{locale==='es'?'Grabación no disponible.':'Recording unavailable.'}</p>}<details><summary className="text-sm font-medium">{locale==='es'?'Transcripción':'Transcript'}</summary><p className="mt-2 whitespace-pre-wrap break-words text-sm">{data.transcript}</p></details></section>;
}
