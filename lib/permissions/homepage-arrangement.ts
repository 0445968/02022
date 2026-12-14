import {HOME_SECTIONS} from './homepage-visibility';
export const HOME_BODY_ORDER=['breaking_news','lead','latest_news','editors_picks','most_read','podcast','featured_content','watch_live','shorts','section_features','across_the_islands','radio'] as const;
export type HomeBodySection=typeof HOME_BODY_ORDER[number];
export type HomeArrangement={order:HomeBodySection[];mostRead:boolean};
export const defaultHomeArrangement=():HomeArrangement=>({order:[...HOME_BODY_ORDER],mostRead:true});
export function parseHomeArrangement(raw:unknown):HomeArrangement{
 if(!raw||typeof raw!=='object'||Array.isArray(raw))throw Error('Invalid arrangement');
 const x=raw as Record<string,unknown>;
 if(Object.keys(x).length!==2||typeof x.mostRead!=='boolean'||!Array.isArray(x.order)||x.order.length!==HOME_BODY_ORDER.length||new Set(x.order).size!==HOME_BODY_ORDER.length||!x.order.every(k=>HOME_BODY_ORDER.includes(k)))throw Error('Invalid arrangement');
 return {order:[...x.order],mostRead:x.mostRead};
}
export function moveHomeSection(a:HomeArrangement,key:HomeBodySection,to:number):HomeArrangement{const from=a.order.indexOf(key);if(from<0||!Number.isInteger(to)||to<0||to>=a.order.length||from===to)return a;const order=[...a.order];order.splice(from,1);order.splice(to,0,key);return {...a,order};}
export function homeSectionLabel(key:HomeBodySection,locale:'en'|'es'){if(key==='lead')return locale==='es'?'Cuadrícula principal':'Lead news grid';if(key==='most_read')return locale==='es'?'Lo más leído':'Most Read';const item=HOME_SECTIONS.find(([k])=>k===key);return item?.[locale==='es'?2:1]??key;}
export function countArrangementChanges(a:HomeArrangement|null,b:HomeArrangement|null){return a&&b?(a.order.join(',')!==b.order.join(',')?1:0)+Number(a.mostRead!==b.mostRead):0;}
