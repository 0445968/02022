import {NextResponse} from 'next/server';
import {readVersionedHomepage} from '@/lib/services/homepage-history';
import {getPublicBreakingNews,getPublicTopStoryFallback} from '@/lib/services/front-page';
import {readPublicMostRead} from '@/lib/services/newsroom-analytics';
import {DraftHttpError} from '@/lib/permissions/assigned-draft-http';
const reply=(body:unknown,status=200)=>NextResponse.json(body,{status,headers:{'Cache-Control':'private, no-store'}});
export async function GET(request:Request){
 const locale=new URL(request.url).searchParams.get('locale');
 if(locale!=='en'&&locale!=='es')return reply({error:'Invalid locale'},422);
 try{
  const layout=await readVersionedHomepage(); // exact existing editor permission and feature gate
  if(layout.legacyBlocked||!layout.arrangement||!layout.visibility)return reply({error:'Preview unavailable'},409);
  const [breakingNews,latestStories,mostReadStories]=await Promise.all([getPublicBreakingNews(),getPublicTopStoryFallback(locale),readPublicMostRead(locale)]);
  return reply({breakingNews,latestStories,mostReadStories});
 }catch(e){return reply({error:'Preview unavailable'},e instanceof DraftHttpError?e.status:503);}
}
