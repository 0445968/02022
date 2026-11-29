export type OwnerEditorialControls={revision:number;editorialEnabled:boolean;pollBypassEnabled:boolean};
export type OwnerEditorialCommand={expectedRevision:number;editorialEnabled:boolean;pollBypassEnabled:boolean;reason:string};
function obj(raw:unknown){if(!raw||typeof raw!=='object'||Array.isArray(raw))throw Error('Invalid controls');return raw as Record<string,unknown>;}
const revision=(v:unknown):v is number=>typeof v==='number'&&Number.isSafeInteger(v)&&v>=0&&v<2147483647;
export function parseOwnerEditorialControls(raw:unknown):OwnerEditorialControls{
 const r=obj(raw);if(Object.keys(r).length!==3||!revision(r.revision)||typeof r.editorialEnabled!=='boolean'||typeof r.pollBypassEnabled!=='boolean')throw Error('Invalid controls');
 return {revision:r.revision,editorialEnabled:r.editorialEnabled,pollBypassEnabled:r.pollBypassEnabled};
}
export function parseOwnerEditorialCommand(raw:unknown):OwnerEditorialCommand{
 const r=obj(raw);if(Object.keys(r).length!==4||!revision(r.expectedRevision)||typeof r.editorialEnabled!=='boolean'||typeof r.pollBypassEnabled!=='boolean'||typeof r.reason!=='string'||r.reason.trim().length<12||r.reason.length>1000||/[\u0000-\u001f\u007f]/.test(r.reason))throw Error('Invalid controls');
 return {expectedRevision:r.expectedRevision,editorialEnabled:r.editorialEnabled,pollBypassEnabled:r.pollBypassEnabled,reason:r.reason.trim()};
}
