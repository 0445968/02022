import {originalId} from './multimedia-originals.ts';
import {parsePublicStoryVideo} from './story-video-release.ts';
export type UnifiedEpisode={story_id:string;release_id:string;show_id:string;show_title:string;slug:string;title:string;description:string;language:'en'|'es';published_at:string;recording_path:string;mime:string;bytes:number;cover_path:string;season_number:number|null;episode_number:number|null;distributed:boolean};
const obj=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==='object'&&!Array.isArray(v);
const bounded=(v:unknown,n:number):v is string=>typeof v==='string'&&v.length<=n;
const number=(v:unknown,max:number)=>v===null||typeof v==='number'&&Number.isInteger(v)&&v>=1&&v<=max;
export function parseUnifiedEpisodes(raw:unknown):UnifiedEpisode[]{
 if(!Array.isArray(raw)||raw.length>100)throw Error('Invalid directory');
 const seen=new Set<string>();
 return raw.map(r=>{
  if(!obj(r)||!originalId(r.story_id)||!originalId(r.release_id)||!originalId(r.show_id)||seen.has(r.story_id)||!bounded(r.show_title,180)||!bounded(r.title,500)||!bounded(r.description,12000)||!bounded(r.slug,300)||!r.slug||/[/?#\\\u0000-\u0020]/.test(r.slug)||r.slug==='.'||r.slug==='..'||(r.language!=='en'&&r.language!=='es')||typeof r.published_at!=='string'||!Number.isFinite(Date.parse(r.published_at))||typeof r.bytes!=='number'||!Number.isSafeInteger(r.bytes)||r.bytes<1||r.bytes>52428800||typeof r.distributed!=='boolean'||!number(r.season_number,999)||!number(r.episode_number,9999)||typeof r.mime!=='string'||typeof r.cover_path!=='string')throw Error('Invalid episode');
  const coverMime=r.cover_path.endsWith('.jpg')?'image/jpeg':r.cover_path.endsWith('.png')?'image/png':'image/webp';
  const release=parsePublicStoryVideo({storyId:r.story_id,releaseId:r.release_id,format:'audio',language:r.language,files:[{role:'primary',path:r.recording_path,mime:r.mime},{role:'cover',path:r.cover_path,mime:coverMime}]});
  if(r.distributed&&!r.mime.startsWith('audio/'))throw Error('Invalid distribution');
  seen.add(r.story_id);
  return {story_id:r.story_id,release_id:r.release_id,show_id:r.show_id,show_title:r.show_title,slug:r.slug,title:r.title,description:r.description,language:r.language,published_at:r.published_at,recording_path:release.files[0].path,mime:r.mime,bytes:r.bytes,cover_path:r.cover_path,season_number:r.season_number as number|null,episode_number:r.episode_number as number|null,distributed:r.distributed};
 });
}
export const episodeArticlePath=(p:UnifiedEpisode)=>'/'+p.language+'/article/'+encodeURIComponent(p.slug);
export const episodeDeliveryPath=(p:UnifiedEpisode,kind:'media'|'artwork')=>'/en/podcasts/episode/'+p.story_id+'/'+kind;

/** Only the dedicated public feed projection may attach a canonical GUID. Its
 * selected story ID is still the one independently approved for distribution. */
export type UnifiedFeedEpisode=UnifiedEpisode&{feed_id:string};
export function parseUnifiedFeedEpisodes(raw:unknown,showId:string):UnifiedFeedEpisode[]{
 if(!originalId(showId)||!Array.isArray(raw))throw Error('Invalid feed');
 const episodes=parseUnifiedEpisodes(raw),seen=new Set<string>();
 return episodes.map((episode,i)=>{
  const row=raw[i];
  if(!obj(row)||!originalId(row.feed_id)||seen.has(row.feed_id)||!episode.distributed||episode.show_id!==showId)throw Error('Invalid feed identity');
  seen.add(row.feed_id);return {...episode,feed_id:row.feed_id};
 });
}
