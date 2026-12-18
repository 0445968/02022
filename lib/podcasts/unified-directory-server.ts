import 'server-only';
import {createClient} from '@supabase/supabase-js';
import {parseUnifiedEpisodes,parseUnifiedFeedEpisodes,type UnifiedEpisode} from '@/lib/permissions/unified-podcast-directory';
import {STORY_VIDEO_BUCKET} from '@/lib/permissions/story-video-release';
export const unifiedPodcastDirectoryEnabled=()=>process.env.CT_UNIFIED_PODCAST_DIRECTORY_ENABLED==='true'&&process.env.VERCEL_ENV!=='production'&&process.env.VERCEL_TARGET_ENV!=='production'&&process.env.PCR_MODERN_PRODUCTION_APPROVED!=='true';
export async function readUnifiedDirectory(showId:string|null=null,storyId:string|null=null,locale?:'en'|'es'){
 if(!unifiedPodcastDirectoryEnabled())return null;
 const db=createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!,process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,{auth:{persistSession:false,autoRefreshToken:false}});
 const {data,error}=locale&&!storyId?await db.rpc('read_unified_localized_podcasts',{p_show:showId,p_locale:locale}):await db.rpc('read_unified_podcast_directory',{p_show:showId,p_story:storyId});
 if(error)throw Error('Podcast directory unavailable');
 const episodes=parseUnifiedEpisodes(data);
 return {episodes,db,bucket:db.storage.from(STORY_VIDEO_BUCKET)};
}
export function findUnifiedEpisode(episodes:UnifiedEpisode[],id:string){return episodes.find(p=>p.story_id===id);}

export async function readUnifiedFeed(showId:string){
 if(!unifiedPodcastDirectoryEnabled())return null;
 const db=createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!,process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,{auth:{persistSession:false,autoRefreshToken:false}});
 const {data,error}=await db.rpc('read_unified_podcast_feed',{p_show:showId});
 if(error)throw Error('Podcast feed unavailable');
 return {episodes:parseUnifiedFeedEpisodes(data,showId),db};
}
