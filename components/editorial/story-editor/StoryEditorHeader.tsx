'use client';

import Link from 'next/link';
import * as DropdownMenu from '@radix-ui/react-dropdown-menu';
import * as AlertDialog from '@radix-ui/react-alert-dialog';
import {MoreHorizontal} from 'lucide-react';
import {
  useState,
} from 'react';

import {
  Archive,
  ArrowLeft,
  Eye,
  RotateCcw,
  Save,
  Send,
} from '@/components/icons/solar-icons';

import type {
  Dictionary,
} from '@/lib/i18n/dictionaries';

import type {
  StoryStatus,
} from '@/lib/db/database.types';

import type {
  SaveState,
} from './types';

import {
  StoryStatusBadge,
} from './StoryStatusBadge';

import {
  cn,
} from '@/lib/utils';

interface StoryEditorHeaderProps {
  publicationBlocked?:boolean;
  dict: Dictionary;
  assignmentHref?:string;
  pollPlacementHref?:string;
  translationHref?:string;
  reviewEnabled?:boolean;
  ownerPublicationMode?:boolean;
  reviewedPublication?:boolean;
  onOpenReview?:()=>void;

  locale:
    | 'en'
    | 'es';

  status:
    StoryStatus;

  saveState:
    SaveState;

  isSaving:
    boolean;

  userIsAuthor:
    boolean;

  userIsEditor:
    boolean;

  /**
   * True when the editor was opened from an
   * already-published West Island Times story.
   */
  isPublishedStory:
    boolean;

  /**
   * True when a saved story_revisions row already
   * exists for this published article.
   */
  hasPendingRevision:
    boolean;

  onBackToStories:
    () => void;

  onPreview:
    () => void;

  onSave:
    () => void;

  onSubmitReview:
    () => void;

  onPublish:
    () => void;

  onPublishUpdate:
    () => void;

  onRevertChanges:
    () => void;

  onReturnToDraft:
    () => void;

  onArchive:
    () => void;
}

export function StoryEditorHeader({
  dict,
  assignmentHref,
  pollPlacementHref,
  translationHref,
  reviewEnabled=false,
  ownerPublicationMode=false,
  reviewedPublication=false,
  onOpenReview,
  locale,
  status,
  saveState,
  isSaving,
  userIsAuthor,
  userIsEditor,
  isPublishedStory,
  hasPendingRevision,
  onBackToStories,
  onPreview,
  onSave,
  publicationBlocked=false,
  onSubmitReview,
  onPublish,
  onPublishUpdate,
  onRevertChanges,
  onReturnToDraft,
  onArchive,
}: StoryEditorHeaderProps) {
  const [
    revertDialogOpen,
    setRevertDialogOpen,
  ] = useState(false);
  const [archiveDialogOpen,setArchiveDialogOpen]=useState(false);

  const saveStateLabel:
    Record<
      SaveState,
      string
    > = {
    saved:
      dict.story.saved,

    saving:
      dict.story.saving,

    unsaved:
      dict.story
        .unsavedChanges,

    error:
      dict.story
        .errorSaving,
  };

  const saveStateColor:
    Record<
      SaveState,
      string
    > = {
    saved:
      'text-star',

    saving:
      'text-primary',

    unsaved:
      'text-muted-foreground',

    error:
      'text-breaking',
  };

  const pendingChangesLabel =
    locale === 'es'
      ? 'Cambios sin publicar'
      : 'Unpublished changes';

  const publishUpdateLabel =
    locale === 'es'
      ? 'Publicar actualización'
      : 'Publish update';

  const revertChangesLabel =
    locale === 'es'
      ? 'Revertir cambios'
      : 'Revert changes';

      const savedForEditorLabel =
    locale === 'es'
      ? 'Guardado para el editor'
      : 'Saved for editor';

  const revertTitle =
    locale === 'es'
      ? '¿Revertir cambios no publicados?'
      : 'Revert unpublished changes?';

  const revertDescription =
    locale === 'es'
      ? 'Esto descartará permanentemente todos los cambios realizados desde la versión actualmente publicada. La versión publicada permanecerá sin cambios.'
      : 'This will permanently discard all changes made since the currently published version. The published version will remain unchanged.';

  function confirmRevert() {
    setRevertDialogOpen(
      false
    );

    onRevertChanges();
  }

  return (
    <>
      <div
        className="
          flex
          min-w-0
          flex-wrap
          items-center
          justify-between
          gap-2
          border-b
          border-border
          bg-white
          px-4
          py-2.5
        "
      >
        {/* Left side */}
        <div className="flex min-w-0 items-center gap-3">
          <button
            type="button"
            aria-label={dict.story.backToStories}
            onClick={
              onBackToStories
            }
            className="
              inline-flex
              shrink-0
              items-center
              gap-1
              text-sm
              font-medium
              text-muted-foreground
              transition-colors
              hover:text-primary
              focus-visible:outline-none
              focus-visible:underline
            "
          >
            <ArrowLeft
              className="h-4 w-4"
              aria-hidden
            />

            <span className="hidden sm:inline">
              {
                dict.story
                  .backToStories
              }
            </span>
          </button>

          <span className="hidden text-xs text-muted-foreground sm:inline">
            /
          </span>

          <span className="hidden text-xs font-medium text-muted-foreground md:inline">
            {
              dict.story
                .editing
            }
          </span>

          <StoryStatusBadge
            status={
              status
            }
            locale={
              locale
            }
          />

{isPublishedStory &&
  hasPendingRevision && (
    <span
      className="
        hidden
        items-center
        rounded-lg
        border
        border-star/30
        bg-star/10
        px-2
        py-1
        text-[0.6875rem]
        font-semibold
        text-star
        lg:inline-flex
      "
    >
      {userIsEditor
        ? pendingChangesLabel
        : savedForEditorLabel}
    </span>
  )}
        </div>

        {/* Right side */}
        <div className="flex min-w-0 flex-wrap items-center gap-1.5">
          <span role="status" aria-live="polite"
            className={cn(
              `
                text-[11px]
                font-medium
              `,
              saveStateColor[
                saveState
              ]
            )}
          >
            {
              saveStateLabel[
                saveState
              ]
            }
          </span>

          {(translationHref||pollPlacementHref||assignmentHref)&&<DropdownMenu.Root>
            <DropdownMenu.Trigger asChild><button type="button" aria-label={locale==='es'?'Más herramientas':'More tools'} className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-border bg-white text-muted-foreground hover:bg-surface-muted focus-visible:ring-2 focus-visible:ring-ring"><MoreHorizontal size={18}/></button></DropdownMenu.Trigger>
            <DropdownMenu.Portal><DropdownMenu.Content align="end" sideOffset={6} collisionPadding={8} className="z-[100] min-w-[160px] rounded-lg border border-border bg-white p-1 shadow-lg">
            {[[translationHref,locale==='es'?'Traducciones':'Translations'],[pollPlacementHref,locale==='es'?'Encuestas':'Polls'],[assignmentHref,locale==='es'?'Asignaciones':'Assignments']].map(([href,label])=>href&&<DropdownMenu.Item key={href} asChild><Link href={href} target="_blank" rel="noopener noreferrer" className="block cursor-pointer rounded-md px-3 py-2 text-xs outline-none hover:bg-surface-muted focus:bg-surface-muted">{label}</Link></DropdownMenu.Item>)}
            </DropdownMenu.Content></DropdownMenu.Portal>
          </DropdownMenu.Root>}
          {reviewEnabled&&onOpenReview&&(!isPublishedStory||hasPendingRevision||saveState==='unsaved')&&<button type="button" onClick={onOpenReview} disabled={isSaving} className="inline-flex h-8 items-center rounded-lg border border-border bg-white px-2 text-xs font-semibold hover:bg-surface-muted disabled:opacity-50">{ownerPublicationMode?(locale==='es'?'Publicar artículo':'Publish article'):(locale==='es'?'Revisión y comentarios':'Review & feedback')}</button>}
          {/* Preview */}
          <button
            type="button"
            aria-label={dict.story.preview}
            onClick={
              onPreview
            }
            className="
              inline-flex
              h-8
              items-center
              gap-1
              rounded-lg
              border
              border-border
              bg-white
              px-3
              text-xs
              font-semibold
              text-foreground
              transition-colors
              hover:bg-surface-muted
              focus-visible:outline-none
              focus-visible:ring-2
              focus-visible:ring-ring
            "
          >
            <Eye
              className="h-3.5 w-3.5"
              aria-hidden
            />

            <span className="hidden sm:inline">
              {
                dict.story
                  .preview
              }
            </span>
          </button>

          {/* Manual save */}
          <button
            type="button"
            aria-label={dict.story.save}
            onClick={
              onSave
            }
            disabled={
              isSaving
            }
            className="
              inline-flex
              h-8
              items-center
              gap-1
              rounded-lg
              border
              border-border
              bg-white
              px-3
              text-xs
              font-semibold
              text-foreground
              transition-colors
              hover:bg-surface-muted
              focus-visible:outline-none
              focus-visible:ring-2
              focus-visible:ring-ring
              disabled:cursor-not-allowed
              disabled:opacity-50
            "
          >
            <Save
              className="h-3.5 w-3.5"
              aria-hidden
            />

            <span className="hidden sm:inline">
              {
                dict.story
                  .save
              }
            </span>
          </button>

          {/* Author submit */}
          {!reviewEnabled && userIsAuthor &&
            !userIsEditor &&
            !isPublishedStory &&
            status ===
              'draft' && (
              <button
                type="button"
                aria-label={dict.story.submitReview}
                onClick={
                  onSubmitReview
                }
                disabled={
                  isSaving||publicationBlocked
                }
                className="
                  inline-flex
                  h-8
                  items-center
                  gap-1
                  rounded-lg
                  bg-primary
                  px-3
                  text-xs
                  font-semibold
                  text-white
                  transition-colors
                  hover:bg-primary/90
                  focus-visible:outline-none
                  focus-visible:ring-2
                  focus-visible:ring-ring
                  disabled:cursor-not-allowed
                  disabled:opacity-50
                "
              >
                <Send
                  className="h-3.5 w-3.5"
                  aria-hidden
                />

                <span className="hidden sm:inline">
                  {
                    dict.story
                      .submitReview
                  }
                </span>
              </button>
            )}

          {/* Initial publish — only legacy workflow */}
          {!reviewedPublication && userIsEditor &&
            !isPublishedStory &&
            status !==
              'published' &&
            status !==
              'archived' && (
              <button
                type="button"
                aria-label={dict.story.publish}
                onClick={
                  onPublish
                }
                disabled={
                  isSaving||publicationBlocked
                }
                className="
                  inline-flex
                  h-8
                  items-center
                  gap-1
                  rounded-lg
                  bg-star
                  px-3
                  text-xs
                  font-semibold
                  text-white
                  transition-colors
                  hover:bg-star/90
                  focus-visible:outline-none
                  focus-visible:ring-2
                  focus-visible:ring-ring
                  disabled:cursor-not-allowed
                  disabled:opacity-50
                "
              >
                <Send
                  className="h-3.5 w-3.5"
                  aria-hidden
                />

                <span className="hidden sm:inline">
                  {
                    dict.story
                      .publish
                  }
                </span>
              </button>
            )}

          {/* Publish revision — only legacy workflow */}
          {!reviewedPublication && userIsEditor &&
            isPublishedStory && (
              <button
                type="button"
                aria-label={publishUpdateLabel}
                onClick={
                  onPublishUpdate
                }
                disabled={
                  isSaving||publicationBlocked
                }
                className="
                  inline-flex
                  h-8
                  items-center
                  gap-1
                  rounded-lg
                  bg-star
                  px-3
                  text-xs
                  font-semibold
                  text-white
                  transition-colors
                  hover:bg-star/90
                  focus-visible:outline-none
                  focus-visible:ring-2
                  focus-visible:ring-ring
                  disabled:cursor-not-allowed
                  disabled:opacity-50
                "
                title={
                  publishUpdateLabel
                }
              >
                <Send
                  className="h-3.5 w-3.5"
                  aria-hidden
                />

                <span className="hidden sm:inline">
                  {
                    publishUpdateLabel
                  }
                </span>
              </button>
            )}

          {/* Return non-published review story to draft */}
          {userIsEditor &&
            !isPublishedStory &&
            status ===
              'in_review' && (
              <button
                type="button"
                aria-label={dict.story.returnToDraft}
                onClick={
                  onReturnToDraft
                }
                disabled={
                  isSaving
                }
                className="
                  inline-flex
                  h-8
                  items-center
                  gap-1
                  rounded-lg
                  border
                  border-border
                  bg-white
                  px-3
                  text-xs
                  font-semibold
                  text-foreground
                  transition-colors
                  hover:bg-surface-muted
                  focus-visible:outline-none
                  focus-visible:ring-2
                  focus-visible:ring-ring
                  disabled:cursor-not-allowed
                  disabled:opacity-50
                "
              >
                <RotateCcw
                  className="h-3.5 w-3.5"
                  aria-hidden
                />

                <span className="hidden lg:inline">
                  {
                    dict.story
                      .returnToDraft
                  }
                </span>
              </button>
            )}

          {/* Revert unpublished revision */}
          {isPublishedStory && (
            <button
              type="button"
              onClick={() =>
                setRevertDialogOpen(
                  true
                )
              }
              disabled={
                isSaving
              }
              className="
                inline-flex
                h-8
                items-center
                gap-1
                rounded-lg
                border
                border-border
                bg-white
                px-3
                text-xs
                font-semibold
                text-muted-foreground
                transition-colors
                hover:border-breaking/30
                hover:bg-breaking/5
                hover:text-breaking
                focus-visible:outline-none
                focus-visible:ring-2
                focus-visible:ring-ring
                disabled:cursor-not-allowed
                disabled:opacity-50
              "
              aria-label={
                revertChangesLabel
              }
              title={
                revertChangesLabel
              }
            >
              <RotateCcw
                className="h-3.5 w-3.5"
                aria-hidden
              />

              <span className="hidden xl:inline">
                {
                  revertChangesLabel
                }
              </span>
            </button>
          )}

          {/* Archive */}
          {userIsEditor &&
            status !==
              'archived' && (
              <button
                type="button"
                onClick={
                  ()=>setArchiveDialogOpen(true)
                }
                disabled={
                  isSaving
                }
                className="
                  inline-flex
                  h-8
                  w-8
                  items-center
                  justify-center
                  rounded-lg
                  border
                  border-border
                  bg-white
                  text-muted-foreground
                  transition-colors
                  hover:border-breaking/30
                  hover:bg-breaking/5
                  hover:text-breaking
                  focus-visible:outline-none
                  focus-visible:ring-2
                  focus-visible:ring-ring
                  disabled:cursor-not-allowed
                  disabled:opacity-50
                "
                aria-label={
                  dict.story
                    .archive
                }
                title={
                  dict.story
                    .archive
                }
              >
                <Archive
                  className="h-3.5 w-3.5"
                  aria-hidden
                />
              </button>
            )}
        </div>
      </div>

      <ConfirmStoryAction open={revertDialogOpen} onOpenChange={setRevertDialogOpen} locale={locale} title={revertTitle} description={revertDescription} action={revertChangesLabel} onConfirm={confirmRevert} disabled={isSaving}/>
      <ConfirmStoryAction open={archiveDialogOpen} onOpenChange={setArchiveDialogOpen} locale={locale} title={locale==='es'?'¿Archivar artículo?':'Archive story?'} description={locale==='es'?'El artículo se archivará y dejará de estar disponible al público.':'The story will be archived and will no longer be publicly available.'} action={dict.story.archive} onConfirm={()=>{setArchiveDialogOpen(false);onArchive();}} disabled={isSaving}/>
    </>
  );
}
function ConfirmStoryAction({open,onOpenChange,locale,title,description,action,onConfirm,disabled}:{open:boolean;onOpenChange:(value:boolean)=>void;locale:'en'|'es';title:string;description:string;action:string;onConfirm:()=>void;disabled:boolean}){
 const es=locale==='es';
 return <AlertDialog.Root open={open} onOpenChange={onOpenChange}><AlertDialog.Portal><AlertDialog.Overlay className="fixed inset-0 z-[110] bg-deep/55"/><AlertDialog.Content className="fixed left-1/2 top-1/2 z-[111] w-[calc(100%-2rem)] max-w-md -translate-x-1/2 -translate-y-1/2 space-y-4 rounded-xl border border-border bg-white p-5 shadow-xl"><AlertDialog.Title className="text-base font-semibold text-deep">{title}</AlertDialog.Title><AlertDialog.Description className="text-sm leading-relaxed text-muted-foreground">{description}</AlertDialog.Description><div className="flex flex-wrap justify-end gap-2"><AlertDialog.Cancel asChild><button type="button" className="rounded-lg border border-border px-4 py-2 text-sm font-semibold focus-visible:ring-2 focus-visible:ring-ring">{es?'Cancelar':'Cancel'}</button></AlertDialog.Cancel><AlertDialog.Action asChild><button type="button" disabled={disabled} onClick={onConfirm} className="rounded-lg bg-breaking px-4 py-2 text-sm font-semibold text-white focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50">{action}</button></AlertDialog.Action></div></AlertDialog.Content></AlertDialog.Portal></AlertDialog.Root>;
}
