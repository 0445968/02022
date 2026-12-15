'use client';

import {
  Archive,
  CheckCircle2,
  Copy,
  ExternalLink,
  Heart,
  MoreHorizontal,
  RotateCcw,
  Trash2,
} from '@/components/icons/solar-icons';

import {useState} from 'react';
import * as Menu from '@radix-ui/react-dropdown-menu';

import { cn } from '@/lib/utils';

import type {
  MediaAsset,
} from '@/types/editorial';

/* ========================================================= */
/* TYPES */
/* ========================================================= */

interface MediaAssetMenuProps {
  asset: MediaAsset;

  onOpen: (
    asset: MediaAsset
  ) => void;

  onFavorite: (
    asset: MediaAsset
  ) => void;

  onApprove: (
    asset: MediaAsset
  ) => void;

  onArchive: (
    asset: MediaAsset
  ) => void;

  onTrash: (
    asset: MediaAsset
  ) => void;

  onRestore: (
    asset: MediaAsset
  ) => void;

  loadingAction?:
    | 'favorite'
    | 'approve'
    | 'archive'
    | 'trash'
    | 'restore'
    | null;
}

/* ========================================================= */
/* COMPONENT */
/* ========================================================= */

export function MediaAssetMenu({
  asset,
  onOpen,
  onFavorite,
  onApprove,
  onArchive,
  onTrash,
  onRestore,
  loadingAction = null,
}: MediaAssetMenuProps) {
  const [
    open,
    setOpen,
  ] = useState(false);

  /* ======================================================= */
  /* HELPERS */
  /* ======================================================= */

  function runAction(
    callback: () => void
  ) {
    callback();

    setOpen(
      false
    );
  }

  async function copyUrl() {
    try {
      await navigator.clipboard.writeText(
        asset.url
      );
    } catch {
      /*
       * Clipboard failures are intentionally silent here.
       * The inspector exposes the same action with fuller
       * error handling.
       */
    }

    setOpen(
      false
    );
  }

  const busy =
    Boolean(
      loadingAction
    );

  /* ======================================================= */
  /* RENDER */
  /* ======================================================= */

  return (
    <Menu.Root open={open} onOpenChange={setOpen} modal={false}>
      <Menu.Trigger asChild><button
        type="button"
        onClick={event=>event.stopPropagation()}
        aria-label={`More options for ${asset.fileName}`}
        aria-expanded={
          open
        }
        title="More options"
        className={cn(
          `
            inline-flex
            h-8
            w-8
            items-center
            justify-center
            rounded-lg
            border
            border-black/10
            bg-white/95
            text-muted-foreground
            shadow-sm
            backdrop-blur
            transition
            hover:bg-white
            hover:text-foreground
          `,
          open &&
            `
              bg-white
              text-foreground
            `
        )}
      >
        <MoreHorizontal
          className="
            h-4
            w-4
          "
          aria-hidden
        />
      </button></Menu.Trigger>
      <Menu.Portal>
        <Menu.Content align="end" sideOffset={6} collisionPadding={12}
          className="z-[100] w-52 max-h-[var(--radix-dropdown-menu-content-available-height)] overflow-y-auto rounded-xl border border-border bg-white p-1.5 shadow-xl"
          onClick={event=>event.stopPropagation()}
        >
          {/* =============================================== */}
          {/* PRIMARY */}
          {/* =============================================== */}

          <MenuButton
            label="Open details"
            icon={
              ExternalLink
            }
            disabled={
              busy
            }
            onClick={() =>
              runAction(
                () =>
                  onOpen(
                    asset
                  )
              )
            }
          />

          <MenuButton
            label={
              asset.isFavorite
                ? 'Remove favorite'
                : 'Add to favorites'
            }
            icon={
              Heart
            }
            active={
              asset.isFavorite
            }
            loading={
              loadingAction ===
              'favorite'
            }
            disabled={
              busy
            }
            onClick={() =>
              runAction(
                () =>
                  onFavorite(
                    asset
                  )
              )
            }
          />

          <MenuButton
            label="Copy media URL"
            icon={
              Copy
            }
            disabled={
              busy
            }
            onClick={() =>
              void copyUrl()
            }
          />

          <div
            className="
              my-1.5
              h-px
              bg-border
            "
          />

          {/* =============================================== */}
          {/* WORKFLOW */}
          {/* =============================================== */}

          {asset.status !==
            'approved' &&
            asset.status !==
              'trashed' && (
              <MenuButton
                label="Approve"
                icon={
                  CheckCircle2
                }
                loading={
                  loadingAction ===
                  'approve'
                }
                disabled={
                  busy
                }
                onClick={() =>
                  runAction(
                    () =>
                      onApprove(
                        asset
                      )
                  )
                }
              />
            )}

          {asset.status !==
            'archived' &&
            asset.status !==
              'trashed' && (
              <MenuButton
                label="Archive"
                icon={
                  Archive
                }
                loading={
                  loadingAction ===
                  'archive'
                }
                disabled={
                  busy
                }
                onClick={() =>
                  runAction(
                    () =>
                      onArchive(
                        asset
                      )
                  )
                }
              />
            )}

          {asset.status !==
            'trashed' && (
              <MenuButton
                label="Move to trash"
                icon={
                  Trash2
                }
                danger
                loading={
                  loadingAction ===
                  'trash'
                }
                disabled={
                  busy
                }
                onClick={() =>
                  runAction(
                    () =>
                      onTrash(
                        asset
                      )
                  )
                }
              />
            )}

          {asset.status ===
            'trashed' && (
              <MenuButton
                label="Restore"
                icon={
                  RotateCcw
                }
                loading={
                  loadingAction ===
                  'restore'
                }
                disabled={
                  busy
                }
                onClick={() =>
                  runAction(
                    () =>
                      onRestore(
                        asset
                      )
                  )
                }
              />
            )}
        </Menu.Content>
      </Menu.Portal>
    </Menu.Root>
  );
}

/* ========================================================= */
/* MENU BUTTON */
/* ========================================================= */

function MenuButton({
  label,
  icon: Icon,
  danger = false,
  active = false,
  loading = false,
  disabled = false,
  onClick,
}: {
  label: string;

  icon: typeof Archive;

  danger?: boolean;

  active?: boolean;

  loading?: boolean;

  disabled?: boolean;

  onClick: () => void;
}) {
  return (
    <Menu.Item
      onSelect={onClick}
      disabled={disabled}
      className={cn(
        `
          flex
          w-full
          items-center
          gap-2.5
          rounded-lg
          px-2.5
          py-2
          text-left
          text-sm
          font-medium
          transition
          cursor-pointer outline-none
          data-[highlighted]:bg-surface-muted
          data-[disabled]:pointer-events-none
          data-[disabled]:opacity-40
        `,
        danger
          ? `
            text-breaking
            hover:bg-breaking/5
          `
          : active
            ? `
              bg-primary/5
              text-primary
              hover:bg-primary/10
            `
            : `
              text-foreground
              hover:bg-surface-muted
            `
      )}
    >
      <Icon
        className={cn(
          `
            h-4
            w-4
            shrink-0
          `,
          loading &&
            'animate-pulse'
        )}
        aria-hidden
      />

      <span
        className="
          min-w-0
          flex-1
        "
      >
        {loading
          ? 'Working...'
          : label}
      </span>
    </Menu.Item>
  );
}