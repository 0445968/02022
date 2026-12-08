import {DRAFT_UUID} from './assigned-draft-contract';
import {MAX_AUDIO_BYTES,validAudioDuration} from './article-audio-preflight';
export const PRIVATE_AUDIO_MIME=['audio/mpeg','audio/wav','audio/x-wav'] as const;
export const AUDIO_RIGHTS=['owned','staff_created','licensed','public_domain','creative_commons'] as const;
export type AudioAsset={id:string;name:string;mime:string;bytes:number;duration:number;caption:string;credit:string;transcript:string;state:'reserved'|'pending'|'approved'|'rejected';mine:boolean;rights:string|null;expiresAt:string|null;embargoUntil:string|null};
export type AudioInventory={items:AudioAsset[];canReview:boolean;canUpload:boolean};
export const audioId=(v:unknown):v is string=>typeof v==='string'&&DRAFT_UUID.test(v);
export const privateAudioMime=(v:unknown):v is typeof PRIVATE_AUDIO_MIME[number]=>PRIVATE_AUDIO_MIME.some(m=>m===v);
export function validAudioPath(path:unknown,owner:string,id:string,mime:string){return audioId(owner)&&audioId(id)&&privateAudioMime(mime)&&path==='drafts/'+owner+'/'+id+(mime==='audio/mpeg'?'.mp3':'.wav');}
export function audioSignature(mime:string,bytes:Uint8Array){
 const ascii=(start:number,length:number)=>String.fromCharCode(...bytes.slice(start,start+length));
 if(mime==='audio/mpeg')return bytes.length>=10&&(ascii(0,3)==='ID3'||(bytes[0]===255&&(bytes[1]&0xe0)===0xe0&&(bytes[1]&0x06)!==0));
 return (mime==='audio/wav'||mime==='audio/x-wav')&&bytes.length>=12&&ascii(0,4)==='RIFF'&&ascii(8,4)==='WAVE';
}
export function parseAudioReserve(raw:unknown){
 if(!raw||typeof raw!=='object'||Array.isArray(raw))throw Error('Invalid audio');
 const r=raw as Record<string,unknown>;
 const str=(v:unknown,max:number,required=false)=>{if(typeof v!=='string'||v.length>max||v.includes('\u0000')||(required&&!v.trim()))throw Error('Invalid field');return v.trim();};
 if(!privateAudioMime(r.mime)||typeof r.bytes!=='number'||!Number.isSafeInteger(r.bytes)||r.bytes<1||r.bytes>MAX_AUDIO_BYTES||!validAudioDuration(r.duration))throw Error('Invalid audio');
 return {name:str(r.name,255,true),mime:r.mime,bytes:r.bytes,duration:r.duration,caption:str(r.caption,600),credit:str(r.credit,240),transcript:str(r.transcript,20000,true)};
}
