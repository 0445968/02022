import Link from 'next/link';
import type { Locale } from '@/types';
import type { PublicStoryListItem } from '@/types/editorial';
import { categoryLabel } from '@/types/editorial';
import { localizedPath } from '@/lib/i18n/config';
import type { Dictionary } from '@/lib/i18n/dictionaries';

interface StoryCardProps {
  story: PublicStoryListItem;
  locale: Locale;
  dict: Dictionary;
  variant?: 'default' | 'lead' | 'compact';
}

export function StoryCard({ story, locale, dict, variant = 'default' }: StoryCardProps) {
  const href = localizedPath(locale, `/article/${story.slug}`);
  const categoryName =
    story.primaryCategoryNameEn && story.primaryCategoryNameEs
      ? categoryLabel({ nameEn: story.primaryCategoryNameEn, nameEs: story.primaryCategoryNameEs }, locale)
      : null;

  if (variant === 'lead') {
    return (
      <article className="group grid items-center gap-5 md:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)] md:gap-8">
        {story.featuredImageUrl && (
          <Link href={href} className="block focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
            <img
              src={story.featuredImageUrl}
              alt={story.featuredImageAlt ?? story.headline}
              className="aspect-[16/10] w-full rounded-lg bg-surface-subtle object-cover" decoding="async" fetchPriority="high"
            />
          </Link>
        )}
        <div className={story.featuredImageUrl ? 'min-w-0' : 'min-w-0 md:col-span-2'}>
        {categoryName && (
          <Link
            href={localizedPath(locale, `/category/${story.primaryCategorySlug}`)}
            className="eyebrow text-primary hover:underline"
          >
            {categoryName}
          </Link>
        )}
        <Link href={href} className="block focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
          <h2 className="mt-2 font-headline text-2xl font-bold leading-tight text-deep transition-colors group-hover:text-primary sm:text-3xl lg:text-4xl">
            {story.headline}
          </h2>
        </Link>
        {story.summary && (
          <p className="mt-3 max-w-prose text-base leading-relaxed text-muted-foreground">
            {story.summary}
          </p>
        )}
        <StoryMeta story={story} dict={dict} locale={locale} />
        </div>
      </article>
    );
  }

  if (variant === 'compact') {
    return (
      <article className="group border-b border-border py-4">
        <div className="flex gap-4">
          {story.featuredImageUrl && (
            <Link href={href} className="shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
              <img
                src={story.featuredImageUrl}
                alt={story.featuredImageAlt ?? story.headline}
                className="h-16 w-24 rounded-md bg-surface-subtle object-cover" loading="lazy" decoding="async"
              />
            </Link>
          )}
          <div className="min-w-0 flex-1">
            {categoryName && (
              <span className="eyebrow text-primary">{categoryName}</span>
            )}
            <Link href={href} className="block focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
              <h3 className="mt-1 font-headline text-base font-semibold leading-snug text-deep transition-colors group-hover:text-primary">
                {story.headline}
              </h3>
            </Link>
            <StoryMeta story={story} dict={dict} locale={locale} compact />
          </div>
        </div>
      </article>
    );
  }

  // default
  return (
    <article className="group flex flex-col">
      {story.featuredImageUrl ? (
        <Link href={href} className="block focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
          <img
            src={story.featuredImageUrl}
            alt={story.featuredImageAlt ?? story.headline}
            className="mb-3 aspect-[16/10] w-full rounded-lg bg-surface-subtle object-cover" loading="lazy" decoding="async"
          />
        </Link>
      ) : (
        <div className="mb-3 aspect-[4/3] w-full bg-surface-subtle" aria-hidden />
      )}
      {categoryName && (
        <Link
          href={localizedPath(locale, `/category/${story.primaryCategorySlug}`)}
          className="eyebrow text-primary hover:underline"
        >
          {categoryName}
        </Link>
      )}
      <Link href={href} className="block focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
        <h3 className="mt-1.5 font-headline text-lg font-semibold leading-snug text-deep transition-colors group-hover:text-primary">
          {story.headline}
        </h3>
      </Link>
      {story.summary && (
        <p className="mt-1.5 line-clamp-2 text-sm leading-relaxed text-muted-foreground">
          {story.summary}
        </p>
      )}
      <StoryMeta story={story} dict={dict} locale={locale} />
    </article>
  );
}

function StoryMeta({ story, dict, locale, compact }: { story: PublicStoryListItem; dict: Dictionary; locale: Locale; compact?: boolean }) {
  return (
    <div className={`flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground ${compact ? 'mt-2' : 'mt-auto pt-3'}`}>
      {story.authorName && (
        <span>
          {dict.common.by} {story.authorName}
        </span>
      )}
      {story.publishedAt && (
        <>
          {story.authorName && <span aria-hidden>·</span>}
          <time dateTime={story.publishedAt}>
            {new Date(story.publishedAt).toLocaleDateString(locale === 'es' ? 'es-CO' : 'en-US', {
              month: 'short',
              day: 'numeric',
              year: 'numeric',
            })}
          </time>
        </>
      )}
      {story.language === 'es' && (
        <>
          {(story.authorName || story.publishedAt) && <span aria-hidden>·</span>}
          <span className="font-semibold uppercase tracking-wide">ES</span>
        </>
      )}
    </div>
  );
}
