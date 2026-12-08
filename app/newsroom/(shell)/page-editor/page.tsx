import {reviewPerformanceMark,reviewPerformanceNow} from '@/lib/services/review-performance';
import {pollPlacementsEnabled} from '@/lib/services/poll-placements';
import {canEnterPolls} from '@/lib/services/polls';
import {homepageHistoryEnabled,readVersionedHomepage} from '@/lib/services/homepage-history';
import {requireWorkspacePage,newsroomLocale} from '@/lib/services/newsroom-workspace';
import {
    PageEditorClient,
  } from '@/components/editorial/page-editor/PageEditorClient';
  
  import {
    getRenderUser as getCurrentUser,
  } from '@/lib/auth/session';
  import {
    defaultLocale,
  } from '@/lib/i18n/config';
  
  import {
    getBreakingNews,
    getFrontPageStoryOptions,
    getHomepageLayoutDraft,
    getHomepageSlots,
    getPublishedStoriesByCategory,
  } from '@/lib/services/front-page';
  
  import {
    getCategories,
  } from '@/lib/services/taxonomy';
  
  export default async function PageEditorPage() {
 const started=reviewPerformanceNow();
    const [user]=await Promise.all([getCurrentUser(),requireWorkspacePage('fullHomepage')]);
    const ownerLaunch=process.env.CT_OWNER_LAUNCH_MODE==='true';
  
    const gateReady=reviewPerformanceNow();
    const [locale,versioned]=await Promise.all([newsroomLocale(user),homepageHistoryEnabled()?readVersionedHomepage():Promise.resolve(null)]);
    if(versioned?.legacyBlocked)return <p role="alert" className="p-6 text-sm text-muted-foreground">{locale==='es'?'Las ubicaciones heredadas requieren revisión antes de editar.':'Legacy timed or inactive placements require reconciliation before editing.'}</p>;
  
    const dataStarted=reviewPerformanceNow();
    const [
      placements,
      layoutDraft,
      breakingNews,
      stories,
      worldStories,
      categories,
      canPlacePoll,
    ] =
      await Promise.all([
        getHomepageSlots(),
  
        getHomepageLayoutDraft(),
  
        getBreakingNews(),
  
        getFrontPageStoryOptions(),
  
        getPublishedStoriesByCategory(
          'world',
          100
        ),
  
        getCategories(),
        !ownerLaunch&&pollPlacementsEnabled()?canEnterPolls():Promise.resolve(false),
      ]);
  
 reviewPerformanceMark('page-editor',{totalMs:reviewPerformanceNow()-started,gateMs:gateReady-started,versionMs:dataStarted-gateReady,dataMs:reviewPerformanceNow()-dataStarted});
    return (
      <PageEditorClient
        locale={
          locale
        }
        versioned={versioned}
        ownerLaunch={ownerLaunch}
        pollPlacementHref={canPlacePoll?'/newsroom/polls?kind=homepage':undefined}
        placements={
          placements
        }
        layoutDraft={
          layoutDraft
        }
        breakingNews={
          breakingNews
        }
        stories={
          stories
        }
        worldStories={
          worldStories
        }
        categories={
          categories
        }
      />
    );
  }