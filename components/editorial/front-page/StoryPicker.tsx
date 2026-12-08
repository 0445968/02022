'use client';

import {
  Search,
  X,
} from 'lucide-react';

import {
  useMemo,
  useRef,
  useState,
} from 'react';
import * as Dialog from '@radix-ui/react-dialog';

import type {
  FrontPageStoryOption,
} from '@/lib/services/front-page';

import type {
  Locale,
} from '@/types';

interface StoryPickerProps {
  open: boolean;
  locale: Locale;

  stories: FrontPageStoryOption[];

  selectedStoryId?: string | null;

  title?: string;

  onSelect: (
    story: FrontPageStoryOption
  ) => void;

  onClose: () => void;
}

export function StoryPicker({
  open,
  locale,
  stories,
  selectedStoryId = null,
  title,
  onSelect,
  onClose,
}: StoryPickerProps) {
  const [
    search,
    setSearch,
  ] = useState('');

  const [language,setLanguage]=useState<'all'|'en'|'es'>('all');
  const opener=useRef<HTMLElement|null>(null);
  const filteredStories =
    useMemo(() => {
      const query =
        search
          .trim()
          .toLowerCase();

      const eligible=stories.filter(story=>language==='all'||story.language===language);
      if (!query) {
        return eligible;
      }

      return eligible.filter(
        (story) => {
          const category =
            story.primaryCategory
              ? locale === 'es'
                ? story
                    .primaryCategory
                    .nameEs
                : story
                    .primaryCategory
                    .nameEn
              : '';

          return (
            story.headline
              .toLowerCase()
              .includes(query) ||
            story.slug
              .toLowerCase()
              .includes(query) ||
            category
              .toLowerCase()
              .includes(query)
          );
        }
      );
    }, [
      locale,
      language,
      search,
      stories,
    ]);

  function close(){setSearch('');setLanguage('all');onClose();}

  function handleSelect(
    story: FrontPageStoryOption
  ) {
    onSelect(story);
    close();
  }

  return (
    <Dialog.Root open={open} onOpenChange={next=>{if(!next)close();}}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-[80] bg-black/45"/>
        <Dialog.Content aria-describedby={undefined} onOpenAutoFocus={event=>{opener.current=document.activeElement instanceof HTMLElement?document.activeElement:null;event.preventDefault();document.getElementById('ct-homepage-story-search')?.focus();}} onCloseAutoFocus={event=>{if(opener.current?.isConnected){event.preventDefault();opener.current.focus();}}} className="fixed left-1/2 top-1/2 z-[81] flex max-h-[85dvh] w-[calc(100%-2rem)] max-w-3xl -translate-x-1/2 -translate-y-1/2 flex-col overflow-hidden rounded-xl border border-border bg-white shadow-2xl">
        {/* Header */}
        <div
          className="
            flex
            items-center
            justify-between
            gap-4
            border-b
            border-border
            px-5
            py-4
          "
        >
          <div>
            <p
              className="
                text-[11px]
                font-semibold
                uppercase
                tracking-[0.16em]
                text-muted-foreground
              "
            >
              {locale === 'es'
                ? 'Portada'
                : 'Front Page'}
            </p>

            <Dialog.Title
              className="
                mt-1
                font-headline
                text-xl
                font-bold
                text-deep
              "
            >
              {title ??
                (locale === 'es'
                  ? 'Seleccionar historia'
                  : 'Select Story')}
            </Dialog.Title>
          </div>

          <button
            type="button"
            onClick={close}
            className="
              inline-flex
              h-9
              w-9
              items-center
              justify-center
              rounded-lg
              text-muted-foreground
              transition-colors
              hover:bg-surface-muted
              hover:text-deep
              focus-visible:outline-none
              focus-visible:ring-2
              focus-visible:ring-ring
            "
            aria-label={
              locale === 'es'
                ? 'Cerrar'
                : 'Close'
            }
          >
            <X
              className="h-4 w-4"
              aria-hidden
            />
          </button>
        </div>

        {/* Search */}
        <div
          className="
            border-b
            border-border
            px-5
            py-4
          "
        >
          <div
            className="
              flex
              h-11
              items-center
              gap-3
              rounded-lg
              border
              border-border
              bg-white
              px-3
              transition-colors
              focus-within:border-primary
              focus-within:ring-2
              focus-within:ring-primary/10
            "
          >
            <Search
              className="
                h-4
                w-4
                shrink-0
                text-muted-foreground
              "
              aria-hidden
            />

            <input
              id="ct-homepage-story-search"
              aria-label={locale==='es'?'Buscar historias publicadas':'Search published stories'}
              type="search"
              value={search}
              onChange={(
                event
              ) =>
                setSearch(
                  event.target
                    .value
                )
              }
              placeholder={
                locale === 'es'
                  ? 'Buscar por titular, categoría o slug...'
                  : 'Search headline, category, or slug...'
              }
              className="
                h-full
                min-w-0
                flex-1
                bg-transparent
                text-sm
                text-foreground
                placeholder:text-muted-foreground
                focus:outline-none
              "
            />

            {search && (
              <button
                type="button"
                onClick={() =>
                  setSearch('')
                }
                className="
                  inline-flex
                  h-7
                  w-7
                  items-center
                  justify-center
                  rounded-md
                  text-muted-foreground
                  hover:bg-surface-muted
                  hover:text-deep
                "
                aria-label={
                  locale ===
                  'es'
                    ? 'Limpiar búsqueda'
                    : 'Clear search'
                }
              >
                <X
                  className="h-3.5 w-3.5"
                  aria-hidden
                />
              </button>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1 border-b border-border px-3 py-2" role="group" aria-label={locale==='es'?'Idioma':'Language'}>{(['all','en','es'] as const).map(value=><button key={value} type="button" aria-pressed={language===value} onClick={()=>setLanguage(value)} className={'rounded-md px-3 py-1.5 text-xs font-semibold '+(language===value?'bg-deep text-white':'text-muted-foreground hover:bg-surface-muted')}>{value==='all'?(locale==='es'?'Todos':'All'):value==='en'?'English':'Español'}</button>)}</div>
        {/* Results */}
        <div
          className="
            min-h-0
            flex-1
            overflow-y-auto
          "
        >
          {filteredStories.length >
          0 ? (
            <div>
              {filteredStories.map(
                (story) => {
                  const selected =
                    story.id ===
                    selectedStoryId;

                  const category =
                    story.primaryCategory
                      ? locale ===
                        'es'
                        ? story
                            .primaryCategory
                            .nameEs
                        : story
                            .primaryCategory
                            .nameEn
                      : locale ===
                          'es'
                        ? 'Sin categoría'
                        : 'Uncategorized';

                  return (
                    <button
                      key={
                        story.id
                      }
                      type="button"
                      onClick={() =>
                        handleSelect(
                          story
                        )
                      }
                      className={`
                        flex
                        w-full
                        items-start
                        gap-4
                        border-b
                        border-border
                        px-5
                        py-2.5
                        text-left
                        transition-colors
                        last:border-b-0
                        focus-visible:outline-none
                        focus-visible:ring-2
                        focus-visible:ring-inset
                        focus-visible:ring-ring

                        ${
                          selected
                            ? 'bg-primary/5'
                            : 'hover:bg-surface-muted/60'
                        }
                      `}
                    >
                      {/* Image */}
                      <div
                        className="
                          h-14
                          w-20
                          sm:h-20
                          sm:w-28
                          shrink-0
                          overflow-hidden
                          rounded-lg
                          bg-surface-muted
                        "
                      >
                        {story.featuredImage ? (
                          /* eslint-disable-next-line @next/next/no-img-element */
                          <img
                            src={
                              story
                                .featuredImage
                                .url
                            }
                            alt={
                              story
                                .featuredImage
                                .altText
                            }
                            className="
                              h-full
                              w-full
                              object-cover
                            "
                          />
                        ) : (
                          <div
                            className="
                              flex
                              h-full
                              items-center
                              justify-center
                              px-2
                              text-center
                              text-[10px]
                              font-medium
                              uppercase
                              tracking-wide
                              text-muted-foreground
                            "
                          >
                            {locale ===
                            'es'
                              ? 'Sin imagen'
                              : 'No image'}
                          </div>
                        )}
                      </div>

                      {/* Copy */}
                      <div
                        className="
                          min-w-0
                          flex-1
                        "
                      >
                        <div
                          className="
                            flex
                            flex-wrap
                            items-center
                            gap-x-2
                            gap-y-1
                          "
                        >
                          <span
                            className="
                              text-[10px]
                              font-semibold
                              uppercase
                              tracking-[0.14em]
                              text-primary
                            "
                          >
                            {
                              category
                            }
                          </span>

                          <span
                            className="
                              text-[10px]
                              font-semibold
                              uppercase
                              tracking-[0.12em]
                              text-muted-foreground
                            "
                          >
                            {story.language.toUpperCase()}
                          </span>

                          {selected && (
                            <span
                              className="
                                rounded-full
                                bg-primary
                                px-2
                                py-0.5
                                text-[9px]
                                font-bold
                                uppercase
                                tracking-wide
                                text-white
                              "
                            >
                              {locale ===
                              'es'
                                ? 'Seleccionada'
                                : 'Selected'}
                            </span>
                          )}
                        </div>

                        <h3
                          className="
                            mt-1
                            line-clamp-2
                            font-headline
                            text-base
                            font-bold
                            leading-5
                            text-deep
                          "
                        >
                          {
                            story.headline
                          }
                        </h3>

                        {story.publishedAt && (
                          <p
                            className="
                              mt-2
                              text-xs
                              text-muted-foreground
                            "
                          >
                            {new Intl.DateTimeFormat(
                              locale ===
                              'es'
                                ? 'es-CO'
                                : 'en-US',
                              {
                                month:
                                  'short',
                                day: 'numeric',
                                year: 'numeric',
                              }
                            ).format(
                              new Date(
                                story.publishedAt
                              )
                            )}
                          </p>
                        )}
                      </div>
                    </button>
                  );
                }
              )}
            </div>
          ) : (
            <div
              className="
                flex
                min-h-[260px]
                items-center
                justify-center
                px-6
                text-center
              "
            >
              <div>
                <p
                  className="
                    font-headline
                    text-lg
                    font-bold
                    text-deep
                  "
                >
                  {locale === 'es'
                    ? 'No encontramos historias'
                    : 'No stories found'}
                </p>

                <p
                  className="
                    mt-1
                    max-w-sm
                    text-sm
                    leading-6
                    text-muted-foreground
                  "
                >
                  {locale === 'es'
                    ? 'Prueba con otro titular, categoría o término de búsqueda.'
                    : 'Try another headline, category, or search term.'}
                </p>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div
          className="
            flex
            items-center
            justify-between
            gap-4
            border-t
            border-border
            bg-surface-muted/30
            px-5
            py-3
          "
        >
          <p
            className="
              text-xs
              text-muted-foreground
            "
          >
            {filteredStories.length}{' '}
            {locale === 'es'
              ? filteredStories.length ===
                1
                ? 'historia'
                : 'historias'
              : filteredStories.length ===
                  1
                ? 'story'
                : 'stories'}
          </p>

          <button
            type="button"
            onClick={close}
            className="
              inline-flex
              h-9
              items-center
              justify-center
              rounded-lg
              border
              border-border
              bg-white
              px-4
              text-sm
              font-semibold
              text-deep
              transition-colors
              hover:bg-surface-muted
              focus-visible:outline-none
              focus-visible:ring-2
              focus-visible:ring-ring
            "
          >
            {locale === 'es'
              ? 'Cancelar'
              : 'Cancel'}
          </button>
        </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}