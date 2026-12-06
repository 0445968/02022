import Link from 'next/link';
import {TrendingUp} from 'lucide-react';
import {staffOnboardingEnabled,readStaffOnboarding} from '@/lib/services/staff-onboarding';
import {isStoryType,storyTypesEnabled} from '@/lib/permissions/story-types';
import {canEnterEditorialCalendar,readStoryPublicationQueue} from '@/lib/services/editorial-calendar';
import type {StoryQueueDisplay} from '@/lib/permissions/story-publication-queue';
import {getWorkspaceAccess,requireWorkspacePage,scopedNewsroomEnabled,newsroomLocale} from '@/lib/services/newsroom-workspace';
import { getCurrentUser } from '@/lib/auth/session';
import { getDictionary } from '@/lib/i18n/dictionaries';
import { defaultLocale } from '@/lib/i18n/config';
import { listStories } from '@/lib/services/stories';
import { getCategories } from '@/lib/services/taxonomy';
import { getAuthors } from '@/lib/services/staff';
import {TrendingArticles} from '@/components/editorial/dashboard/TrendingArticles';
import {readNewsroomAnalytics} from '@/lib/services/newsroom-analytics';
import {dashboardReviewDemo} from '@/lib/permissions/dashboard-review-demo';
import { StoriesDashboard } from '@/components/editorial/stories-dashboard';
import type { StoryStatus, StoryLanguage, IslandScope, AccessLevel } from '@/lib/db/database.types';

interface PageProps {
  searchParams: Promise<{
    page?: string;
    view?: string;
    mode?: string;
    search?: string;
    status?: string;
    language?: string;
    author?: string;
    category?: string;
    island?: string;
    sort?: string;
    access?: string;
    storyType?:string;
  }>;
}

const VALID_STATUSES: StoryStatus[] = ['draft', 'in_review', 'scheduled', 'published', 'archived'];
const VALID_LANGUAGES: StoryLanguage[] = ['en', 'es'];
const VALID_ISLANDS: IslandScope[] = ['san_andres', 'old_providence', 'saint_catalina', 'archipelago', 'none'];

export default async function StoriesPage(props: PageProps) {
  const searchParams = await props.searchParams;
  await requireWorkspacePage('viewStories');
  const access=scopedNewsroomEnabled()?await getWorkspaceAccess():null;
  const user = await getCurrentUser();
  const locale = await newsroomLocale(user);
  const dict = getDictionary(locale);
  const onboarding=access&&staffOnboardingEnabled()?await readStaffOnboarding().catch(()=>null):null;
  const canSwitch=!!onboarding?.roles.some(r=>r.key==='owner')&&process.env.CT_OWNER_LAUNCH_MODE!=='true';
  const mode=canSwitch&&searchParams.mode==='personal'?'personal':'team';
  const showTrending=canSwitch&&mode==='team';
  const trendingView=showTrending&&searchParams.view==='trending';
  const listParams=new URLSearchParams();for(const key of ['page','mode','search','status','language','author','category','island','sort','access','storyType'] as const){const value=searchParams[key];if(typeof value==='string'&&value)listParams.set(key,value);}
  const listHref='/newsroom/stories'+(listParams.size?'?'+listParams.toString():'');
  const trendingParams=new URLSearchParams(listParams);trendingParams.set('view','trending');const trendingHref='/newsroom/stories?'+trendingParams.toString();
  const es=locale==='es';
  const views=showTrending?<nav aria-label={es?'Vistas de artículos':'Story views'} className="flex flex-wrap items-center gap-1 rounded-lg border border-border bg-white p-1"><Link prefetch={false} scroll={false} href={listHref} aria-current={!trendingView?'page':undefined} className={'rounded-md px-3 py-2 text-xs font-semibold focus-visible:ring-2 focus-visible:ring-ring '+(!trendingView?'bg-deep text-white':'text-muted-foreground hover:bg-surface-muted')}>{es?'Artículos':'Stories'}</Link><Link prefetch={false} scroll={false} href={trendingHref} aria-current={trendingView?'page':undefined} className={'inline-flex items-center gap-1.5 rounded-md px-3 py-2 text-xs font-semibold focus-visible:ring-2 focus-visible:ring-ring '+(trendingView?'bg-deep text-white':'text-muted-foreground hover:bg-surface-muted')}><TrendingUp size={15} aria-hidden/>{es?'Populares':'Trending'}</Link></nav>:null;
  if(trendingView){
    const trending=await readNewsroomAnalytics();
    const demo=dashboardReviewDemo(canSwitch,false,{VERCEL_ENV:process.env.VERCEL_ENV,VERCEL_GIT_COMMIT_REF:process.env.VERCEL_GIT_COMMIT_REF});
    return <div className="w-full min-w-0 px-3 py-4 sm:px-5"><header className="mb-3 flex flex-wrap items-center justify-between gap-3 border-b border-border pb-3"><div><h1 className="ct-widget-heading font-headline text-2xl font-bold">{dict.stories.title}</h1><p className="mt-1 text-sm text-muted-foreground">{es?'Artículos públicos más leídos en los últimos 30 días.':'Most-read public articles over the last 30 days.'}</p></div>{views}</header><TrendingArticles locale={locale} articles={trending?.trending??null} demo={demo} expanded/></div>;
  }

  const page = Math.min(10000,Math.max(1,parseInt(searchParams.page ?? '1',10)||1));
  const sorts=['updated_desc','updated_asc','published_desc','headline_asc'] as const;
  const sortBy=sorts.find(sort=>sort===searchParams.sort)??'updated_desc';

  const status = VALID_STATUSES.includes(searchParams.status as StoryStatus)
    ? (searchParams.status as StoryStatus)
    : 'all';
  const language = VALID_LANGUAGES.includes(searchParams.language as StoryLanguage)
    ? (searchParams.language as StoryLanguage)
    : 'all';
  const island = VALID_ISLANDS.includes(searchParams.island as IslandScope)
    ? (searchParams.island as IslandScope)
    : 'all';

  const accessLevel=(['public','registered','subscriber','premium'] as const).find(v=>v===searchParams.access)??'all';
  const typeEnabled=storyTypesEnabled();const storyType=typeEnabled&&isStoryType(searchParams.storyType)?searchParams.storyType:'all';
  const [storiesResult, categories, authors, calendarAvailable] = await Promise.all([
    listStories({
      page,
      perPage: 20,
      personal:mode==='personal',
      search: searchParams.search,
      status,
      language,
      authorId: searchParams.author ?? 'all',
      categoryId: searchParams.category ?? 'all',
      island,
      sortBy,
      accessLevel,storyType,
    }),
    getCategories({ includeInactive: true }),
    getAuthors(),
    canEnterEditorialCalendar(),
  ]);

  let publicationQueue:StoryQueueDisplay=null;
  if(calendarAvailable){
    try{publicationQueue=storiesResult.items.length?await readStoryPublicationQueue(storiesResult.items.map(s=>s.id)):{asOf:new Date().toISOString(),items:[]};}
    catch{publicationQueue='unavailable';}
  }

  return (
    <div className="w-full min-w-0 px-3 py-4 sm:px-5">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-3">
        <div>
          <h1 className="ct-widget-heading font-headline text-2xl font-bold">{dict.stories.title}</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {storiesResult.total} {dict.common.results}
          </p>
        </div>{views}
      </div>

      <div className="min-w-0">
      <StoriesDashboard
        dict={dict}
        workspaceMode={mode}
        canSwitchWorkspace={canSwitch}
        storyTypesEnabled={typeEnabled}
        locale={locale}
        preferenceKey={user?.id??'local'}
        asOf={new Date().toISOString()}
        publicationQueue={publicationQueue}
        canEdit={!access||access.fullEditor}
        canCreate={!access||access.createStory}
        stories={storiesResult.items}
        page={storiesResult.page}
        totalPages={storiesResult.totalPages}
        total={storiesResult.total}
        categories={categories}
        authors={authors}
        currentFilters={{
          search: searchParams.search ?? '',
          status,
          language,
          authorId: searchParams.author ?? 'all',
          categoryId: searchParams.category ?? 'all',
          island,
          sortBy,
          accessLevel:accessLevel as AccessLevel|'all',storyType,
        }}
      />
      </div>
    </div>
  );
}
