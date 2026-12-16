import 'server-only';
import {createClient} from '@supabase/supabase-js';
import {parsePublicPodcast,PODCAST_DELIVERY_BUCKET,type PublicPodcast} from '@/lib/permissions/podcast-publication';
import {distributionOrigin} from './rss';
// Use an anonymous client even for signed-in editors: staff access must not widen feed visibility.
export async function readDistributedPodcasts(){
 const origin=distributionOrigin(process.env.CT_PODCAST_FEED_ORIGIN);
 if(!origin||process.env.CT_PODCAST_DISTRIBUTION_ENABLED!=='true')return null;
 const db=createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!,process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,{auth:{persistSession:false,autoRefreshToken:false}});
 const [{data,error},{data:paths,error:approvalError}]=await Promise.all([db.rpc('read_public_podcasts'),db.rpc('read_podcast_distribution_paths')]);
 if(error||approvalError||!Array.isArray(data)||!Array.isArray(paths)||paths.some(p=>typeof p!=='string'))throw Error('Podcast distribution unavailable');
 const approved=new Set<string>(paths);
 const episodes=data.map(parsePublicPodcast).filter((p):p is PublicPodcast=>p!==null&&approved.has(p.recording_path)&&p.mime.startsWith('audio/'));
 return {origin,episodes,db,bucket:db.storage.from(PODCAST_DELIVERY_BUCKET)};
}
export const noStore={'Cache-Control':'no-store'};
