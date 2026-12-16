import {editorialSpec,validEditorialBody} from './editorial-formats.ts';
import {originalId} from './multimedia-originals.ts';
export const RELATION_KINDS=['related','coverage'] as const;
export type RelationKind=typeof RELATION_KINDS[number];
export type StoryRelation={storyId:string;kind:RelationKind};
export type EpisodeSeries={showId:string;season?:number;episode?:number};
export type EditorialRelationships={series?:EpisodeSeries;related?:StoryRelation[]};
const obj=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==='object'&&!Array.isArray(v);
const id=(v:unknown):v is string=>originalId(v)&&v===v.toLowerCase();
const number=(v:unknown,max:number)=>typeof v==='number'&&Number.isInteger(v)&&v>=1&&v<=max;
export function hasEditorialRelationships(body:unknown){return obj(body)&&obj(body.attrs)&&Object.hasOwn(body.attrs,'editorialRelationships');}
export function validEditorialRelationships(body:unknown,storyId?:string):boolean{
 if(!hasEditorialRelationships(body))return true;
 if(!obj(body)||body.type!=='doc'||!obj(body.attrs)||!validEditorialBody(body))return false;
 const r=body.attrs.editorialRelationships;
 if(!obj(r)||r.version!==1||Object.keys(r).some(k=>!['version','series','related'].includes(k))||Object.keys(r).length<2)return false;
 if(Object.hasOwn(r,'series')){
  const s=r.series;
  if(!obj(s)||editorialSpec(body).treatment!=='episode'||!id(s.showId)||Object.keys(s).some(k=>!['showId','season','episode'].includes(k))||(Object.hasOwn(s,'season')&&!number(s.season,999))||(Object.hasOwn(s,'episode')&&!number(s.episode,9999)))return false;
 }
 if(Object.hasOwn(r,'related')){
  const a=r.related;
  if(!Array.isArray(a)||a.length<1||a.length>12||!a.every(v=>obj(v)&&Object.keys(v).length===2&&id(v.storyId)&&v.storyId!==storyId&&(v.kind==='related'||v.kind==='coverage'))||new Set(a.map(v=>v.storyId)).size!==a.length)return false;
 }
 return true;
}
export function editorialRelationships(body:unknown):EditorialRelationships{
 if(!hasEditorialRelationships(body))return {};
 if(!validEditorialRelationships(body)||!obj(body)||!obj(body.attrs)||!obj(body.attrs.editorialRelationships))throw Error('Invalid editorial relationships');
 const {series,related}=body.attrs.editorialRelationships;
 return {...(series?{series:series as EpisodeSeries}:{}),...(related?{related:related as StoryRelation[]}:{})};
}
export function stripEditorialRelationships(body:Record<string,unknown>){
 if(!obj(body.attrs)||!Object.hasOwn(body.attrs,'editorialRelationships'))return body;
 const attrs={...body.attrs};delete attrs.editorialRelationships;const next={...body};if(Object.keys(attrs).length)next.attrs=attrs;else delete next.attrs;return next;
}
export function withEditorialRelationships(body:Record<string,unknown>,refs:EditorialRelationships,storyId?:string):Record<string,unknown>{
 const clean=stripEditorialRelationships(body),value={version:1,...(refs.series?{series:refs.series}:{}),...(refs.related?.length?{related:refs.related}:{})};
 if(Object.keys(value).length===1)return clean;
 const next={...clean,attrs:{...(obj(clean.attrs)?clean.attrs:{}),editorialRelationships:value}};
 if(!validEditorialRelationships(next,storyId))throw Error('Invalid editorial relationships');return next;
}
export function preserveEditorialRelationships(previous:unknown,next:Record<string,unknown>){return withEditorialRelationships(next,editorialRelationships(previous));}
export type RelationshipChoice={id:string;title:string};
export function parseRelationshipChoices(raw:unknown):{shows:RelationshipChoice[];stories:RelationshipChoice[]}{
 if(!obj(raw))throw Error('Relationship inventory unavailable');
 function list(v:unknown,max:number):RelationshipChoice[]{
  if(!Array.isArray(v)||v.length>max||!v.every(x=>obj(x)&&id(x.id)&&typeof x.title==='string'&&x.title.length<=500))throw Error('Invalid relationship inventory');
  return v.map(x=>({id:x.id,title:x.title}));
 }
 return {shows:list(raw.shows,50),stories:list(raw.stories,42)};
}
