'use client';
import Link from 'next/link';
import {MEDIA_GROUPS,type MediaGroup,type MediaSmartView} from '@/lib/permissions/media-library-views';
import {NewsroomToolbarActions} from '@/components/editorial/newsroom-page-toolbar';

import {
  Archive,
  Clock3,
  Grid2X2,
  Heart,
  Images,
  LayoutGrid,
  List,
  Trash2,
  Upload,
  UserRound,
} from '@/components/icons/solar-icons';

import { cn } from '@/lib/utils';

import type {
  MediaLibrarySection,
  MediaViewMode,
} from './MediaLibrary';

/* ========================================================= */
/* TYPES */
/* ========================================================= */

interface MediaLibraryHeaderProps {
  locale?:'en'|'es';
  group:MediaGroup;onGroupChange:(group:MediaGroup)=>void;
  smartView:MediaSmartView;onSmartViewChange:(view:MediaSmartView)=>void;
  privateAudioEnabled?:boolean;
  total: number;

  section: MediaLibrarySection;

  viewMode: MediaViewMode;

  selectedCount?: number;

  onSectionChange: (
    section: MediaLibrarySection
  ) => void;

  onViewModeChange: (
    mode: MediaViewMode
  ) => void;

  onUpload: () => void;
}

/* ========================================================= */
/* SECTION CONFIG */
/* ========================================================= */

const SECTIONS: {
  value: MediaLibrarySection;
  label: string;
  icon: typeof Images;
}[] = [
  {
    value: 'library',
    label: 'All active',
    icon: Images,
  },
  {
    value: 'recent',
    label: 'Recent',
    icon: Clock3,
  },
  {
    value: 'mine',
    label: 'My uploads',
    icon: UserRound,
  },
  {
    value: 'favorites',
    label: 'Favorites',
    icon: Heart,
  },
  {
    value: 'archived',
    label: 'Archived',
    icon: Archive,
  },
  {
    value: 'trash',
    label: 'Trash',
    icon: Trash2,
  },
];

/* ========================================================= */
/* VIEW CONFIG */
/* ========================================================= */

const VIEW_MODES: {
  value: MediaViewMode;
  label: string;
  icon: typeof LayoutGrid;
}[] = [
  {
    value: 'grid',
    label: 'Grid view',
    icon: LayoutGrid,
  },
  {
    value: 'compact',
    label: 'Compact view',
    icon: Grid2X2,
  },
  {
    value: 'list',
    label: 'List view',
    icon: List,
  },
];

/* ========================================================= */
/* COMPONENT */
/* ========================================================= */

export function MediaLibraryHeader({
  locale='en',group,onGroupChange,smartView,onSmartViewChange,privateAudioEnabled=false,
  total,
  section,
  viewMode,
  selectedCount = 0,
  onSectionChange,
  onViewModeChange,
  onUpload,
}: MediaLibraryHeaderProps) {
  const t=(en:string,es:string)=>locale==='es'?es:en;
  const labels:Record<string,string>={Library:'Biblioteca','All active':'Activos',Recent:'Recientes','My uploads':'Mis archivos',Favorites:'Favoritos',Unused:'Sin usar',Archived:'Archivados',Trash:'Papelera','Grid view':'Vista de cuadrícula','Compact view':'Vista compacta','List view':'Vista de lista'};
  const localLabel=(label:string)=>t(label,labels[label]??label);
  const groupLabels:Record<MediaGroup,[string,string]>={all:['All files','Todos'],images:['Images','Imágenes'],videos:['Videos','Videos'],audio:['Audio','Audio'],files:['Files','Archivos']};
  return (
    <div
      className="
        border-b
        border-border
        bg-background
      "
    >
      {/* ================================================= */}
      {/* TOP ROW */}
      {/* ================================================= */}

      <div
        className="
          flex
          flex-col
          gap-3
          pb-3
          lg:flex-row
          lg:items-end
          lg:justify-between
        "
      >
        <div
          className="
            min-w-0
          "
        >


          <div
            className="
              flex
              flex-wrap
              items-end
              gap-x-3
              gap-y-1
            "
          >
            <h1
              className="
                font-headline
                text-xl
                font-bold
                leading-none
                tracking-[-0.035em]
                text-deep
              "
            >
              {t('Media Library','Biblioteca multimedia')}
            </h1>

            <span
              className="
                pb-0.5
                text-sm
                font-medium
                text-muted-foreground
              "
            >
              {total.toLocaleString()}
              {' '}
              {total === 1
                ? t('asset','archivo')
                : t('assets','archivos')}
            </span>
          </div>


        </div>

        <NewsroomToolbarActions>        <div
          className="
            flex
            shrink-0
            flex-wrap
            items-center
            gap-2
          "
        >
          {selectedCount > 0 && (
            <div
              className="
                flex
                h-10
                items-center
                rounded-lg
                border
                border-border
                bg-surface-muted
                px-3
                text-sm
                font-semibold
                text-foreground
              "
            >
              {selectedCount}{' '}
              {t('selected','seleccionados')}
            </div>
          )}

          <button
            type="button"
            onClick={onUpload}
            className="
              inline-flex
              h-10
              items-center
              justify-center
              gap-2
              rounded-lg
              bg-deep
              px-4
              text-sm
              font-bold
              text-white
              transition
              hover:opacity-90
              focus:outline-none
              focus:ring-2
              focus:ring-primary/30
            "
          >
            <Upload
              className="
                h-4
                w-4
              "
              aria-hidden
            />

            {t('Upload media','Subir archivos')}
          </button>


        </div></NewsroomToolbarActions>
      </div>

      {/* ================================================= */}
      {/* FILE TYPE AND SMART VIEWS */}
      {/* ================================================= */}

      <div className="flex flex-wrap items-center justify-between gap-3 pb-3">
        <div role="group" aria-label={t('File types','Tipos de archivo')} className="flex flex-wrap items-center gap-1">
          {MEDIA_GROUPS.map(key=><button type="button" key={key} aria-pressed={group===key} onClick={()=>onGroupChange(key)} className={cn('rounded-lg px-3 py-2 text-sm font-semibold transition-colors',group===key?'bg-deep text-white':'text-muted-foreground hover:bg-surface-muted hover:text-foreground')}>{t(...groupLabels[key])}</button>)}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {group==='audio'&&privateAudioEnabled&&<Link href="/newsroom/media/audio" className="rounded-lg border border-border px-3 py-2 text-sm font-medium text-primary">{t('Private audio workspace','Audio privado')}</Link>}
          {section!=='archived'&&section!=='trash'&&<select aria-label={t('Smart collection','Colección inteligente')} value={smartView} onChange={e=>onSmartViewChange(e.target.value as MediaSmartView)} className="rounded-lg border border-border bg-white px-3 py-2 text-sm"><option value="all">{t('All matching files','Todos los archivos')}</option><option value="missing_metadata">{t('Missing title or rights','Sin título o derechos')}</option><option value="license_attention">{t('Expired or expiring licenses','Licencias vencidas o próximas')}</option></select>}
        </div>
      </div>
      <NewsroomToolbarActions>
      <div
        className="
          flex
          flex-col
          gap-2
          pb-2
          xl:flex-row
          xl:items-center
          xl:justify-between
        "
      >
        <div
          className="
            min-w-0
            overflow-x-auto
          "
        >
          <div
            className="
              flex
              min-w-max
              items-center
              gap-1
            "
          >
            {SECTIONS.map(
              ({
                value,
                label,
                icon: Icon,
              }) => {
                const active =
                  section === value;

                return (
                  <button
                    key={value}
                    type="button"
                    aria-pressed={active}
                    onClick={() =>
                      onSectionChange(
                        value
                      )
                    }
                    className={cn(
                      `
                        inline-flex
                        h-9
                        items-center
                        gap-2
                        rounded-lg
                        px-3
                        text-sm
                        font-semibold
                        transition
                      `,
                      active
                        ? `
                          bg-deep
                          text-white
                        `
                        : `
                          text-muted-foreground
                          hover:bg-surface-muted
                          hover:text-foreground
                        `
                    )}
                  >
                    <Icon
                      className="
                        h-4
                        w-4
                      "
                      aria-hidden
                    />

                    {localLabel(label)}
                  </button>
                );
              }
            )}
          </div>
        </div>

        {/* =============================================== */}
        {/* VIEW CONTROLS */}
        {/* =============================================== */}

        <div
          className="
            flex
            items-center
            gap-1
            self-start
            rounded-lg
            border
            border-border
            bg-white
            p-1
            xl:self-auto
          "
        >
          {VIEW_MODES.map(
            ({
              value,
              label,
              icon: Icon,
            }) => {
              const active =
                viewMode === value;

              return (
                <button
                  key={value}
                  type="button"
                  onClick={() =>
                    onViewModeChange(
                      value
                    )
                  }
                  aria-pressed={active}
                  aria-label={localLabel(label)}
                  title={localLabel(label)}
                  className={cn(
                    `
                      inline-flex
                      h-8
                      w-8
                      items-center
                      justify-center
                      rounded-md
                      transition
                    `,
                    active
                      ? `
                        bg-deep
                        text-white
                      `
                      : `
                        text-muted-foreground
                        hover:bg-surface-muted
                        hover:text-foreground
                      `
                  )}
                >
                  <Icon
                    className="
                      h-4
                      w-4
                    "
                    aria-hidden
                  />
                </button>
              );
            }
          )}
        </div>
      </div>
      </NewsroomToolbarActions>
    </div>
  );
}