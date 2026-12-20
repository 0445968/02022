import Link from 'next/link';
import {unifiedVideoDirectoryEnabled} from '@/lib/permissions/unified-video-directory';
import {reviewPerformanceMark,reviewPerformanceNow} from '@/lib/services/review-performance';
import {LayoutDashboard,List,Grid2X2,FileVideo} from '@/components/icons/solar-icons';
import {storyDashboardView,storyDashboardWeek} from '@/lib/permissions/story-dashboard-contract';
import {EditorialVideoManager} from '@/components/editorial/stories/EditorialVideoManager';
import {privateDraftMediaEnabled} from '@/lib/permissions/private-draft-media';
import {VideoShortsManager} from '@/components/editorial/stories/VideoShortsManager';
import {StoryPerformanceDashboard} from '@/components/editorial/stories/StoryPerformanceDashboard';
import {isStoryType,storyTypesEnabled} from '@/lib/permissions/story-types';
import {canEnterEditorialCalendar,readStoryPublicationQueue} from '@/lib/services/editorial-calendar';
import type {StoryQueueDisplay} from '@/lib/permissions/story-publication-queue';
import {getWorkspaceCoreAccess,requireWorkspacePage,scopedNewsroomEnabled,newsroomLocale,readWorkspaceOnboarding} from '@/lib/services/newsroom-workspace';
import { getRenderUser as getCurrentUser } from '@/lib/auth/session';
import { getDictionary } from '@/lib/i18n/dictionaries';
import { defaultLocale } from '@/lib/i18n/config';
import { listStories } from '@/lib/services/stories';
import { getCategories } from '@/lib/services/taxonomy';
import { getAuthors } from '@/lib/services/staff';
import {readStoryAudienceAnalytics} from '@/lib/services/newsroom-analytics';
import {dashboardReviewDemo} from '@/lib/permissions/dashboard-review-demo';
import { StoriesDashboard } from '@/components/editorial/stories-dashboard';
import type { StoryStatus, StoryLanguage, IslandScope, AccessLevel } from '@/lib/db/database.types';

interface PageProps {
  searchParams: Promise<{
    page?: string;
    view?: string;
    week?: string;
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
  const started=reviewPerformanceNow();
  
  const scoped=scopedNewsroomEnabled();
  const [user,onboarding,access,searchParams]=await Promise.all([
    getCurrentUser(),scoped?readWorkspaceOnboarding():Promise.resolve(null),scoped?getWorkspaceCoreAccess():Promise.resolve(null),props.searchParams,
    requireWorkspacePage('viewStories')
  ]);
  const locale = await newsroomLocale(user);
  const dict = getDictionary(locale);
  const canSwitch=!!onboarding?.roles.some(r=>r.key==='owner')&&process.env.CT_OWNER_LAUNCH_MODE!=='true';
  const mode=canSwitch&&searchParams.mode==='personal'?'personal':'team';
  const canDashboard=canSwitch&&mode==='team';
  const canShorts=!!access?.fullEditor&&!!access?.createStory&&!!access?.fullMedia;
  const canVideos=canShorts&&privateDraftMediaEnabled()&&!!user;
  const view=storyDashboardView(searchParams.view,canDashboard,canShorts,canVideos),week=storyDashboardWeek(searchParams.week);
  const listParams=new URLSearchParams();for(const key of ['page','mode','search','status','language','author','category','island','sort','access','storyType'] as const){const value=searchParams[key];if(typeof value==='string'&&value)listParams.set(key,value);}
  const es=locale==='es',viewOptions=[{key:'dashboard',label:es?'Panel':'Dashboard',Icon:LayoutDashboard},{key:'list',label:es?'Lista':'List',Icon:List},{key:'cards',label:es?'Tarjetas':'Cards',Icon:Grid2X2},{key:'shorts',label:es?'Videos cortos':'Video Shorts',Icon:FileVideo},{key:'videos',label:'Videos',Icon:FileVideo}] as const;
  const views=<nav aria-label={es?'Vistas de artículos':'Story views'} className="flex min-w-0 max-w-full flex-wrap items-center gap-1 rounded-lg border border-border bg-white p-1">{viewOptions.filter(v=>(v.key!=='dashboard'||canDashboard)&&(v.key!=='shorts'||canShorts)&&(v.key!=='videos'||canVideos)).map(({key,label,Icon})=>{const q=new URLSearchParams(listParams);if(key!=='list')q.set('view',key);return <Link key={key} scroll={false} href={'/newsroom/stories'+(q.size?'?'+q.toString():'')} aria-current={view===key?'page':undefined} className={'inline-flex min-h-11 items-center gap-1.5 rounded-md px-3 py-2 sm:min-h-0 text-xs font-semibold focus-visible:ring-2 focus-visible:ring-ring '+(view===key?'bg-deep text-white':'text-muted-foreground hover:bg-surface-muted')}><Icon size={15} aria-hidden/>{label}</Link>;})}</nav>;
  if(view==='videos'&&user)return <div className="w-full min-w-0 px-3 py-4 sm:px-5"><header className="mb-3 flex flex-wrap items-center justify-between gap-3"><h1 className="ct-widget-heading font-headline text-xl font-bold">{dict.stories.title}</h1>{views}</header><EditorialVideoManager locale={locale} userId={user.id}/></div>;
  if(view==='shorts')return <div className="w-full min-w-0 px-3 py-4 sm:px-5"><header className="mb-3 flex flex-wrap items-center justify-between gap-3"><h1 className="ct-widget-heading font-headline text-xl font-bold">{dict.stories.title}</h1>{views}</header>{unifiedVideoDirectoryEnabled()&&<div className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border bg-white p-3 text-sm"><span>{es?'Orden de videos cortos publicados en la portada':'Published Shorts homepage order'}</span><Link scroll href="/newsroom/page-editor#shorts-playlist" className="rounded border px-3 py-1.5 text-xs font-semibold hover:bg-surface-muted">{es?'Organizar portada':'Manage homepage order'}</Link></div>}<VideoShortsManager locale={locale}/></div>;
  if(view==='dashboard'){
    const [analytics,canSchedule]=await Promise.all([readStoryAudienceAnalytics(week),canEnterEditorialCalendar()]);
    const demo=dashboardReviewDemo(canSwitch,false,{VERCEL_ENV:process.env.VERCEL_ENV,VERCEL_GIT_COMMIT_REF:process.env.VERCEL_GIT_COMMIT_REF});
    const q=new URLSearchParams(listParams);q.set('view','dashboard');
    return <div className="w-full min-w-0 px-3 py-4 sm:px-5"><header className="mb-3 flex flex-wrap items-center justify-between gap-3"><h1 className="ct-widget-heading font-headline text-xl font-bold">{dict.stories.title}</h1>{views}</header><StoryPerformanceDashboard locale={locale} analytics={analytics} demo={demo} week={week} weekHref={q.toString()} canSchedule={canSchedule}/></div>;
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
  const dataStarted=reviewPerformanceNow();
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

  const dataReady=reviewPerformanceNow();
  let publicationQueue:StoryQueueDisplay=null;
  if(calendarAvailable){
    try{publicationQueue=storiesResult.items.length?await readStoryPublicationQueue(storiesResult.items.map(s=>s.id)):{asOf:new Date().toISOString(),items:[]};}
    catch{publicationQueue='unavailable';}
  }

  reviewPerformanceMark('stories-list',{gateMs:dataStarted-started,dataMs:dataReady-dataStarted,queueMs:reviewPerformanceNow()-dataReady,totalMs:reviewPerformanceNow()-started});
  return (
    <div className="w-full min-w-0 px-3 py-4 sm:px-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="ct-widget-heading font-headline text-xl font-bold">{dict.stories.title}</h1>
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
        view={view==='cards'?'cards':'list'}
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
