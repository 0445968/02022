import {parseTerminologyEntries,type TerminologyEntry} from './translation-terminology-contract.ts';
export type TerminologyGuidance={revision:number;sourceFingerprint:string;entries:TerminologyEntry[];truncated:boolean};
export function parseTerminologyGuidance(raw:unknown,expected:string):TerminologyGuidance{
 if(!raw||typeof raw!=='object'||Array.isArray(raw))throw Error('Invalid terminology guidance');
 const x=raw as Record<string,unknown>;
 if(Object.keys(x).length!==4||!['revision','sourceFingerprint','entries','truncated'].every(k=>Object.hasOwn(x,k))||!Number.isSafeInteger(x.revision)||typeof x.revision!=='number'||x.revision<0||x.revision>=2147483647||typeof x.sourceFingerprint!=='string'||!/^[a-f0-9]{64}$/.test(x.sourceFingerprint)||x.sourceFingerprint!==expected||typeof x.truncated!=='boolean'||!Array.isArray(x.entries)||x.entries.length>100||(x.truncated&&x.entries.length!==100))throw Error('Invalid terminology guidance');
 return {revision:x.revision,sourceFingerprint:x.sourceFingerprint,entries:parseTerminologyEntries(x.entries),truncated:x.truncated};
}
