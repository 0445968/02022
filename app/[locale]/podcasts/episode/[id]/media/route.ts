import {unifiedPodcastDirectoryEnabled,readUnifiedDirectory,findUnifiedEpisode} from '@/lib/podcasts/unified-directory-server';
import {readDistributedPodcasts,noStore} from '@/lib/podcasts/distribution-server';
import {validPodcastId} from '@/lib/podcasts/rss';
export const dynamic='force-dynamic';
async function serve(_request:Request,{params}:{params:Promise<{locale:string;id:string}>}){
 const {locale,id}=await params;
 if(locale!=='en'||!validPodcastId(id))return new Response(null,{status:404,headers:noStore});
 try{
 if(unifiedPodcastDirectoryEnabled()){
  if(process.env.CT_PODCAST_DISTRIBUTION_ENABLED!=='true')return new Response(null,{status:404,headers:noStore});
  const data=await readUnifiedDirectory(null,id),p=data&&findUnifiedEpisode(data.episodes,id);
  if(!data||!p?.distributed)return new Response(null,{status:404,headers:noStore});
  const {data:signed,error}=await data.bucket.createSignedUrl(p.recording_path,300);
  if(error||!signed?.signedUrl)throw Error('Recording unavailable');
  return new Response(null,{status:307,headers:{...noStore,Location:signed.signedUrl}});
 }
 const data=await readDistributedPodcasts();
 const episode=data?.episodes.find(p=>p.episode_id===id);
 if(!data||!episode)return new Response(null,{status:404,headers:noStore});
 const {data:signed,error}=await data.bucket.createSignedUrl(episode.recording_path,300);
 if(error||!signed?.signedUrl)throw Error('Recording unavailable');
 return new Response(null,{status:307,headers:{...noStore,Location:signed.signedUrl}});
 }catch{return new Response(null,{status:503,headers:noStore});}
}
export const GET=serve;
export const HEAD=serve;
