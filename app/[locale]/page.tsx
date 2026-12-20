import {unifiedPodcastDirectoryEnabled} from '@/lib/podcasts/unified-directory-server';
import {UnifiedPodcasts} from '@/components/editorial/home/UnifiedPodcasts';
import {unifiedVideoDirectoryEnabled} from '@/lib/permissions/unified-video-directory';
import {PlacedPolls} from '@/components/polls/PlacedPolls';
import {readPublicMostRead} from '@/lib/services/newsroom-analytics';
import {readPublicHomepageVisibility,readPublicHomepageArrangement} from '@/lib/services/public-homepage-visibility';
import {
  HomePage,
} from '@/components/editorial/home-page';

import {
  getDictionary,
} from '@/lib/i18n/dictionaries';


import {
  getPublicBreakingNews,
  getPublicHomepageSlots,
  getPublicTopStoryFallback,
} from '@/lib/services/front-page';

import type {
  Locale,
} from '@/types';

export const dynamic='force-dynamic';

interface PageProps {
  params: Promise<{
    locale: string;
  }>;
}

export default async function Page(props: PageProps) {
  const params = await props.params;
  const locale =
    params.locale as Locale;

  const dict =
    getDictionary(locale);

  const [
    placements,
    breakingNews,
    visibility,
    fallbackStories,
    arrangement,
  ] = await Promise.all([
    getPublicHomepageSlots(locale),

    getPublicBreakingNews(),

    readPublicHomepageVisibility(),
    getPublicTopStoryFallback(locale),
    readPublicHomepageArrangement(),
  ]);

  const mostReadStories=arrangement.mostRead?await readPublicMostRead(locale):null;
  return (
    <div className="pb-12 sm:pb-16 lg:pb-20">
    <HomePage
      unifiedVideos={unifiedVideoDirectoryEnabled()}
      podcastContent={unifiedPodcastDirectoryEnabled()&&visibility.podcast?<UnifiedPodcasts locale={locale} limit={4}/>:undefined}
      dict={dict}
      visibility={visibility}
      arrangement={arrangement}
      mostReadStories={mostReadStories}
      latestStories={fallbackStories}
      locale={locale}
      placements={
        placements
      }
      breakingNews={
        breakingNews
      }
    />
    <PlacedPolls locale={locale} kind="homepage" returnPath={'/'+locale}/>
    </div>
  );
}
