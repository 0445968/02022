import Link from 'next/link';
import {getPublicStoryTranslation,storyTranslationsEnabled} from '@/lib/services/story-translations';
import {PlacedPolls} from '@/components/polls/PlacedPolls';
import {readerReportingEnabled} from '@/lib/services/reader-reports';
import type {
  Metadata,
} from 'next';

import {
  notFound,
  redirect,
} from 'next/navigation';

import {
  StoryComments,
} from '@/components/comments/story-comments';

import {
  ArticleView,
} from '@/components/editorial/article/ArticleView';

import {
  getCurrentUser,
} from '@/lib/auth/session';

import {
  isDevAuthBypass,
} from '@/lib/db/supabase-data';

import {
  getDictionary,
} from '@/lib/i18n/dictionaries';

import {
  isLocale,
  localizedPath,
} from '@/lib/i18n/config';

import {
  isStoryBookmarked,
} from '@/lib/services/bookmarks';

import {
  getPublicCommentsForStory,
  type PublicCommentThread,
} from '@/lib/services/comments';

import {
  getLatestStories,
  getPublishedStoryBySlug,
  getRelatedStories,
} from '@/lib/services/stories';

import type {
  Locale,
} from '@/types';

// Article includes reader-specific controls and live moderated comments.
export const dynamic='force-dynamic';
interface PageProps {
  params: Promise<{
    locale: string;
    slug: string;
  }>;
}

export async function generateMetadata(props: PageProps): Promise<Metadata> {
  const params = await props.params;
  const locale =
    isLocale(params.locale)
      ? params.locale
      : 'en';

  const story =
    await getPublishedStoryBySlug(
      params.slug
    );

  if (!story) {
    return {
      title:
        'Not found',
      robots:{index:false,follow:false},
    };
  }

  if(story.accessLevel!=='public')return {title:locale==='es'?'Contenido registrado':'Registered content',robots:{index:false,follow:false},referrer:'no-referrer'};
  const pair=await getPublicStoryTranslation(story.id);
  const alternateLanguages=storyTranslationsEnabled()?{[story.language]:localizedPath(story.language,'/article/'+story.slug),...(pair?.counterpart?{[pair.counterpart.language]:localizedPath(pair.counterpart.language,'/article/'+pair.counterpart.slug)}:{})}:{en:'/en/article/'+story.slug,es:'/es/article/'+story.slug};
  const title =
    story.seoTitle ||
    story.headline;

  const description =
    story.seoDescription ||
    story.summary ||
    '';

  return {
    title,
    description,

    openGraph: {
      title,
      description,

      type:
        'article',

      images:
        story.featuredImage
          ? [
              {
                url:
                  story.featuredImage.url,
              },
            ]
          : [],

      publishedTime:
        story.publishedAt ??
        undefined,

      authors:
        story.author?.name
          ? [
              story.author.name,
            ]
          : [],
    },

    alternates: {languages:alternateLanguages},

  };
}

export default async function ArticlePage(props: PageProps) {
  const params = await props.params;
  if (
    !isLocale(params.locale)
  ) {
    notFound();
  }

  const locale =
    params.locale as Locale;

  const dict =
    getDictionary(locale);

  const story =
    await getPublishedStoryBySlug(
      params.slug
    );

  if (!story) {
    return (
      <div className="container-wide py-20 text-center">
        <h1 className="font-headline text-3xl font-bold text-deep">
          {
            dict.article
              .notFound
          }
        </h1>

        <p className="mt-2 text-sm text-muted-foreground">
          {
            dict.article
              .notFoundDesc
          }
        </p>
      </div>
    );
  }

  const translation=story.accessLevel==='public'?await getPublicStoryTranslation(story.id):null;
  if(translation?.counterpart?.language===locale&&story.language!==locale)redirect(localizedPath(locale,'/article/'+translation.counterpart.slug));
  const discussionId=translation?.sourceId??story.id;

  /*
   * The editorial bypass is not a real reader session.
   * Public comments still load, but posting and
   * bookmarking remain signed-out while it is active.
   */
  const reader =
    isDevAuthBypass()
      ? null
      : await getCurrentUser();

  const emptyThread:
    PublicCommentThread = {
      comments: [],
      total: 0,
      hasMore: false,
    };

  /*
   * Fetch article support data in parallel.
   *
   * Trending currently uses recent published stories.
   * Related stories use the article's primary category.
   */
  const [
    initialBookmarked,
    initialThread,
    latestStoriesResult,
    relatedStories,
  ] = await Promise.all([
    reader
      ? isStoryBookmarked(
          reader.id,
          story.id
        ).catch(
          (error) => {
            console.error(
              'Unable to load article bookmark state:',
              error
            );

            return false;
          }
        )
      : false,

    getPublicCommentsForStory(
      discussionId,
      {
        limit: 200,
      }
    ).catch(
      (error) => {
        /*
         * A comment outage must not prevent readers
         * from accessing the published article.
         */
        console.error(
          'Unable to load article comments:',
          error
        );

        return emptyThread;
      }
    ),

    getLatestStories(
      1,
      8,
      true
    ).catch(
      (error) => {
        console.error(
          'Unable to load article trending stories:',
          error
        );

        return {
          items: [],
          total: 0,
          page: 1,
          perPage: 8,
          totalPages: 0,
        };
      }
    ),

    getRelatedStories(
      story.id,
      story.primaryCategory?.slug ??
        null,
      4
    ).catch(
      (error) => {
        console.error(
          'Unable to load related stories:',
          error
        );

        return [];
      }
    ),
  ]);

  /*
   * For now, "Trending" uses the latest published
   * stories. We can later replace this with actual
   * view / engagement rankings without changing
   * the ArticleRightRail API.
   */
  const trendingStories =
    latestStoriesResult.items
      .filter(
        (item) =>
          item.id !==
          story.id
      )
      .slice(0, 5);

  const articlePath =
    localizedPath(
      locale,
      `/article/${story.slug}`
    );

  const signInPath =
    localizedPath(
      locale,
      '/auth/sign-in'
    );

  const bookmarkSignInHref =
    `${signInPath}?next=${encodeURIComponent(
      articlePath
    )}`;

  const commentSignInHref =
    `${signInPath}?next=${encodeURIComponent(
      `${articlePath}#comments`
    )}`;

  return (
    <>
      <ArticleView
        story={story}
        locale={locale}
        dict={dict}
        bookmarkState={{
          isAuthenticated:
            Boolean(reader),

          initialBookmarked,

          signInHref:
            bookmarkSignInHref,
        }}
        trendingStories={
          trendingStories
        }
        relatedStories={
          relatedStories
        }
      />

      {story.accessLevel==='public'&&<PlacedPolls locale={locale} kind="article" target={story.id} returnPath={articlePath}/>}
      {translation?.counterpart&&<div className="container-wide py-3"><Link className="text-sm text-primary underline" href={localizedPath(translation.counterpart.language,'/article/'+translation.counterpart.slug)}>{translation.counterpart.language==='es'?'Leer en español':'Read in English'}</Link></div>}
      <StoryComments
        reportingEnabled={readerReportingEnabled()}
        viewerId={reader?.id??null}
        storyId={
          discussionId
        }
        locale={
          locale
        }
        initialThread={
          initialThread
        }
        isAuthenticated={
          Boolean(reader)
        }
        signInHref={
          commentSignInHref
        }
        labels={{
          heading:
            dict.article
              .comments,

          intro:
            dict.article
              .commentIntro,

          signInPrompt:
            dict.article
              .commentSignInPrompt,

          signInAction:
            dict.article
              .commentSignInAction,

          placeholder:
            dict.article
              .commentPlaceholder,

          submit:
            dict.article
              .commentSubmit,

          submitting:
            dict.article
              .commentSubmitting,

          pendingNotice:
            dict.article
              .commentPendingNotice,

          reply:
            dict.article
              .commentReply,

          replyingTo:
            dict.article
              .commentReplyingTo,

          cancelReply:
            dict.article
              .commentCancelReply,

          emptyTitle:
            dict.article
              .commentEmptyTitle,

          emptyDescription:
            dict.article
              .commentEmptyDescription,

          anonymous:
            dict.article
              .commentAnonymous,

          edited:
            dict.article
              .commentEdited,

          charactersRemaining:
            dict.article
              .commentCharactersRemaining,

          loadMore:
            dict.article
              .commentLoadMore,

          loadError:
            dict.article
              .commentLoadError,

          submitError:
            dict.article
              .commentSubmitError,
        }}
      />
    </>
  );
}