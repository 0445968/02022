import {PlacedPolls} from '@/components/polls/PlacedPolls';
import {readPublicHomepageVisibility} from '@/lib/services/public-homepage-visibility';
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
  ] = await Promise.all([
    getPublicHomepageSlots(locale),

    getPublicBreakingNews(),

    readPublicHomepageVisibility(),
    getPublicTopStoryFallback(locale),
  ]);

  return (
    <>
    <HomePage
      dict={dict}
      visibility={visibility}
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
    </>
  );
}
