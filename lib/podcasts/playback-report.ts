export type PlaybackRow={episode_id:string;title:string;plays:number;seconds:number;completed:number};
export type PlaybackReport={allowed:boolean;enabled:boolean;episodes:PlaybackRow[]};
export function parsePlaybackReport(raw:unknown):PlaybackReport|null{
 if(!raw||typeof raw!=='object'||Array.isArray(raw))return null;const r=raw as Record<string,unknown>;
 if(r.allowed===false)return {allowed:false,enabled:false,episodes:[]};
 if(r.allowed!==true||typeof r.enabled!=='boolean'||r.days!==30||!Array.isArray(r.episodes)||r.episodes.length>200)return null;
 const rows:PlaybackRow[]=[];const ids=new Set<string>();
 for(const v of r.episodes){if(!v||typeof v!=='object'||typeof v.episode_id!=='string'||!/^[0-9a-f-]{36}$/i.test(v.episode_id)||ids.has(v.episode_id)||typeof v.title!=='string'||!Number.isSafeInteger(v.plays)||v.plays<1||!Number.isSafeInteger(v.seconds)||v.seconds<v.plays*5||v.seconds>v.plays*21600||!Number.isSafeInteger(v.completed)||v.completed<0||v.completed>v.plays)return null;ids.add(v.episode_id);rows.push({episode_id:v.episode_id,title:v.title,plays:v.plays,seconds:v.seconds,completed:v.completed});}
 return {allowed:true,enabled:r.enabled,episodes:rows};
}
