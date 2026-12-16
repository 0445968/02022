import 'server-only';
import {createClient} from '@supabase/supabase-js';
import {parsePublicPodcast,PODCAST_DELIVERY_BUCKET,type PublicPodcast} from '@/lib/permissions/podcast-publication';
import {approvedRecording,distributionOrigin} from './rss';
// Use an anonymous client even for signed-in editors: staff access must not widen feed visibility.
export async function readDistributedPodcasts(){
 const origin=distributionOrigin(process.env.CT_PODCAST_FEED_ORIGIN);
 const approval=process.env.CT_PODCAST_DISTRIBUTION_APPROVALS;
 if(!origin||!approval)return null;
 const db=createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!,process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,{auth:{persistSession:false,autoRefreshToken:false}});
 const {data,error}=await db.rpc('read_public_podcasts');
 if(error||!Array.isArray(data))throw Error('Podcast projection unavailable');
 const episodes=data.map(parsePublicPodcast).filter((p):p is PublicPodcast=>p!==null&&approvedRecording(p.recording_path,approval)&&p.mime.startsWith('audio/'));
 return {origin,episodes,bucket:db.storage.from(PODCAST_DELIVERY_BUCKET)};
}
export const noStore={'Cache-Control':'no-store'};
