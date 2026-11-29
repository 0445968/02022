import {pollPlacementsEnabled} from '@/lib/services/poll-placements';
import {canEnterPolls} from '@/lib/services/polls';
import {homepageHistoryEnabled,readVersionedHomepage} from '@/lib/services/homepage-history';
import {requireWorkspacePage,newsroomLocale} from '@/lib/services/newsroom-workspace';
import {
    PageEditorClient,
  } from '@/components/editorial/page-editor/PageEditorClient';
  
  import {
    getCurrentUser,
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
    await requireWorkspacePage('fullHomepage');
    const user = await getCurrentUser();
    const ownerLaunch=process.env.CT_OWNER_LAUNCH_MODE==='true';
  
    const locale=await newsroomLocale(user);
    const versioned=homepageHistoryEnabled()?await readVersionedHomepage():null;
    if(versioned?.legacyBlocked)return <p role="alert" className="p-6 text-sm text-muted-foreground">{locale==='es'?'Las ubicaciones heredadas requieren revisión antes de editar.':'Legacy timed or inactive placements require reconciliation before editing.'}</p>;
  
    const [
      placements,
      layoutDraft,
      breakingNews,
      stories,
      worldStories,
      categories,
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
      ]);
  
    return (
      <PageEditorClient
        locale={
          locale
        }
        versioned={versioned}
        ownerLaunch={ownerLaunch}
        pollPlacementHref={!ownerLaunch&&pollPlacementsEnabled()&&await canEnterPolls()?'/newsroom/polls?kind=homepage':undefined}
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