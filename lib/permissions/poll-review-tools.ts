import {DRAFT_UUID} from './assigned-draft-contract';
import {parseStaffPollPage,type StaffPollPage} from './polls-contract';
export type PollBypassCommand={action:'publish_without_review';id:string;version:number;reason:string};
export function parsePollBypass(raw:unknown):PollBypassCommand{
 if(!raw||typeof raw!=='object'||Array.isArray(raw))throw Error('Invalid bypass');
 const r=raw as Record<string,unknown>;
 if(Object.keys(r).length!==4||r.action!=='publish_without_review'||typeof r.id!=='string'||!DRAFT_UUID.test(r.id)||typeof r.version!=='number'||!Number.isSafeInteger(r.version)||r.version<1||r.version>2147483647||typeof r.reason!=='string'||r.reason.trim().length<12||r.reason.trim().length>1000||/[\u0000-\u001f\u007f]/.test(r.reason))throw Error('Invalid bypass');
 return {action:r.action,id:r.id,version:r.version,reason:r.reason.trim()};
}
export function parsePollWorkspace(raw:unknown):{page:StaffPollPage;bypassIds:string[]}{
 if(!raw||typeof raw!=='object'||Array.isArray(raw))throw Error('Invalid workspace');
 const r=raw as Record<string,unknown>,page=parseStaffPollPage(r.page);
 if(Object.keys(r).length!==2||!Array.isArray(r.bypassIds)||new Set(r.bypassIds).size!==r.bypassIds.length||r.bypassIds.some(id=>typeof id!=='string'||!page.items.some(p=>p.id===id&&(p.status==='draft'||p.status==='in_review')))||r.bypassIds.length&&!page.canPublish)throw Error('Invalid bypass IDs');
 return {page,bypassIds:r.bypassIds as string[]};
}
