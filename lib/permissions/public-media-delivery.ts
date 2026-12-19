/** Pure public-media routing rules. No private keys or database access. */
export const PUBLIC_MEDIA_DELIVERY_PREFIX='/api/public-media/';
const ID=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const STORAGE_PREFIX='/storage/v1/object/public/media/';
export function publicMediaId(id:unknown):id is string{
 return typeof id==='string'&&ID.test(id);
}
/** Never accept a URL/path supplied by the request: use an approved projection row. */
export function canonicalMediaStoragePath(raw:unknown,supabaseOrigin:unknown):string|null{
 if(typeof raw!=='string'||typeof supabaseOrigin!=='string'||raw.length>4096)return null;
 // URL parsing normalizes ./ and ../ before pathname is exposed. Reject them
 // in the ORIGINAL input, including percent-encoded dot-segments, first.
 if(/(?:\/|%2f)(?:\.|%2e){1,2}(?:\/|%2f|$)/i.test(raw))return null;
 try{
  const host=new URL(supabaseOrigin),url=new URL(raw);
  if(!['https:','http:'].includes(host.protocol)||url.origin!==host.origin||
     url.username||url.password||url.search||url.hash||
     !url.pathname.startsWith(STORAGE_PREFIX))return null;
  const path=url.pathname.slice(STORAGE_PREFIX.length);
  // Restrict the first private cutover to canonical, plain storage keys;
  // encoded path segments, traversal, empty segments and control bytes fail closed.
  if(!path||path.length>512||!/^[A-Za-z0-9_.~/-]+$/.test(path)||
     path.split('/').some(p=>!p||p==='.'||p==='..'))return null;
  return path;
 }catch{return null;}
}
export function publicMediaPresentationUrl(
 id:unknown,canonicalUrl:unknown,supabaseOrigin:string,enabled:boolean
):string|null{
 if(!enabled)return typeof canonicalUrl==='string'?canonicalUrl:null;
 if(!publicMediaId(id)||!canonicalMediaStoragePath(canonicalUrl,supabaseOrigin))return null;
 return PUBLIC_MEDIA_DELIVERY_PREFIX+id;
}
/** Rewrite ONLY image nodes already authorized by projectPublicBody. */
export function remapApprovedPublicBody(
 body:Record<string,unknown>, approved:ReadonlyMap<string,string>,supabaseOrigin:string,enabled:boolean
):Record<string,unknown>{
 if(!enabled)return body;
 function visit(value:unknown,depth:number):unknown{
  if(depth>64||!value||typeof value!=='object'||Array.isArray(value))return value;
  const node=value as Record<string,unknown>;
  if(node.type==='image'){
   const attrs=node.attrs;
   if(!attrs||typeof attrs!=='object'||Array.isArray(attrs))return null;
   const source=(attrs as Record<string,unknown>).src;
   const id=typeof source==='string'?approved.get(source):undefined;
   const url=publicMediaPresentationUrl(id,source,supabaseOrigin,true);
   return url?{...node,attrs:{...attrs,src:url}}:null;
  }
  if(!Array.isArray(node.content))return node;
  return {...node,content:node.content.map(x=>visit(x,depth+1)).filter(x=>x!==null)};
 }
 return (visit(body,0)??{type:'doc',content:[]}) as Record<string,unknown>;
}

/** Apply the same private delivery switch to article and listing projections. */
export function projectedStoryImage<T extends {id:unknown;url:unknown}>(
 row:T|null, origin:string, enabled:boolean
){
 if(!row)return null;
 const url=publicMediaPresentationUrl(row.id,row.url,origin,enabled);
 return url?{...row,url}:null;
}
