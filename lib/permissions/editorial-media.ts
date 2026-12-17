import {originalId} from './multimedia-originals.ts';
import {editorialSpec,validEditorialBody} from './editorial-formats.ts';
export const MEDIA_ROLES=['primary','cover','captionEn','captionEs'] as const;
export type MediaRole=typeof MEDIA_ROLES[number];
export type EditorialMedia=Partial<Record<MediaRole,string>>;
const obj=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==='object'&&!Array.isArray(v);
export function hasEditorialMedia(body:unknown):boolean{return obj(body)&&obj(body.attrs)&&Object.prototype.hasOwnProperty.call(body.attrs,'editorialMedia');}
export function isMediaFormat(format:string):boolean{return format==='video'||format==='short'||format==='audio';}
export function validEditorialMedia(body:unknown):boolean{
 if(!hasEditorialMedia(body))return true;
 if(!obj(body)||body.type!=='doc'||!obj(body.attrs)||!validEditorialBody(body)||!isMediaFormat(editorialSpec(body).format))return false;
 const refs=body.attrs.editorialMedia;
 if(!obj(refs)||refs.version!==1)return false;
 const entries=Object.entries(refs).filter(([k])=>k!=='version');
 return entries.length>0&&entries.length<=4&&entries.every(([k,v])=>(MEDIA_ROLES as readonly string[]).includes(k)&&originalId(v)&&v===v.toLowerCase())&&new Set(entries.map(([,v])=>v)).size===entries.length;
}
export function editorialMedia(body:unknown):EditorialMedia{
 if(!hasEditorialMedia(body))return {};
 if(!validEditorialMedia(body)||!obj(body)||!obj(body.attrs)||!obj(body.attrs.editorialMedia))throw Error('Invalid editorial media');
 const refs:EditorialMedia={};for(const k of MEDIA_ROLES){const v=body.attrs.editorialMedia[k];if(typeof v==='string')refs[k]=v;}
 return refs;
}
export function stripEditorialMedia(body:Record<string,unknown>):Record<string,unknown>{
 if(!obj(body.attrs)||!('editorialMedia'in body.attrs))return body;
 const attrs={...body.attrs};delete attrs.editorialMedia;
 const next={...body};if(Object.keys(attrs).length)next.attrs=attrs;else delete next.attrs;return next;
}
export function withEditorialMedia(body:Record<string,unknown>,refs:EditorialMedia):Record<string,unknown>{
 const clean=stripEditorialMedia(body);if(!Object.keys(refs).length)return clean;
 const next={...clean,attrs:{...(obj(clean.attrs)?clean.attrs:{}),editorialMedia:{version:1,...refs}}};
 if(!validEditorialMedia(next))throw Error('Invalid editorial media');return next;
}
export function preserveEditorialMedia(previous:unknown,next:Record<string,unknown>){
 return withEditorialMedia(next,editorialMedia(previous));
}
export function changeMediaRole(refs:EditorialMedia,role:MediaRole,id:string|null):EditorialMedia{
 const next={...refs};
 if(role==='primary'&&id!==refs.primary){delete next.cover;delete next.captionEn;delete next.captionEs;}
 if(id===null)delete next[role];else {if(!originalId(id))throw Error('Invalid media ID');if(Object.entries(next).some(([k,v])=>k!==role&&v===id))throw Error('Select a different file');next[role]=id;}
 return next;
}

export type LinkedRecordingSources={sourceTitle:string;sourceLanguage:'en'|'es';format:'video'|'short'|'audio';refs:EditorialMedia};
export function parseLinkedRecordingSources(raw:unknown):LinkedRecordingSources|null{
 if(raw===null)return null;
 if(!obj(raw)||typeof raw.sourceTitle!=='string'||!raw.sourceTitle.trim()||raw.sourceTitle.length>500||(raw.sourceLanguage!=='en'&&raw.sourceLanguage!=='es')||(raw.format!=='video'&&raw.format!=='short'&&raw.format!=='audio')||!obj(raw.refs))throw Error('Invalid linked recording');
 const refs=raw.refs;
 if(!originalId(refs.primary)||!originalId(refs.cover)||Object.keys(refs).length>4||!Object.entries(refs).every(([k,v])=>(MEDIA_ROLES as readonly string[]).includes(k)&&originalId(v)&&v===v.toLowerCase())||new Set(Object.values(refs)).size!==Object.keys(refs).length)throw Error('Invalid linked recording');
 return {sourceTitle:raw.sourceTitle,sourceLanguage:raw.sourceLanguage,format:raw.format,refs:refs as EditorialMedia};
}
