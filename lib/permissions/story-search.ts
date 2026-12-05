/** Literal search text, never PostgREST grammar or HTML. Keep query and highlighting aligned. */
export function normalizeStorySearch(value:string):string{
 return value.normalize('NFC').slice(0,160).replace(/[^\p{L}\p{N}\p{M}\s'\-]/gu,' ').replace(/\s+/g,' ').trim();
}
export function storySearchParts(value:string,query:string):{text:string;match:boolean}[]{
 const term=normalizeStorySearch(query);
 if(!term)return [{text:value,match:false}];
 const result:{text:string;match:boolean}[]=[];let offset=0;
 // The normalizer admits only literal letters, numbers, marks, spaces, apostrophes and hyphens.
 for(const found of value.matchAll(new RegExp(term,'giu'))){
  const i=found.index;
  if(i>offset)result.push({text:value.slice(offset,i),match:false});
  result.push({text:found[0],match:true});offset=i+found[0].length;
 }
 if(offset<value.length||!result.length)result.push({text:value.slice(offset),match:false});
 return result;
}
export function storySearchSnippet(value:string,query:string):string|undefined{
 const term=normalizeStorySearch(query);if(!term)return undefined;
 const found=new RegExp(term,'iu').exec(value);if(!found)return undefined;
 const start=Math.max(0,found.index-42),end=Math.min(value.length,found.index+found[0].length+64);
 return (start>0?'…':'')+value.slice(start,end)+(end<value.length?'…':'');
}
