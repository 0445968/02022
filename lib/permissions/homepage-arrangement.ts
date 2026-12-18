import {HOME_SECTIONS} from './homepage-visibility.ts';
export const HOME_BODY_ORDER=['breaking_news','lead','latest_news','editors_picks','most_read','podcast','featured_content','watch_live','shorts','videos','section_features','across_the_islands','radio'] as const;
export type HomeBodySection=typeof HOME_BODY_ORDER[number];
export type HomeArrangement={order:HomeBodySection[];mostRead:boolean;videos:boolean;videoPlaylist?:string[];shortsPlaylist?:string[]};
export const defaultHomeArrangement=():HomeArrangement=>({order:[...HOME_BODY_ORDER],mostRead:true,videos:true});
export function parseHomeArrangement(raw:unknown):HomeArrangement{
 if(!raw||typeof raw!=='object'||Array.isArray(raw))throw Error('Invalid arrangement');
 const x=raw as Record<string,unknown>;
 const legacy=!Object.prototype.hasOwnProperty.call(x,'videos');
 const hasPlaylist=Object.hasOwn(x,'videoPlaylist');
 const hasShorts=Object.hasOwn(x,'shortsPlaylist');
 if(hasShorts&&(legacy||!validShortsPlaylist(x.shortsPlaylist)))throw Error('Invalid Shorts playlist');
 if(hasPlaylist&&(legacy||!validVideoPlaylist(x.videoPlaylist)))throw Error('Invalid video playlist');
 const expected=legacy?HOME_BODY_ORDER.filter(k=>k!=='videos'):HOME_BODY_ORDER;
 if(Object.keys(x).length!==(legacy?2:3+Number(hasPlaylist)+Number(hasShorts))||typeof x.mostRead!=='boolean'||(!legacy&&typeof x.videos!=='boolean')||!Array.isArray(x.order)||x.order.length!==expected.length||new Set(x.order).size!==expected.length||!x.order.every(k=>expected.includes(k)))throw Error('Invalid arrangement');
 const order=[...x.order] as HomeBodySection[];if(legacy)order.splice(order.indexOf('shorts')+1,0,'videos');
 return {order,mostRead:x.mostRead,videos:legacy?true:x.videos as boolean,...(hasPlaylist?{videoPlaylist:[...x.videoPlaylist as string[]]}:{}),...(hasShorts?{shortsPlaylist:[...x.shortsPlaylist as string[]]}:{})};
}
export function moveHomeSection(a:HomeArrangement,key:HomeBodySection,to:number):HomeArrangement{const from=a.order.indexOf(key);if(from<0||!Number.isInteger(to)||to<0||to>=a.order.length||from===to)return a;const order=[...a.order];order.splice(from,1);order.splice(to,0,key);return {...a,order};}
export function homeSectionLabel(key:HomeBodySection,locale:'en'|'es'){if(key==='lead')return locale==='es'?'Cuadrícula principal':'Lead news grid';if(key==='videos')return 'Videos';if(key==='most_read')return locale==='es'?'Lo más leído':'Most Read';const item=HOME_SECTIONS.find(([k])=>k===key);return item?.[locale==='es'?2:1]??key;}
export function countArrangementChanges(a:HomeArrangement|null,b:HomeArrangement|null){return a&&b?(a.order.join(',')!==b.order.join(',')?1:0)+Number(a.mostRead!==b.mostRead)+Number(a.videos!==b.videos)+Number((a.videoPlaylist??[]).join(',')!==(b.videoPlaylist??[]).join(','))+Number((a.shortsPlaylist??[]).join(',')!==(b.shortsPlaylist??[]).join(',')):0;}

export function validVideoPlaylist(v:unknown):v is string[]{return validRecordingPlaylist(v,6);}
export function validShortsPlaylist(v:unknown):v is string[]{return validRecordingPlaylist(v,12);}
function validRecordingPlaylist(v:unknown,max:number):v is string[]{return Array.isArray(v)&&v.length<=max&&v.every(id=>typeof id==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(id))&&new Set(v).size===v.length;}
export function movePlaylistVideo(ids:readonly string[],index:number,to:number){if(!Number.isInteger(index)||!Number.isInteger(to)||index<0||to<0||index>=ids.length||to>=ids.length)return [...ids];const next=[...ids];const [id]=next.splice(index,1);next.splice(to,0,id);return next;}
export function arrangePlaylist<T extends {storyId:string}>(rows:readonly T[],pins:readonly string[],limit:number){const byId=new Map(rows.map(r=>[r.storyId,r]));const picked=pins.map(id=>byId.get(id)).filter((r):r is T=>r!==undefined);const seen=new Set(picked.map(r=>r.storyId));return [...picked,...rows.filter(r=>!seen.has(r.storyId))].slice(0,limit);}
