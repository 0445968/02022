import {DRAFT_UUID} from './assigned-draft-contract.ts';
export type QuickLink={id:string;name:string;url:string;logo:string|null;scope:'personal'|'shared';revision:number};
export type QuickLinks={canManageShared:boolean;items:QuickLink[]};
export type QuickLinkCommand=QuickLink&{action:'create'|'update'|'delete'};
export function safeQuickUrl(value:unknown):value is string{
 if(typeof value!=='string'||value.length>2048||!value.startsWith('https://')||/[\s\u0000-\u001f\u007f\\]/.test(value))return false;
 try{const u=new URL(value);return u.protocol==='https:'&&!!u.hostname&&!u.username&&!u.password&&/^[A-Za-z0-9.-]+$/.test(u.hostname);}catch{return false;}
}
export function safeQuickLogo(value:unknown):value is string|null{return value===null||typeof value==='string'&&value.length<=22000&&/^data:image\/png;base64,iVBORw0KGgo[A-Za-z0-9+/]*={0,2}$/.test(value);}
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
