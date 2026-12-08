import {reviewPerformanceMark,reviewPerformanceNow} from '@/lib/services/review-performance';
import {pollTranslationsEnabled} from '@/lib/services/poll-translations';
import {pollPlacementsEnabled} from '@/lib/services/poll-placements';
import {validPlacementTarget,type PlacementKind} from '@/lib/permissions/poll-placement-contract';
import Link from 'next/link';
import {notFound,redirect} from 'next/navigation';
import {getRenderUser as getCurrentUser} from '@/lib/auth/session';
import {newsroomLocale} from '@/lib/services/newsroom-workspace';
import {canEnterPolls,readPollWorkspace} from '@/lib/services/polls';
import {PollManager} from '@/components/editorial/polls/PollManager';
// Read the request-time clock outside the client rendering function.
async function getPollClock(){return Date.now();}
export const dynamic='force-dynamic';
export const metadata={robots:{index:false,follow:false},referrer:'no-referrer'};
export default async function PollsPage(props:{searchParams: Promise<{page?:string;kind?:string;target?:string;view?:string}>}) {
 const started=reviewPerformanceNow();
 const searchParams = await props.searchParams;
 const user=await getCurrentUser();if(!user)redirect('/en/auth/sign-in?next=%2Fnewsroom%2Fpolls');
 const localeRequest=newsroomLocale(user);
 if(!(await canEnterPolls()))notFound();
 const locale=await localeRequest,es=locale==='es',raw=searchParams.page??'0';
 if(typeof raw!=='string'||!/^\d{1,3}$/.test(raw)||Number(raw)>100)notFound();
 const page=Number(raw),view=searchParams.view??'all';
 if(view!=='all'&&view!=='review')notFound();
 const context=pollPlacementsEnabled()&&validPlacementTarget(searchParams.kind,searchParams.target??'')?{kind:searchParams.kind as PlacementKind,target:searchParams.target??''}:null;
 const suffix=(context?'&'+new URLSearchParams(context).toString():'')+(view==='review'?'&view=review':'');
 const workspace=await readPollWorkspace(page,view==='review').catch(()=>null);
 if(!workspace)return <p role="alert" className="p-6 text-sm text-muted-foreground">{es?'No se pudieron cargar las encuestas. Actualice la página.':'Unable to load polls. Refresh the page.'}</p>;
 const data=workspace.page;
 reviewPerformanceMark('polls',{totalMs:reviewPerformanceNow()-started});
 return <section className="space-y-3 px-3 py-4 sm:px-5">
  <header><h1 className="font-headline text-xl font-bold text-deep">{es?'Encuestas':'Polls'}</h1><p className="mt-1 text-xs text-muted-foreground">{es?'Borradores, revisión independiente, publicación y resultados agregados. La votación pública requiere habilitación separada.':'Drafts, independent review, publication and aggregate results. Public voting requires separate activation.'}</p></header>
  <PollManager reviewView={view==='review'} filteredReview={workspace.filtered} bypassIds={workspace.bypassIds} page={page} data={data} locale={locale} initialNow={await getPollClock()} translationsEnabled={pollTranslationsEnabled()} placementsEnabled={pollPlacementsEnabled()} placementContext={context}/>
  <nav className="flex flex-wrap items-center gap-3 text-sm">{page>0&&<Link className="underline" href={'/newsroom/polls?page='+(page-1)+suffix}>{es?'Anterior':'Previous'}</Link>}<span>{es?'Página':'Page'} {page+1}</span>{data.hasMore&&<Link className="underline" href={'/newsroom/polls?page='+(page+1)+suffix}>{es?'Siguiente':'Next'}</Link>}</nav>
 </section>;
}
