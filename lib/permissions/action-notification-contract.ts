import {DRAFT_UUID,isDraftTimestamp} from './assigned-draft-contract';
export const ACTION_SOURCES=['polls','comments','work'] as const;
export type ActionSource=typeof ACTION_SOURCES[number];
export type ActionKey={source:ActionSource;id:string};
export type ActionCommand=ActionKey&{revision:number};
export type ActionReceipt=ActionCommand&{readAt:string|null};
function obj(v:unknown,keys:string[]):Record<string,unknown>{
 if(!v||typeof v!=='object'||Array.isArray(v)||Object.keys(v).length!==keys.length||!keys.every(k=>Object.prototype.hasOwnProperty.call(v,k)))throw Error('Invalid receipt fields');
 return v as Record<string,unknown>;
}
export function actionSource(v:unknown):v is ActionSource{return ACTION_SOURCES.some(s=>s===v);}
function key(r:Record<string,unknown>):ActionKey{
 if(!actionSource(r.source)||typeof r.id!=='string'||!DRAFT_UUID.test(r.id))throw Error('Invalid item');
 return {source:r.source,id:r.id.toLowerCase()};
}
export function parseActionCommand(v:unknown):ActionCommand{
 const r=obj(v,['source','id','revision']),k=key(r);
 if(typeof r.revision!=='number'||!Number.isSafeInteger(r.revision)||r.revision<1||r.revision>2147483647)throw Error('Invalid revision');
 return {...k,revision:r.revision};
}
export const receiptKey=(k:ActionKey)=>k.source+':'+k.id;
export function parseActionReceipt(v:unknown):ActionReceipt{
 const r=obj(v,['source','id','revision','readAt']),c=parseActionCommand({source:r.source,id:r.id,revision:r.revision});
 if(r.readAt!==null&&!isDraftTimestamp(r.readAt))throw Error('Invalid read time');
 return {...c,readAt:r.readAt as string|null};
}
export function parseActionReceipts(v:unknown,requested:ActionKey[]):ActionReceipt[]{
 if(!Array.isArray(v)||v.length>requested.length||requested.length>50)throw Error('Invalid receipt list');
 const permitted=new Set(requested.map(receiptKey)),seen=new Set<string>();
 return v.map(value=>{const r=parseActionReceipt(value),k=receiptKey(r);if(!permitted.has(k)||seen.has(k))throw Error('Unexpected receipt');seen.add(k);return r;});
}
