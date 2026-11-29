'use client';
import {createContext,useContext,useEffect,useState} from 'react';
import {parseDirectInbox,type DirectConversation} from '@/lib/permissions/direct-messages';
type Status={notificationCount:number|null;conversations:DirectConversation[]|null};
const StatusContext=createContext<Status|null>(null);
export const useNewsroomLiveStatus=()=>useContext(StatusContext);
export function NewsroomLiveStatus({initial,enabled,children}:{initial:Status;enabled:boolean;children:React.ReactNode}){
 const [current,setCurrent]=useState<Status|null>(null);
 useEffect(()=>{
  if(!enabled)return;
  let active=true,controller:AbortController|null=null;
  async function poll(){
   if(!active||document.visibilityState!=='visible'||controller)return;
   const c=new AbortController();controller=c;
   try{
    const r=await fetch('/api/newsroom/status',{cache:'no-store',signal:c.signal});
    if(!r.ok){if(active)setCurrent({notificationCount:null,conversations:null});return;}
    const data=await r.json(),n=data.notificationCount;
    if(n!==null&&(!Number.isSafeInteger(n)||n<0))throw Error('Invalid count');
    const conversations=data.conversations===null?null:parseDirectInbox({conversations:data.conversations,peers:[],messages:[],selected:null,canSend:false}).conversations.slice(0,6);
    if(active)setCurrent({notificationCount:n,conversations});
   }catch{if(active&&!c.signal.aborted)setCurrent({notificationCount:null,conversations:null});}
   finally{if(controller===c)controller=null;}
  }
  const id=window.setInterval(()=>void poll(),30000);
  const refresh=()=>void poll();
  document.addEventListener('visibilitychange',refresh);window.addEventListener('focus',refresh);window.addEventListener('ct-newsroom-status',refresh);
  return()=>{active=false;controller?.abort();window.clearInterval(id);document.removeEventListener('visibilitychange',refresh);window.removeEventListener('focus',refresh);window.removeEventListener('ct-newsroom-status',refresh);};
 },[enabled]);
 return <StatusContext.Provider value={current??initial}>{children}</StatusContext.Provider>;
}
