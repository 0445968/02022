import {originalId} from './multimedia-originals.ts';
import {parsePublicStoryVideo} from './story-video-release.ts';
export type UnifiedVideo={storyId:string;releaseId:string;slug:string;title:string;description:string;language:'en'|'es';publishedAt:string;coverPath:string;hasCaptions:boolean};
const object=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==='object'&&!Array.isArray(v);
const text=(v:unknown,n:number):v is string=>typeof v==='string'&&v.length<=n;
export function parseUnifiedVideos(raw:unknown,format:'video'|'short'='video'):UnifiedVideo[]{
 if(!Array.isArray(raw)||raw.length>24)throw Error('Invalid video directory');
 const ids=new Set<string>();
 return raw.map(r=>{
  if(!object(r)||!originalId(r.storyId)||!originalId(r.releaseId)||ids.has(r.storyId)||!text(r.slug,300)||!r.slug.trim()||/[/?#\\\u0000-\u0020]/.test(r.slug)||r.slug==='.'||r.slug==='..'||!text(r.title,500)||!r.title.trim()||!text(r.description,12000)||!text(r.publishedAt,80)||!Number.isFinite(Date.parse(r.publishedAt))||(r.language!=='en'&&r.language!=='es'))throw Error('Invalid video');
  const release=parsePublicStoryVideo({storyId:r.storyId,releaseId:r.releaseId,format,language:r.language,files:r.files});
  const cover=release.files.find(f=>f.role==='cover');if(!cover)throw Error('Missing cover');
  ids.add(r.storyId);
  return {storyId:r.storyId,releaseId:r.releaseId,slug:r.slug,title:r.title,description:r.description,language:r.language,publishedAt:r.publishedAt,coverPath:cover.path,hasCaptions:release.files.some(f=>f.role==='captionEn'||f.role==='captionEs')};
 });
}
export function selectedVideo<T extends UnifiedVideo>(items:readonly T[],id:string|null){return items.find(v=>v.storyId===id)??items[0]??null;}
export function videoArticlePath(video:UnifiedVideo,locale:'en'|'es'){return '/'+locale+'/article/'+encodeURIComponent(video.slug);}
export function unifiedVideoDirectoryEnabled(env:Record<string,string|undefined>=process.env){return env.CT_UNIFIED_VIDEO_DIRECTORY_ENABLED==='true'&&env.VERCEL_ENV!=='production'&&env.VERCEL_TARGET_ENV!=='production'&&env.PCR_MODERN_PRODUCTION_APPROVED!=='true';}
