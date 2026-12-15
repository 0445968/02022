import Link from 'next/link';

import type {
  Locale,
} from '@/types';

import {
  getArticleHref,
  getCategory,
  getStory,
  StoryImage,
  type StorySource,
} from './LeadNewsGridShared';

interface TopStoriesColumnProps {
  locale: Locale;

  featured:
    | StorySource
    | null;

  stories:
    Array<
      StorySource | null
    >;
}

function FeaturedTopStory({
  locale,
  source,
}: {
  locale: Locale;
  source: StorySource | null;
}) {
  if (!source) {
    return null;
  }

  const story =
    getStory(
      source
    );

  return (
    <article className="group">
      <Link
        href={
          getArticleHref(
            locale,
            source
          )
        }
        className="
          block
          focus-visible:outline-none
          focus-visible:ring-2
          focus-visible:ring-primary
        "
      >
        <StoryImage
          source={source}
          className="
            aspect-[16/10]
            w-full
          "
        />

        <h2
          className="
            mt-3
            font-body
            text-[18px]
            font-bold
            leading-[1.15]
            tracking-[-0.02em]
            text-black
            transition-opacity
            group-hover:opacity-65
          "
        >
          {story.headline}
        </h2>
      </Link>
    </article>
  );
}

function MoreTopStory({
  locale,
  source,
}: {
  locale: Locale;
  source: StorySource;
}) {
  const story =
    getStory(
      source
    );

  const category = getCategory(locale, source);

  return (
    <article
      className="
        ct-fade-bottom
              "
    >
      <Link
        href={
          getArticleHref(
            locale,
            source
          )
        }
        className="
          group
          block
          py-3.5
          focus-visible:outline-none
          focus-visible:ring-2
          focus-visible:ring-primary
        "
      >
        {category && <p className="font-headline mb-2 flex items-center gap-2 text-[11px] font-black uppercase tracking-[0.08em] text-black"><span aria-hidden="true" className="h-[3px] w-3 shrink-0 rounded-full bg-[#0567F3]" />{category}</p>}

        <h3
          className="
            line-clamp-3
            font-body
            text-[15px]
            font-semibold
            leading-[1.22]
            tracking-[-0.012em]
            text-black
            transition-opacity
            group-hover:opacity-60
          "
        >
          {story.headline}
        </h3>
      </Link>
    </article>
  );
}

export function TopStoriesColumn({
  locale,
  featured,
  stories,
}: TopStoriesColumnProps) {
  const remainingStories =
    stories.filter(
      (
        story
      ): story is StorySource =>
        story !== null
    ).slice(0, 5);

  return (
    <div className="min-w-0">
      {/* ===================================================== */}
      {/* FEATURED TOP STORY */}
      {/* ===================================================== */}

      <FeaturedTopStory
        locale={locale}
        source={featured}
      />

      {/* ===================================================== */}
      {/* MORE TOP STORIES */}
      {/* ===================================================== */}

      {remainingStories.length >
        0 && (
        <section
          className="
            mt-8
          "
        >
          <div className="flex w-full items-center gap-3">
          <div
            className="
              inline-flex
              shrink-0
              min-h-8
              items-center
              justify-start
              rounded-[7px]
              bg-[#0567F3]
              px-4
              py-[5px]
              shadow-[2px_2px_0_#000]
            "
          >
            <h2
              className="
                text-[13px]
                font-semibold
                text-white
              "
            >
              {locale === 'es'
                ? 'Más noticias principales'
                : 'More Top Stories'}
            </h2>
          </div>

            <span aria-hidden="true" className="h-[3px] min-w-0 flex-1 bg-black" />
          </div>

          <div className="mt-2">
            {remainingStories.map(
              (source) => (
                <MoreTopStory
                  key={
                    getStory(
                      source
                    ).id
                  }
                  locale={locale}
                  source={source}
                />
              )
            )}
          </div>
        </section>
      )}
    </div>
  );
}