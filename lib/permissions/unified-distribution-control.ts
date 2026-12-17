import {originalId} from './multimedia-originals.ts';
export type DistributionState={allowed:false}|{allowed:true;available:false}|{allowed:true;available:true;releaseId:string;approved:boolean;reason:string|null;updatedAt:string|null};
export function distributionReason(value:string){const v=value.trim();return v.length>=12&&v.length<=1000&&!/[\x00-\x1f\x7f]/.test(v);}
export function parseUnifiedDistribution(raw:unknown):DistributionState{
 if(!raw||typeof raw!=='object'||Array.isArray(raw))throw Error('Invalid distribution response');
 const x=raw as Record<string,unknown>;
 if(x.allowed===false)return {allowed:false};
 if(x.allowed!==true)throw Error('Invalid distribution response');
 if(x.available===false)return {allowed:true,available:false};
 if(x.available!==true||!originalId(x.releaseId)||typeof x.approved!=='boolean'||(x.reason!==null&&(typeof x.reason!=='string'||!distributionReason(x.reason)))||(x.updatedAt!==null&&(typeof x.updatedAt!=='string'||!Number.isFinite(Date.parse(x.updatedAt)))))throw Error('Invalid distribution response');
 return {allowed:true,available:true,releaseId:x.releaseId,approved:x.approved,reason:x.reason as string|null,updatedAt:x.updatedAt as string|null};
}
