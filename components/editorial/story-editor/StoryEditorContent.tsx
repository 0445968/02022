'use client';

import {useState,type Dispatch,type SetStateAction} from 'react';
import {EditorialRelationshipsPanel} from './EditorialRelationshipsPanel';
import {editorialRelationships,hasEditorialRelationships,validEditorialRelationships,withEditorialRelationships,stripEditorialRelationships} from '@/lib/permissions/editorial-relationships';
import {EditorialBlocksPanel} from './EditorialBlocksPanel';
import {editorialBlocks,validEditorialBlocks,withEditorialBlocks,blockKindsFor,structuredContentReady} from '@/lib/permissions/editorial-blocks';
import {LinkedRecordingPicker} from './LinkedRecordingPicker';
import {EditorialMediaPanel} from './EditorialMediaPanel';
import {editorialMedia,hasEditorialMedia,withEditorialMedia,stripEditorialMedia,changeMediaRole,isMediaFormat,validEditorialMedia} from '@/lib/permissions/editorial-media';
import {EditorialFormatControls} from './EditorialFormatControls';
import {editorialSpec,withEditorialSpec,validEditorialBody,editorialPublicationReady,toolsFor,bodyHasEditorialContent} from '@/lib/permissions/editorial-formats';
import {DEFAULT_STORY_TYPE,type StoryType} from '@/lib/permissions/story-types';
import {
  Save,
} from 'lucide-react';

import {ArticleAudioPicker} from '@/components/editorial/story-editor/ArticleAudioPicker';
import type {AudioAsset} from '@/lib/permissions/article-audio';
import {ARTICLE_LAYOUTS,articleLayout,isArticleLayout,withArticleLayout} from '@/lib/permissions/article-layout';
import type {
  Dictionary,
} from '@/lib/i18n/dictionaries';

import type {
  StoryLanguage,
} from '@/lib/db/database.types';

import {
  RichTextEditor,
} from '@/components/editorial/rich-text-editor';

import {
  StoryDetailsToolbar,
} from '@/components/editorial/story-editor/StoryDetailsToolbar';

/* ========================================================= */
/* TYPES */
/* ========================================================= */

interface StoryEditorContentProps {
  dict: Dictionary;
  storyId:string;
  unifiedEditorial?:boolean;
  structuredPublication?:boolean;
  recordingPublication?:boolean;
  storyType?:StoryType;
  audioOptions?:AudioAsset[];

  userId: string;

  language: StoryLanguage;

  headline: string;

  subheadline: string;

  summary: string;

  body: Record<
    string,
    unknown
  >;

  isSaving: boolean;

  setHeadline: (
    value: string
  ) => void;

  setSubheadline: (
    value: string
  ) => void;

  setSummary: (
    value: string
  ) => void;

  setBody: Dispatch<SetStateAction<Record<string,unknown>>>;

  onSaveVersion: () => void;
}

/* ========================================================= */
/* COMPONENT */
/* ========================================================= */

export function StoryEditorContent({
  dict,
  storyId,
  unifiedEditorial=false,
  structuredPublication=false,
  recordingPublication=false,
  storyType=DEFAULT_STORY_TYPE,
  audioOptions,
  userId,
  language,
  headline,
  subheadline,
  summary,
  body,
  isSaving,
  setHeadline,
  setSubheadline,
  setSummary,
  setBody,
  onSaveVersion,
}: StoryEditorContentProps) {
  const [showOptionalBody,setShowOptionalBody]=useState(false);
  const safe=validEditorialBody(body)&&validEditorialMedia(body)&&validEditorialBlocks(body)&&validEditorialRelationships(body,storyId),spec=safe?editorialSpec(body):null;
  const tools=spec?toolsFor(storyType,spec):[];
  const adaptive=unifiedEditorial&&spec!==null;
  const showBody=!adaptive||tools.includes('body')||tools.includes('gallery')||bodyHasEditorialContent(body)||showOptionalBody;
  const es=language==='es';
  const publicationCandidate=!!spec&&structuredContentReady(body)&&(isMediaFormat(spec.format)?recordingPublication&&(!editorialBlocks(body).length||structuredPublication):spec.format==='written'&&structuredPublication&&!hasEditorialRelationships(body));
  const blocks=safe?editorialBlocks(body):[];
  const relationships=safe?editorialRelationships(body):{};
  const availableBlocks=spec?blockKindsFor(tools,spec):[];
  return (
    <div
      className="
        min-w-0
        flex-1
        overflow-y-auto
        overscroll-contain
        bg-white
      "
    >
      {/* =================================================== */}
      {/* STORY DETAILS TOOLBAR */}
      {/* =================================================== */}

      <StoryDetailsToolbar
        dict={dict}
        language={language}
        headline={headline}
        subheadline={subheadline}
        summary={summary}
        setHeadline={setHeadline}
        setSubheadline={setSubheadline}
        setSummary={setSummary}
      />

      {adaptive&&spec?<div className="mx-auto max-w-3xl space-y-3 px-6 pt-4 lg:px-12"><EditorialFormatControls locale={es?'es':'en'} type={storyType} spec={spec} geometry={articleLayout(body)} disabled={isSaving} onSpec={v=>{if(v.format!==spec.format&&hasEditorialMedia(body)&&!window.confirm(es?'¿Quitar las selecciones de multimedia? Los archivos permanecerán en la biblioteca.':'Remove media selections? Files will stay in the Library.'))return;if(relationships.series&&v.treatment!=='episode'&&!window.confirm(es?'¿Quitar el programa de pódcast?':'Remove the podcast show assignment?'))return;setBody(prev=>{const refs=editorialRelationships(prev);const next=withEditorialSpec(stripEditorialRelationships(v.format!==spec.format?stripEditorialMedia(prev):prev),v);return withEditorialRelationships(next,{...refs,series:v.treatment==='episode'?refs.series:undefined},storyId);});}} onGeometry={v=>setBody(prev=>withArticleLayout(prev,v))}/>{(!editorialPublicationReady(body)||blocks.length>0||hasEditorialRelationships(body))&&<p role="status" className="rounded-lg border border-border bg-surface-muted p-3 text-xs">{publicationCandidate?(es?'Revise y confirme la versión guardada antes de publicar.':'Review and confirm the saved copy before publishing.'):(es?'Solo borrador: complete los campos o habilite la publicación de este formato.':'Draft only: complete required fields or enable publication for this format.')}</p>}{!tools.includes('body')&&!bodyHasEditorialContent(body)&&<button type="button" className="text-xs font-semibold text-primary underline" onClick={()=>setShowOptionalBody(v=>!v)}>{showOptionalBody?(es?'Ocultar cuerpo opcional':'Hide optional article body'):(es?'Añadir cuerpo opcional':'Add optional article body')}</button>}</div>:<div className="mx-auto flex max-w-3xl flex-wrap items-center gap-2 px-6 pt-3 lg:px-12"><label htmlFor="article-layout" className="text-xs font-semibold text-muted-foreground">{language==='es'?'Diseño del artículo':'Article layout'}</label><select id="article-layout" value={articleLayout(body)} disabled={isSaving} onChange={e=>{if(isArticleLayout(e.target.value))setBody(withArticleLayout(body,e.target.value));}} className="rounded-lg border border-border bg-white px-2 py-1 text-sm focus-visible:ring-2 focus-visible:ring-ring">{ARTICLE_LAYOUTS.map(([key,en,es])=><option key={key} value={key}>{language==='es'?es:en}</option>)}</select></div>}
      {/* =================================================== */}
      {/* BODY EDITOR */}
      {adaptive&&spec&&isMediaFormat(spec.format)&&<LinkedRecordingPicker key={storyId+':'+spec.format} storyId={storyId} userId={userId} locale={es?'es':'en'} format={spec.format} disabled={isSaving} onSelect={v=>{setBody(prev=>editorialSpec(prev).format===v.format?withEditorialMedia(prev,v.refs):prev);}}/>}
      {adaptive&&spec&&isMediaFormat(spec.format)&&<EditorialMediaPanel key={spec.format} userId={userId} locale={es?'es':'en'} format={spec.format} refs={editorialMedia(body)} disabled={isSaving} onChange={(role,id)=>{changeMediaRole(editorialMedia(body),role,id);setBody(prev=>withEditorialMedia(prev,changeMediaRole(editorialMedia(prev),role,id)));}}/>}
      {adaptive&&spec&&<EditorialRelationshipsPanel storyId={storyId} userId={userId} locale={es?'es':'en'} episode={spec.treatment==='episode'} value={relationships} disabled={isSaving} onChange={next=>{withEditorialRelationships(body,next,storyId);setBody(prev=>withEditorialRelationships(prev,next,storyId));}}/>}
      {audioOptions!==undefined&&(!adaptive||spec?.format==='written')&&<ArticleAudioPicker body={body} onChange={setBody} locale={language} items={audioOptions} disabled={isSaving}/>}
      {/* =================================================== */}

      {showBody&&<div
        className="
          w-full
          bg-white
        "
      >
        <RichTextEditor
          locale={language==='es'?'es':'en'}
          content={body}
          onChange={setBody}
          placeholder={
            dict.story
              .bodyPlaceholder
          }
          dict={dict}
          userId={userId}
        />
      </div>}

      {/* =================================================== */}
      {adaptive&&tools.includes('gallery')&&<p className="mx-auto max-w-3xl px-6 text-xs text-muted-foreground lg:px-12">{es?'Ensayo fotográfico: usa el selector de imágenes del editor para insertar fotos de la biblioteca con sus pies y créditos.':'Photo essay: use the body editor’s image picker to add Library images with captions and credits in the desired order.'}</p>}
      {adaptive&&<EditorialBlocksPanel items={blocks} allowed={availableBlocks} locale={es?'es':'en'} disabled={isSaving} onChange={next=>{withEditorialBlocks(body,next);setBody(prev=>withEditorialBlocks(prev,next));}}/>}
      {/* MANUAL VERSION SAVE */}
      {/* =================================================== */}

      <div
        className="
          mx-auto
          w-full
          max-w-3xl
          bg-white
          px-6
          pb-8
          pt-6
          lg:px-12
        "
      >
        <div
          className="
            flex
            justify-end
          "
        >
          <button
            type="button"
            onClick={
              onSaveVersion
            }
            disabled={
              isSaving
            }
            className="
              inline-flex
              h-9
              items-center
              gap-1.5
              rounded-lg
              border
              border-border
              bg-white
              px-4
              text-xs
              font-semibold
              text-foreground
              transition-colors
              hover:bg-surface-muted
              focus-visible:outline-none
              focus-visible:ring-2
              focus-visible:ring-ring
              disabled:opacity-50
            "
          >
            <Save
              className="
                h-3.5
                w-3.5
              "
              aria-hidden
            />

            {
              dict.story
                .save
            }

            {' + '}

            {
              dict.story
                .versionHistory
            }
          </button>
        </div>
      </div>
    </div>
  );
}