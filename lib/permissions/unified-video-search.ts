import {originalId} from './multimedia-originals.ts';
import {parseUnifiedVideos,type UnifiedVideo} from './unified-video-directory.ts';

export const VIDEO_SEARCH_PAGE_SIZE=24;
export const VIDEO_SEARCH_MAX_LENGTH=120;

/** Literal substring search. Escape SQL LIKE wildcard characters; no raw
 * PostgREST filter expressions or user-controlled sort/column names. */
export function videoSearchPattern(query:string):string{
 const term=query.trim();
 if(term.length>VIDEO_SEARCH_MAX_LENGTH)throw Error('Search is too long');
 return '%'+term.replace(/[\\%_]/g,c=>'\\'+c)+'%';
}
export function parseVideoSearchCandidates(raw:unknown){
 if(!Array.isArray(raw)||raw.length>VIDEO_SEARCH_PAGE_SIZE+1)throw Error('Invalid search page');
 const ids=raw.map(r=>{if(!r||typeof r!=='object'||!originalId(r.id))throw Error('Invalid search identity');return r.id as string;});
 if(new Set(ids).size!==ids.length)throw Error('Duplicate search identity');
 return {ids:ids.slice(0,VIDEO_SEARCH_PAGE_SIZE),hasMore:ids.length>VIDEO_SEARCH_PAGE_SIZE};
}

/** The stories query only discovers candidates. The existing curated-video
 * RPC is the authorization/projection boundary for released video metadata.
 * It may fill empty slots with unrelated recent videos; never expose those
 * as search results or let returned order override the search order. */
export async function resolveExactPublishedVideos(ids:readonly string[],read:(pins:string[])=>Promise<unknown>,format:'video'|'short'='video'):Promise<UnifiedVideo[]>{
 if(ids.length>VIDEO_SEARCH_PAGE_SIZE||ids.some(id=>!originalId(id))||new Set(ids).size!==ids.length)throw Error('Invalid video identities');
 const batches:string[][]=[];
 for(let i=0;i<ids.length;i+=6)batches.push(ids.slice(i,i+6));
 const results=await Promise.all(batches.map(async batch=>{
  const wanted=new Set(batch);
  return parseUnifiedVideos(await read(batch),format).filter(row=>wanted.has(row.storyId));
 }));
 const byId=new Map(results.flat().map(row=>[row.storyId,row]));
 return ids.flatMap(id=>{const row=byId.get(id);return row?[row]:[];});
}
