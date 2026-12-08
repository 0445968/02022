import {DRAFT_UUID} from './assigned-draft-contract';
export const SEARCH_KINDS=['stories','media','assignments','comments'] as const;
export type SearchKind=typeof SEARCH_KINDS[number];
export type SearchHit={id:string;title:string;kind:SearchKind;href:string};
export type SearchGroup={kind:SearchKind;items:SearchHit[];partial:boolean;unavailable:boolean};
export function normalizeNewsroomSearch(value:unknown):string|null{
 if(typeof value!=='string'||value.length>120||/[\u0000-\u001f\u007f]/.test(value))return null;
 const q=value.normalize('NFC').replace(/[^\p{L}\p{N}\s.-]/gu,' ').trim().replace(/\s+/g,' ');
 return q.length>=2&&/[\p{L}\p{N}]/u.test(q)?q:null;
}
export function searchHref(kind:SearchKind,id:string,storyId?:string,mode?:'team'|'personal',query?:string){
 if(!DRAFT_UUID.test(id))throw Error('Invalid search id');
 if(kind==='stories')return '/newsroom/stories/'+id+'/preview';
 if(kind==='media')return '/newsroom/media?search='+encodeURIComponent(query??'')+'&asset='+id;
 if(kind==='assignments')return '/newsroom/assignments?mode='+(mode==='team'?'team':'personal')+'&id='+id;
 if(!storyId||!DRAFT_UUID.test(storyId))throw Error('Invalid comment story');
 return '/newsroom/comments?view=article&status=all&storyId='+storyId+'&commentId='+id;
}
export function parseSearchGroups(raw:unknown):SearchGroup[]{
 if(!Array.isArray(raw)||raw.length>4)throw Error('Invalid groups');
 const seen=new Set<string>();
 return raw.map(g=>{
  if(!g||!SEARCH_KINDS.includes(g.kind)||seen.has(g.kind)||typeof g.partial!=='boolean'||typeof g.unavailable!=='boolean'||!Array.isArray(g.items)||g.items.length>5||(g.unavailable&&g.items.length))throw Error('Invalid group');
  seen.add(g.kind);
  const ids=new Set<string>();
  for(const i of g.items){
   if(!i||i.kind!==g.kind||!DRAFT_UUID.test(i.id)||ids.has(i.id)||typeof i.title!=='string'||!i.title.trim()||i.title.length>500||typeof i.href!=='string'||i.href.length>700||!i.href.startsWith('/newsroom/')||/[\u0000-\u001f\u007f\\]/.test(i.href)||i.href.startsWith('//'))throw Error('Invalid result');
   const u=new URL(i.href,'https://search.invalid');
   const correct=g.kind==='stories'?u.pathname==='/newsroom/stories/'+i.id+'/preview'&&!u.search:g.kind==='media'?u.pathname==='/newsroom/media'&&u.searchParams.get('asset')===i.id:g.kind==='assignments'?u.pathname==='/newsroom/assignments'&&u.searchParams.get('id')===i.id&&['team','personal'].includes(u.searchParams.get('mode')??''):u.pathname==='/newsroom/comments'&&u.searchParams.get('commentId')===i.id&&DRAFT_UUID.test(u.searchParams.get('storyId')??'');
   if(!correct||u.hash||u.origin!=='https://search.invalid')throw Error('Invalid destination');
   ids.add(i.id);
  }
  return g as SearchGroup;
 });
}
