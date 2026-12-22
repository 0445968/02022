import {RecordingSeekProvider} from './RecordingSeekContext';
import {EditorialBlocksView} from './EditorialBlocksView';
import {StoryVideoPlayer} from './StoryVideoPlayer';
import {UnifiedVideosBlock} from '../home/UnifiedVideosBlock';
import {editorialSpec,validEditorialBody,bodyHasEditorialContent} from '@/lib/permissions/editorial-formats';
import {ArticleOutline} from './ArticleOutline';
import {articleOutline} from '@/lib/permissions/article-outline';
import {RecordedArticleAudio} from './RecordedArticleAudio';
import {articleAudioId,articleLayout} from '@/lib/permissions/article-layout';
import type { Locale } from '@/types';

import type {
  Dictionary,
} from '@/lib/i18n/dictionaries';

import type {
  PublicStoryListItem,
  StoryWithRelations,
} from '@/types/editorial';

import { ArticleActions } from './ArticleActions';
import { ArticleBody } from './ArticleBody';
import { ArticleHeader } from './ArticleHeader';
import { ArticleRightRail } from './ArticleRightRail';
import { ArticleListenBar } from './ArticleListenBar';
import { ArticleRelatedStories } from './ArticleRelatedStories';

interface ArticleBookmarkState {
  isAuthenticated: boolean;
  initialBookmarked: boolean;
  signInHref: string;
}

interface ArticleViewProps {
  story: StoryWithRelations;
  locale: Locale;
  dict: Dictionary;
  isPreview?: boolean;
  bookmarkState?: ArticleBookmarkState;
  trendingStories?: PublicStoryListItem[];
  relatedStories?: PublicStoryListItem[];
  commentCount?: number;
}

export function ArticleView({
  story,
  locale,
  dict,
  isPreview,
  bookmarkState,
  trendingStories = [],
  relatedStories = [],
  commentCount = 0,
}: ArticleViewProps) {
  const layout=articleLayout(story.body),audio=articleAudioId(story.body);
  const outline=articleOutline(story.body);
  const spec=validEditorialBody(story.body)?editorialSpec(story.body):null;
  const video=!isPreview&&story.accessLevel==='public'&&(spec?.format==='video'||spec?.format==='short'||spec?.format==='audio');
  const compact=video&&(spec?.treatment==='watch'||spec?.treatment==='vertical'||spec?.treatment==='listen'||spec?.treatment==='episode');
 const watch=video&&spec?.treatment==='watch';
  const content=(
    <article className="bg-white" data-article-layout={watch?'standard':layout}>
      {/* ======================================================
          ARTICLE HEADER + FEATURED IMAGE
      ====================================================== */}
{watch?<UnifiedVideosBlock locale={locale} limit={14} article={{id:story.id,headline:story.headline,caption:story.summary??''}}/>:      <ArticleHeader
        story={story}
        locale={locale}
        dict={dict}
        suppressFeaturedImage={video}
      />}

      {/* ======================================================
          MAIN ARTICLE AREA
      ====================================================== */}
      {video&&!watch&&<div className={'container-wide py-6 '+(spec?.format==='short'?'max-w-xl':layout==='wide'?'max-w-[80rem]':'max-w-4xl')}><StoryVideoPlayer storyId={story.id} locale={locale} vertical={spec?.format==='short'}/></div>}
      <div className="container-wide">
        <div
          className={'mx-auto grid items-start gap-8 py-8 lg:gap-8 lg:py-10 xl:gap-10 '+(outline.length?(layout==='wide'?'max-w-[80rem] lg:grid-cols-[52px_180px_minmax(0,60rem)] xl:grid-cols-[64px_200px_minmax(0,60rem)]':'max-w-[64rem] lg:grid-cols-[52px_180px_minmax(0,42rem)] xl:grid-cols-[64px_200px_minmax(0,42rem)]'):layout==='standard'?'max-w-[1180px] lg:grid-cols-[52px_minmax(0,42rem)_280px] xl:grid-cols-[64px_minmax(0,42rem)_320px]':layout==='focused'?'max-w-[50rem] lg:grid-cols-[52px_minmax(0,42rem)]':'max-w-[72rem] lg:grid-cols-[52px_minmax(0,60rem)]')}
        >
          {/* ==================================================
              LEFT STICKY ACTIONS
          ================================================== */}
          <ArticleActions
            storyId={story.id}
            dict={dict}
            bookmarkState={bookmarkState}
            commentCount={commentCount}
          />

          {/* ==================================================
              ARTICLE BODY
          ================================================== */}
          {outline.length>0&&<ArticleOutline items={outline} locale={locale}/>}
          <main className="min-w-0">
            {!isPreview&&story.accessLevel==='public'&&audio&&<RecordedArticleAudio key={story.id+':'+audio} storyId={story.id} audioId={audio} locale={locale}/> }
            {(!compact||bodyHasEditorialContent(story.body))&&<><ArticleListenBar body={story.body} locale={locale}/><ArticleBody body={story.body}/></>}

            <EditorialBlocksView body={story.body} locale={locale}/>
            {/* Tags */}
            {story.tags.length > 0 && (
              <section
                className="
                  mt-10
                  border-t
                  border-border
                  pt-6
                "
              >
                <h2 className="eyebrow text-deep">
                  {dict.story.tags}
                </h2>

                <div
                  className="
                    mt-3
                    flex
                    flex-wrap
                    gap-2
                  "
                >
                  {story.tags.map(
                    (tag) => (
                      <span
                        key={tag.id}
                        className="
                          rounded-full
                          border
                          border-border
                          bg-surface-muted
                          px-3
                          py-1.5
                          font-interface
                          text-[0.7rem]
                          font-medium
                          text-foreground
                        "
                      >
                        {tag.name}
                      </span>
                    )
                  )}
                </div>
              </section>
            )}
          </main>

          {/* ==================================================
              RIGHT RAIL
          ================================================== */}
          <div className={outline.length?'min-w-0 lg:col-start-3':layout==='standard'?'min-w-0':'min-w-0 lg:col-start-2'}><ArticleRightRail
            locale={locale}
            dict={dict}
            trendingStories={
              trendingStories
            }
          /></div>
        </div>
      </div>

      {/* ======================================================
          RELATED STORIES
      ====================================================== */}
      {relatedStories.length > 0 && (
        <ArticleRelatedStories
          stories={relatedStories}
          locale={locale}
          title={
            dict.article.relatedStories
          }
        />
      )}
    </article>
  );
  return video?<RecordingSeekProvider key={story.id}>{content}</RecordingSeekProvider>:content;
}