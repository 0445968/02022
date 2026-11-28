export const proposalFields=['headline','shortTitle','subheadline','summary','seoTitle','seoDescription','imageCaption'] as const;
export type ProposalField=typeof proposalFields[number]| `body:${string}`;
export type ProposalComparison={requestId:string;sourceId:string;targetId:string;sourceFingerprint:string;targetFingerprint:string;fields:{field:ProposalField;current:string|null;proposed:string}[]};
export type ProposalApply={requestId:string;fields:ProposalField[];reason:string;confirmed:true};
const uuid=(v:unknown):v is string=>typeof v==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(v);
const hash=(v:unknown):v is string=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v);
const field=(v:unknown):v is ProposalField=>typeof v==='string'&&((proposalFields as readonly string[]).includes(v)||/^body:(0|[1-9][0-9]{0,2})(\.(0|[1-9][0-9]{0,2})){0,19}$/.test(v));
const obj=(v:unknown):Record<string,unknown>=>{if(!v||typeof v!=='object'||Array.isArray(v))throw Error('Invalid proposal');return v as Record<string,unknown>;};
const exact=(v:Record<string,unknown>,keys:string[])=>Object.keys(v).length===keys.length&&keys.every(k=>Object.hasOwn(v,k));
export function parseProposalComparison(raw:unknown,id:string):ProposalComparison|null{
 if(raw===null)return null;const v=obj(raw);if(!exact(v,['requestId','sourceId','targetId','sourceFingerprint','targetFingerprint','fields'])||!uuid(v.requestId)||!uuid(v.sourceId)||v.sourceId!==id||!uuid(v.targetId)||v.targetId===id||!hash(v.sourceFingerprint)||!hash(v.targetFingerprint)||!Array.isArray(v.fields)||v.fields.length>107)throw Error('Invalid comparison');
 const seen=new Set<string>();
 const fields=v.fields.map((r:unknown)=>{const x=obj(r);if(!exact(x,['field','current','proposed'])||!field(x.field)||seen.has(x.field)||(x.current!==null&&(typeof x.current!=='string'||x.current.length>12000))||typeof x.proposed!=='string'||!x.proposed.trim()||x.proposed.length>6000||x.current===x.proposed)throw Error('Invalid comparison field');seen.add(x.field);return {field:x.field,current:x.current as string|null,proposed:x.proposed};});
 return {requestId:v.requestId,sourceId:v.sourceId,targetId:v.targetId,sourceFingerprint:v.sourceFingerprint,targetFingerprint:v.targetFingerprint,fields};
}
export function parseProposalApply(raw:unknown):ProposalApply{const v=obj(raw);if(!exact(v,['requestId','fields','reason','confirmed'])||!uuid(v.requestId)||!Array.isArray(v.fields)||v.fields.length<1||v.fields.length>107||!v.fields.every(field)||new Set(v.fields).size!==v.fields.length||typeof v.reason!=='string'||v.reason.trim().length<12||v.reason.length>500||/[\u0000-\u001f\u007f]/.test(v.reason)||v.confirmed!==true)throw Error('Invalid application');return {requestId:v.requestId,fields:v.fields as ProposalField[],reason:v.reason.trim(),confirmed:true};}
