import {DRAFT_UUID} from './assigned-draft-contract.ts';
export type QuickLink={id:string;name:string;url:string;logo:string|null;scope:'personal'|'shared';revision:number};
export type QuickLinks={canManageShared:boolean;items:QuickLink[]};
export type QuickLinkCommand=QuickLink&{action:'create'|'update'|'delete'};
export type QuickLinkOrder={action:'reorder';scope:QuickLink['scope'];items:Pick<QuickLink,'id'|'revision'>[]};
export type QuickLinkMutation=QuickLinkCommand|QuickLinkOrder;
export const QUICK_LOGO_INPUT_LIMIT=5*1024*1024;
export const QUICK_LOGO_EDGE_LIMIT=4096;
export const QUICK_LOGO_DATA_LIMIT=100000;
export const QUICK_LOGO_OUTPUT_EDGE=128;
export function safeQuickUrl(value:unknown):value is string{
 if(typeof value!=='string'||value.length>2048||!value.startsWith('https://')||/[\s\u0000-\u001f\u007f\\]/.test(value))return false;
 try{const u=new URL(value);return u.protocol==='https:'&&!!u.hostname&&!u.username&&!u.password&&/^[A-Za-z0-9.-]+$/.test(u.hostname);}catch{return false;}
}
export function safeQuickLogo(value:unknown):value is string|null{return value===null||typeof value==='string'&&value.length<=QUICK_LOGO_DATA_LIMIT&&/^data:image\/png;base64,iVBORw0KGgo[A-Za-z0-9+/]*={0,2}$/.test(value);}
function record(v:unknown,keys:string[]){if(!v||typeof v!=='object'||Array.isArray(v)||Object.keys(v).length!==keys.length||!keys.every(k=>Object.prototype.hasOwnProperty.call(v,k)))throw Error('Invalid fields');return v as Record<string,unknown>;}
function item(raw:unknown,min:number):QuickLink{
 const r=record(raw,['id','name','url','logo','scope','revision']);
 if(typeof r.id!=='string'||!DRAFT_UUID.test(r.id)||typeof r.name!=='string'||!r.name.trim()||r.name.trim().length>80||/[\u0000-\u001f\u007f]/.test(r.name)||!safeQuickUrl(r.url)||!safeQuickLogo(r.logo)||(r.scope!=='personal'&&r.scope!=='shared')||typeof r.revision!=='number'||!Number.isSafeInteger(r.revision)||r.revision<min||r.revision>2147483647)throw Error('Invalid link');
 return {id:r.id,name:r.name.trim(),url:r.url,logo:r.logo,scope:r.scope,revision:r.revision};
}
export function parseQuickLinks(raw:unknown):QuickLinks{
 const r=record(raw,['canManageShared','items']);if(typeof r.canManageShared!=='boolean'||!Array.isArray(r.items)||r.items.length>24)throw Error('Invalid links');
 const items=r.items.map(i=>item(i,1));if(new Set(items.map(i=>i.id)).size!==items.length||items.filter(i=>i.scope==='shared').length>12||items.filter(i=>i.scope==='personal').length>12)throw Error('Invalid list');
 return {canManageShared:r.canManageShared,items};
}
export function parseQuickLinkCommand(raw:unknown):QuickLinkCommand{
 const r=record(raw,['id','name','url','logo','scope','revision','action']);const {action,...rest}=r;
 if(action!=='create'&&action!=='update'&&action!=='delete')throw Error('Invalid action');
 const link=item(rest,action==='create'?0:1);if(action==='create'&&link.revision!==0)throw Error('Invalid revision');
 return {...link,action};
}

/** Reorder only a complete current scope, never a mixed or partial list. */
export function parseQuickLinkMutation(raw:unknown):QuickLinkMutation{
 if(!raw||typeof raw!=='object'||!('action' in raw)||raw.action!=='reorder')return parseQuickLinkCommand(raw);
 const r=record(raw,['action','scope','items']);
 if((r.scope!=='personal'&&r.scope!=='shared')||!Array.isArray(r.items)||r.items.length<2||r.items.length>12)throw Error('Invalid order');
 const items=r.items.map(v=>{const i=record(v,['id','revision']);if(typeof i.id!=='string'||!DRAFT_UUID.test(i.id)||typeof i.revision!=='number'||!Number.isSafeInteger(i.revision)||i.revision<1||i.revision>=2147483647)throw Error('Invalid order item');return {id:i.id,revision:i.revision};});
 if(new Set(items.map(i=>i.id.toLowerCase())).size!==items.length)throw Error('Duplicate link');
 return {action:'reorder',scope:r.scope,items};
}
export function moveQuickLink(data:QuickLinks,from:string,to:string):QuickLinkOrder|null{
 const source=data.items.find(i=>i.id===from),target=data.items.find(i=>i.id===to);
 if(!source||!target||from===to||source.scope!==target.scope||(source.scope==='shared'&&!data.canManageShared))return null;
 const rows=data.items.filter(i=>i.scope===source.scope),a=rows.findIndex(i=>i.id===from),b=rows.findIndex(i=>i.id===to);
 rows.splice(a,1);rows.splice(b,0,source);
 return {action:'reorder',scope:source.scope,items:rows.map(({id,revision})=>({id,revision}))};
}
