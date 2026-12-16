import {parseDistributionMetadata} from '@/lib/podcasts/distribution-metadata';
import {readDistributedPodcasts,noStore} from '@/lib/podcasts/distribution-server';
import {renderPodcastFeed,validPodcastId,type FeedEpisode} from '@/lib/podcasts/rss';
export const dynamic='force-dynamic';
export async function GET(_request:Request,{params}:{params:Promise<{locale:string;id:string}>}){
 const {locale,id}=await params;
 if(locale!=='en'||!validPodcastId(id))return new Response(null,{status:404,headers:noStore});
 try{
 const data=await readDistributedPodcasts();
 if(!data)return new Response(null,{status:404,headers:noStore});
 const {data:rawMetadata,error:metadataError}=await data.db.rpc('read_podcast_show_distribution',{p_show:id});
 if(metadataError)throw Error('Show distribution settings unavailable');
 const metadata=parseDistributionMetadata(rawMetadata);
 if(!metadata)return new Response(null,{status:404,headers:noStore});
 const rows=data.episodes.filter(p=>p.show_id===id).sort((a,b)=>Date.parse(b.published_at)-Date.parse(a.published_at)).slice(0,100);
 const episodes:FeedEpisode[]=[];
 // Bounded concurrency; do not publish a partial feed on storage failure.
 for(let i=0;i<rows.length;i+=8){const batch=await Promise.all(rows.slice(i,i+8).map(async p=>{const {data:info,error}=await data.bucket.info(p.recording_path);const bytes=Number(info?.size);if(error||!Number.isSafeInteger(bytes)||bytes<1)throw Error('Recording unavailable');return {...p,bytes};}));episodes.push(...batch);}
 const xml=renderPodcastFeed(data.origin,id,episodes,metadata);
 return xml?new Response(xml,{headers:{...noStore,'Content-Type':'application/rss+xml; charset=utf-8','X-Content-Type-Options':'nosniff'}}):new Response(null,{status:404,headers:noStore});
 }catch{return new Response('Podcast feed temporarily unavailable',{status:503,headers:noStore});}
}
