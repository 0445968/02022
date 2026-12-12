'use client';

import {
  useEffect,
  useState,
} from 'react';

import {
  ImagePlus,
  Save,
  Trash2,
} from 'lucide-react';

import type {
  EditorialBylineStatus,
} from '@/lib/db/database.types';

import type {
  EditorialProfile,
  MediaAsset,
} from '@/types/editorial';

export interface AuthorProfileFormValues {
  bylineName: string;
  editorialTitle: string;
  bio: string;
  bylineStatus: EditorialBylineStatus;
  headshotMediaId: string | null;
}

interface AuthorProfileFormProps {
  author: EditorialProfile;
  locale?:'en'|'es';

  headshot: MediaAsset | null;

  onChooseHeadshot: () => void;

  onRemoveHeadshot: () => void;

  onDirtyChange?: (dirty:boolean)=>void;
  onSavingChange?: (saving:boolean)=>void;
  onSave: (
    values: AuthorProfileFormValues
  ) => Promise<void> | void;
}

function getInitials(
  name: string
) {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) =>
      part.charAt(0)
    )
    .join('')
    .toUpperCase();
}

export function AuthorProfileForm({
  author,
  locale='en',
  headshot,
  onChooseHeadshot,
  onRemoveHeadshot,
  onDirtyChange,
  onSavingChange,
  onSave,
}: AuthorProfileFormProps) {
  const t=(en:string,es:string)=>locale==='es'?es:en;
  const [
    bylineName,
    setBylineName,
  ] = useState(
    author.bylineName
  );

  const [
    editorialTitle,
    setEditorialTitle,
  ] = useState(
    author.editorialTitle ??
      ''
  );

  const [
    bio,
    setBio,
  ] = useState(
    author.bio ?? ''
  );

  const [
    bylineStatus,
    setBylineStatus,
  ] =
    useState<EditorialBylineStatus>(
      author.bylineStatus
    );

  const [
    saving,
    setSaving,
  ] = useState(false);

  const [
    saved,
    setSaved,
  ] = useState(false);

  const [
    error,
    setError,
  ] = useState<
    string | null
  >(null);

  // Reset edited fields only when the actual author snapshot changes.
  const snapshot=JSON.stringify([author.id,author.bylineName,author.editorialTitle,author.bio,author.bylineStatus]);
  const [previousSnapshot,setPreviousSnapshot]=useState(snapshot);
  if(snapshot!==previousSnapshot){
    setPreviousSnapshot(snapshot);
    setBylineName(author.bylineName);
    setEditorialTitle(author.editorialTitle??'');
    setBio(author.bio??'');
    setBylineStatus(author.bylineStatus);
    setSaved(false);setError(null);
  }

  const originalHeadshotId =
    author.headshot?.id ??
    null;

  const currentHeadshotId =
    headshot?.id ??
    null;

  const hasChanges =
    bylineName !==
      author.bylineName ||
    editorialTitle !==
      (author.editorialTitle ??
        '') ||
    bio !==
      (author.bio ?? '') ||
    bylineStatus !==
      author.bylineStatus ||
    currentHeadshotId !==
      originalHeadshotId;

  useEffect(()=>{onDirtyChange?.(hasChanges);},[hasChanges,onDirtyChange]);
  useEffect(()=>{onSavingChange?.(saving);},[saving,onSavingChange]);
  async function handleSubmit(
    event: React.FormEvent<HTMLFormElement>
  ) {
    event.preventDefault();
    if(saving||!hasChanges)return;

    const trimmedName =
      bylineName.trim();

    if (!trimmedName) {
      setError(
        'Byline name is required.'
      );

      return;
    }

    setSaving(true);
    setSaved(false);
    setError(null);

    try {
      await onSave({
        bylineName:
          trimmedName,

        editorialTitle:
          editorialTitle.trim(),

        bio:
          bio.trim(),

        bylineStatus,

        headshotMediaId:
          headshot?.id ??
          null,
      });

      setSaved(true);

      window.setTimeout(
        () => {
          setSaved(false);
        },
        2500
      );
    } catch (
      saveError
    ) {
      setError(
        saveError instanceof Error
          ? saveError.message
          : 'Unable to save author profile.'
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <form
      onSubmit={
        handleSubmit
      }
      aria-busy={saving}
      className="
        space-y-4
      "
    >
      {/* =====================================================
          PROFILE PHOTO
      ===================================================== */}

      <section>
        <div>
          <h3
            className="
              font-interface
              text-sm
              font-semibold
              text-deep
            "
          >
            {t('Profile photo','Foto de perfil')}
          </h3>

          <p
            className="
              mt-1
              text-sm
              text-muted-foreground
            "
          >
            {author.readerAvatarUrl?t('The linked reader has selected a shared picture. This media photo remains the fallback.','El lector vinculado eligió una foto compartida. Esta imagen se conserva como alternativa.'):t('This photo is used on the linked reader profile and public author bylines unless the reader chooses another avatar.','Esta foto se usa en el perfil vinculado y la firma editorial salvo que el lector elija otro avatar.')}
          </p>
        </div>

        <div
          className="
            mt-2
            flex
            flex-col
            gap-3
            sm:flex-row
            sm:items-center
          "
        >
          <div
            className="
              flex
              h-16
              w-16
              shrink-0
              items-center
              justify-center
              overflow-hidden
              rounded-full
              bg-surface-subtle
              ring-1
              ring-border
            "
          >
            {headshot?.url ? (
              <img
                src={
                  headshot.url
                }
                alt={
                  bylineName
                    ? `${bylineName} profile photo`
                    : 'Author profile photo'
                }
                className="
                  h-full
                  w-full
                  object-cover
                "
              />
            ) : (
              <span
                className="
                  font-interface
                  text-xl
                  font-bold
                  text-deep
                "
              >
                {getInitials(
                  bylineName ||
                    author.bylineName
                )}
              </span>
            )}
          </div>

          <div
            className="
              flex
              flex-wrap
              gap-2
            "
          >
            <button
              type="button"
              onClick={
                onChooseHeadshot
              }
              className="
                inline-flex
                h-10
                items-center
                gap-2
                rounded-lg
                border
                border-border
                bg-white
                px-4
                font-interface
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
              <ImagePlus
                className="
                  h-4
                  w-4
                "
                aria-hidden
              />

              {headshot
                ? t('Change photo','Cambiar foto')
                : t('Choose photo','Elegir foto')}
            </button>

            {headshot && (
              <button
                type="button"
                onClick={
                  onRemoveHeadshot
                }
                className="
                  inline-flex
                  h-10
                  items-center
                  gap-2
                  rounded-lg
                  border
                  border-border
                  bg-white
                  px-4
                  font-interface
                  text-sm
                  font-semibold
                  text-destructive
                  transition-colors
                  hover:bg-destructive/5
                  focus-visible:outline-none
                  focus-visible:ring-2
                  focus-visible:ring-ring
                "
              >
                <Trash2
                  className="
                    h-4
                    w-4
                  "
                  aria-hidden
                />

                {t('Remove','Quitar')}
              </button>
            )}
          </div>
        </div>
      </section>

      <div
        className="
          h-px
          bg-border
        "
      />

      {/* =====================================================
          BYLINE NAME
      ===================================================== */}

      <div>
        <label
          htmlFor="author-byline-name"
          className="
            font-interface
            text-sm
            font-semibold
            text-deep
          "
        >
          {t('Byline name','Nombre de firma')}
        </label>

        <p
          className="
            mt-1
            text-xs
            text-muted-foreground
          "
        >
          {t('The public name shown on stories.','El nombre público que aparece en los artículos.')}
        </p>

        <input
          id="author-byline-name"
          type="text"
          value={
            bylineName
          }
          onChange={(
            event
          ) =>
            setBylineName(
              event.target.value
            )
          }
          required
          className="
            mt-2
            h-9
            w-full
            rounded-lg
            border
            border-input
            bg-background
            px-3
            text-sm
            text-foreground
            outline-none
            transition-colors
            focus:border-primary
            focus:ring-2
            focus:ring-primary/15
          "
        />
      </div>

      {/* =====================================================
          EDITORIAL TITLE
      ===================================================== */}

      <div>
        <label
          htmlFor="author-editorial-title"
          className="
            font-interface
            text-sm
            font-semibold
            text-deep
          "
        >
          {t('Editorial title','Cargo editorial')}
        </label>

        <p
          className="
            mt-1
            text-xs
            text-muted-foreground
          "
        >
          {t('For example: Staff Writer, Editor, or Contributor.','Por ejemplo: periodista, editor o colaborador.')}
        </p>

        <input
          id="author-editorial-title"
          type="text"
          value={
            editorialTitle
          }
          onChange={(
            event
          ) =>
            setEditorialTitle(
              event.target.value
            )
          }
          placeholder="Staff Writer"
          className="
            mt-2
            h-9
            w-full
            rounded-lg
            border
            border-input
            bg-background
            px-3
            text-sm
            text-foreground
            outline-none
            transition-colors
            placeholder:text-muted-foreground
            focus:border-primary
            focus:ring-2
            focus:ring-primary/15
          "
        />
      </div>

      {/* =====================================================
          BIOGRAPHY
      ===================================================== */}

      <div>
        <label
          htmlFor="author-bio"
          className="
            font-interface
            text-sm
            font-semibold
            text-deep
          "
        >
          {t('Biography','Biografía')}
        </label>

        <p
          className="
            mt-1
            text-xs
            text-muted-foreground
          "
        >
          {t('A short biography for the author profile.','Una breve biografía para el perfil del autor.')}
        </p>

        <textarea
          id="author-bio"
          value={
            bio
          }
          onChange={(
            event
          ) =>
            setBio(
              event.target.value
            )
          }
          rows={4}
          placeholder={t("Write a short author biography…","Escriba una breve biografía…")}
          className="
            mt-3
            w-full
            resize-y
            rounded-lg
            border
            border-input
            bg-background
            px-3
            py-3
            text-sm
            leading-6
            text-foreground
            outline-none
            transition-colors
            placeholder:text-muted-foreground
            focus:border-primary
            focus:ring-2
            focus:ring-primary/15
          "
        />
      </div>

      {/* =====================================================
          STATUS
      ===================================================== */}

      <div>
        <label
          htmlFor="author-status"
          className="
            font-interface
            text-sm
            font-semibold
            text-deep
          "
        >
          {t('Byline status','Estado de firma')}
        </label>

        <select
          id="author-status"
          value={
            bylineStatus
          }
          onChange={(
            event
          ) =>
            setBylineStatus(
              event.target
                .value as EditorialBylineStatus
            )
          }
          className="
            mt-2
            h-9
            w-full
            max-w-xs
            rounded-lg
            border
            border-input
            bg-background
            px-3
            text-sm
            text-foreground
            outline-none
            transition-colors
            focus:border-primary
            focus:ring-2
            focus:ring-primary/15
          "
        >
          <option value="active">
            {t('Active','Activo')}
          </option>

          <option value="former">
            {t('Former','Anterior')}
          </option>

          <option value="hidden">
            {t('Hidden','Oculto')}
          </option>
        </select>

        <p
          className="
            mt-2
            max-w-lg
            text-xs
            leading-5
            text-muted-foreground
          "
        >
          {t('Active profiles can be displayed publicly. Former preserves historical bylines. Hidden removes the contributor from public listings.','Los perfiles activos pueden mostrarse públicamente. Anterior conserva firmas históricas. Oculto excluye al colaborador de las listas públicas.')}
        </p>
      </div>

      {/* =====================================================
          ERROR
      ===================================================== */}

      {error && (
        <div
          role="alert"
          className="
            rounded-lg
            border
            border-breaking/20
            bg-breaking/5
            px-4
            py-3
            text-sm
            text-breaking
          "
        >
          {error}
        </div>
      )}

      {/* =====================================================
          SAVE
      ===================================================== */}

      <div
        className="
          flex
          items-center
          gap-3
          border-t
          border-border
          pt-3
        "
      >
        <button
          type="submit"
          disabled={
            saving ||
            !hasChanges ||
            !bylineName.trim()
          }
          className="
            inline-flex
            h-10
            items-center
            gap-2
            rounded-lg
            bg-primary
            px-4
            font-interface
            text-sm
            font-semibold
            text-white
            transition-colors
            hover:bg-primary/90
            focus-visible:outline-none
            focus-visible:ring-2
            focus-visible:ring-ring
            disabled:pointer-events-none
            disabled:opacity-50
          "
        >
          <Save
            className="
              h-4
              w-4
            "
            aria-hidden
          />

          {saving
            ? t('Saving…','Guardando…')
            : t('Save changes','Guardar cambios')}
        </button>

        {hasChanges&&!saving&&<span role="status" className="text-xs text-muted-foreground">{t('Unsaved changes','Cambios sin guardar')}</span>}
        {saved && !hasChanges && (
          <span role="status" aria-live="polite"
            className="
              font-interface
              text-sm
              font-medium
              text-muted-foreground
            "
          >
            {t('Saved','Guardado')}
          </span>
        )}
      </div>
    </form>
  );
}