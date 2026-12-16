import {readUnifiedDirectory,findUnifiedEpisode} from '@/lib/podcasts/unified-directory-server';
import {validPodcastId} from '@/lib/podcasts/rss';
export const dynamic='force-dynamic';
export async function GET(_request:Request,{params}:{params:Promise<{locale:string;id:string}>}){
 const {locale,id}=await params;const headers={'Cache-Control':'no-store'};
 if(locale!=='en'||!validPodcastId(id))return new Response(null,{status:404,headers});
 try{const data=await readUnifiedDirectory(null,id),p=data&&findUnifiedEpisode(data.episodes,id);if(!data||!p)return new Response(null,{status:404,headers});
 const {data:signed,error}=await data.bucket.createSignedUrl(p.cover_path,300);if(error||!signed?.signedUrl)throw Error();
 return new Response(null,{status:307,headers:{...headers,Location:signed.signedUrl}});}catch{return new Response(null,{status:503,headers});}
}
