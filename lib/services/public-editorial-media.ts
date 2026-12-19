import 'server-only';
import {safeAvatar} from '@/lib/permissions/reader-account-contract';
import {sharedAvatar} from '@/lib/permissions/shared-avatar';
import type {SupabaseClient} from '@supabase/supabase-js';
import {createDataClient} from '@/lib/db/supabase-data';
import {imageReferences,projectPublicBody,safeImageUrl} from '@/lib/permissions/public-content-contract';
import {publicMediaPresentationUrl,remapApprovedPublicBody} from '@/lib/permissions/public-media-delivery';
export const securePublicMedia=()=>process.env.CT_STAFF_ACCESS_V2_ENABLED==='true';
// Deliberately OFF until the private media-origin bucket and validated byte copy exist.
const privateDelivery=()=>process.env.CT_PRIVATE_PUBLIC_MEDIA_DELIVERY_ENABLED==='true'&&process.env.CT_PRIVATE_MEDIA_BUCKET==='media-origin';
export function publicImageSelection(select:string):string{
 return securePublicMedia()?select.replace(/featured_image:media_assets!stories_featured_image_id_fkey\s*\(\s*id,\s*url,\s*alt_text\s*\)/g,'featured_image_id'):select;
}
export async function publicImageMap(ids:readonly string[]){
 const result=new Map<string,{id:string;url:string;alt_text:string}>();
 if(!ids.length)return result;
 const db=createDataClient() as unknown as SupabaseClient;
 const {data,error}=await db.from('media_public_assets').select('id,url,alt_text').in('id',[...new Set(ids)]);
 if(error)return result;
 for(const row of data??[]){if(typeof row.id==='string'&&safeImageUrl(row.url)){const url=publicMediaPresentationUrl(row.id,row.url,process.env.NEXT_PUBLIC_SUPABASE_URL??'',privateDelivery());if(url)result.set(row.id,{id:row.id,url,alt_text:typeof row.alt_text==='string'?row.alt_text:''});}}
 return result;
}
export async function hydratePublicEditorialImages<T extends {featured_image_id?:string|null;featured_image?:unknown}>(rows:T[]):Promise<T[]>{
 if(!securePublicMedia())return rows;
 const media=await publicImageMap(rows.map(r=>r.featured_image_id).filter((id):id is string=>typeof id==='string'));
 return rows.map(r=>({...r,featured_image:media.get(r.featured_image_id??'')??null}));
}
export async function safePublishedBody(body:unknown){
 const db=createDataClient() as unknown as SupabaseClient,urls=imageReferences(body),allowed=new Map<string,string>();
 // Bound PostgREST URL lengths, and suppress unverified legacy images.
 for(let i=0;i<urls.length;i+=5){const {data,error}=await db.from('media_public_assets').select('id,url').in('url',urls.slice(i,i+5));if(!error)for(const row of data??[])if(safeImageUrl(row.url)&&typeof row.id==='string')allowed.set(row.url,row.id);}
 return remapApprovedPublicBody(projectPublicBody(body,allowed),allowed,process.env.NEXT_PUBLIC_SUPABASE_URL??'',privateDelivery());
}
type DisplayLink={editorial_profile_id:string;legacy_account_id:string;display_account_id:string};
/** Optional public presentation association, never used to grant access or change attribution. */
async function readDisplayLinks(ids:readonly string[]){
 const result=new Map<string,DisplayLink>();
 if(!ids.length)return result;
 const db=createDataClient() as unknown as SupabaseClient;
 const keys=[...new Set(ids)];
 const [legacy,display]=await Promise.all([
  db.from('author_display_links').select('editorial_profile_id,legacy_account_id,display_account_id').in('legacy_account_id',keys),
  db.from('author_display_links').select('editorial_profile_id,legacy_account_id,display_account_id').in('display_account_id',keys)
 ]);
 if(legacy.error||display.error)return result;
 for(const row of [...(legacy.data??[]),...(display.data??[])] as DisplayLink[]){
  if(typeof row.editorial_profile_id==='string'&&typeof row.legacy_account_id==='string'&&typeof row.display_account_id==='string'){
   result.set(row.legacy_account_id,row);result.set(row.display_account_id,row);
  }
 }
 return result;
}
/** Read only the existing public reader projection; never expose private profiles. */
export async function publicReaderAvatarMap(ids:readonly string[],links?:Map<string,DisplayLink>){
 const result=new Map<string,string>();
 if(!ids.length)return result;
 const associations=links??await readDisplayLinks(ids);
 const db=createDataClient();
 const keys=[...new Set(ids.map(id=>associations.get(id)?.display_account_id??id))];
 const {data,error}=await db.from('reader_public_profiles').select('id,avatar_url').in('id',keys);
 if(error)return result;
 const choices=new Map<string,string>();
 for(const row of data??[]){const avatar=safeAvatar(row.avatar_url);if(avatar&&(!avatar.startsWith('/api/reader-avatar/')||process.env.CT_READER_AVATAR_V2_ENABLED==='true'))choices.set(row.id,avatar);}
 for(const id of ids){const choice=choices.get(associations.get(id)?.display_account_id??id);if(choice)result.set(id,choice);}
 return result;
}
export async function readPublicBylines(ids:readonly string[]){
 const result=new Map<string,{id:string;bylineName:string;editorialTitle:string|null;headshot:{url:string}|null;fallbackHeadshot:string|null}>();
 if(!ids.length)return result;
 const links=await readDisplayLinks(ids);
 const db=createDataClient();
 const keys=[...new Set(ids.map(id=>links.get(id)?.legacy_account_id??id))];
 const {data,error}=await db.from('editorial_profiles').select('id,account_id,byline_name,editorial_title,headshot_media_id,byline_status').in('account_id',keys).in('byline_status',['active','former']);
 if(error)return result;
 const [media,readerAvatars]=await Promise.all([publicImageMap((data??[]).map(row=>row.headshot_media_id).filter((id):id is string=>typeof id==='string')),publicReaderAvatarMap(ids,links)]);
 const byAccount=new Map((data??[]).map(row=>[row.account_id,row]));
 for(const id of ids){
  const link=links.get(id),row=byAccount.get(link?.legacy_account_id??id);
  if(!row||(link&&link.editorial_profile_id!==row.id))continue;
  const fallbackHeadshot=media.get(row.headshot_media_id??'')?.url??null;
  result.set(id,{id:row.id,bylineName:row.byline_name,editorialTitle:row.editorial_title,headshot:{url:sharedAvatar(readerAvatars.get(id),fallbackHeadshot)},fallbackHeadshot});
 }
 return result;
}

export async function readSharedAvatarUrls(ids:readonly string[]){
 const [bylines,readerAvatars]=await Promise.all([readPublicBylines(ids),publicReaderAvatarMap(ids)]);
 return new Map(ids.map(id=>[id,bylines.get(id)?.headshot?.url??sharedAvatar(readerAvatars.get(id),null)]));
}
export async function readOwnAvatarFallback(id:string){
 return (await readPublicBylines([id])).get(id)?.fallbackHeadshot??null;
}
