'use client';
import {useEffect} from 'react';
import type {SupabaseClient} from '@supabase/supabase-js';
import {createClient} from '@/lib/db/supabase-client';
import {createPlaybackMeter} from './playback-metrics';
export const playbackAnalyticsAvailable=process.env.NEXT_PUBLIC_CT_PODCAST_ANALYTICS_ENABLED==='true';
export function usePlaybackAnalytics(media:HTMLMediaElement|null,episodeId:string|undefined,path:string|undefined,consent:boolean){
 useEffect(()=>{
  if(!playbackAnalyticsAvailable||!consent||!media||!episodeId||!path)return;
  const db=createClient() as unknown as SupabaseClient;
  const receipt=crypto.randomUUID(),meter=createPlaybackMeter();
  let active=true,busy=false,ack=0,ackCompleted=false,disabled=false;
  function sample(){if(!media)return;meter.sample(media.currentTime,performance.now(),media.playbackRate,!media.paused&&!media.seeking&&!media.ended&&media.readyState>=2);}
  async function flush(){if(!active||disabled||busy)return;const m=meter.snapshot(),seconds=Math.min(m.seconds,21600);if(!m.played||seconds<5||seconds<=ack&&(!m.completed||ackCompleted))return;
   // First receipt is deliberately small; avoid retry storms after rejection.
   const submitted=ack===0?Math.min(seconds,30):seconds;
   busy=true;try{const {data,error}=await db.rpc('record_podcast_playback',{p_episode:episodeId,p_path:path,p_receipt:receipt,p_seconds:submitted,p_completed:m.completed&&submitted===seconds});if(error||data!==true){disabled=true;return;}ack=submitted;ackCompleted=m.completed&&submitted===seconds;}catch{disabled=true;}finally{busy=false;}
  }
  function reset(){meter.resetClock();}
  function pause(){reset();void flush();}
  function end(){if(media)meter.finish(media.duration);reset();void flush();}
  for(const event of ['seeking','seeked','waiting','ratechange','playing'])media.addEventListener(event,reset);
  media.addEventListener('timeupdate',sample);media.addEventListener('pause',pause);media.addEventListener('ended',end);
  const timer=window.setInterval(()=>{sample();void flush();},15000);
  return()=>{active=false;window.clearInterval(timer);for(const event of ['seeking','seeked','waiting','ratechange','playing'])media.removeEventListener(event,reset);media.removeEventListener('timeupdate',sample);media.removeEventListener('pause',pause);media.removeEventListener('ended',end);};
 },[media,episodeId,path,consent]);
}
