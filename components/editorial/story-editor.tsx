'use client';
import {editorialMedia as recordingRefs} from '@/lib/permissions/editorial-media';

import {articleLayout} from '@/lib/permissions/article-layout';
import {VideoLocations} from './story-editor/VideoLocations';
import {DraftVideo} from './story-editor/EditorialMediaPanel';
import {applyRecordingSelections} from '@/lib/permissions/recording-restoration';
import {canOpenInitialRecordingReview,canOpenRecordingRevisionReview,canOpenStructuredReview} from '@/lib/permissions/unified-editorial-gate';
import {hasEditorialRelationships} from '@/lib/permissions/editorial-relationships';
import {hasEditorialBlocks} from '@/lib/permissions/editorial-blocks';
import {UnifiedRecordingControls} from '@/components/editorial/story-editor/UnifiedRecordingControls';
import {editorialSpec,validEditorialBody,editorialPublicationReady} from '@/lib/permissions/editorial-formats';

import {
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';

import {
  useRouter,
} from 'next/navigation';

import {
  X,
  PanelRightClose,
  PanelRightOpen,
} from 'lucide-react';
import * as Dialog from '@radix-ui/react-dialog';

import {
  MediaPicker,
} from '@/components/editorial/media-picker';

import {
  StoryEditorContent,
} from '@/components/editorial/story-editor/StoryEditorContent';

import {
  StoryEditorHeader,
} from '@/components/editorial/story-editor/StoryEditorHeader';

import {
  StorySettingsPanel,
} from '@/components/editorial/story-editor/StorySettingsPanel';

import {
  useStoryAutosave,
} from '@/components/editorial/story-editor/useStoryAutosave';

import {
  useStoryEditorState,
} from '@/components/editorial/story-editor/useStoryEditorState';

import {
  useStoryMedia,
} from '@/components/editorial/story-editor/useStoryMedia';

import {
  useStoryRevision,
} from '@/components/editorial/story-editor/useStoryRevision';

import {
  useStoryTaxonomy,
} from '@/components/editorial/story-editor/useStoryTaxonomy';

import {
  useStoryWorkflow,
} from '@/components/editorial/story-editor/useStoryWorkflow';

import type {
  StoryEditorProps,
} from '@/components/editorial/story-editor/types';

/* ========================================================= */
/* COMPONENT */
/* ========================================================= */

export function StoryEditor({
  dict,
  locale,
  story,
  user,
  categories,
  authors,
  editors,
  versions,
  assignmentHref,
  pollPlacementHref,
  translationHref,
  reviewHref,
  ownerPublicationMode=false,
  reviewedPublication=false,
  ownerLaunch=false,
  audioOptions,
  unifiedEditorial=false,
  unifiedRecordingPublication=false,
  unifiedRecordingRevision=false,
  unifiedStructuredPublication=false,
}: StoryEditorProps) {
  const router =
    useRouter();

  /* ======================================================= */
  /* PERMISSIONS / STORY MODE */
  /* ======================================================= */

  const userIsEditor =
    user.profile?.isEditor ??
    false;

  const userIsAuthor =
    user.profile?.isAuthor ??
    false;

  /**
   * This value never changes while this editor instance
   * is open.
   *
   * Published stories keep the live version in stories
   * while edits are stored through the revision workflow.
   */
  const isPublishedStory =
    story.status ===
    'published';

  const slugLocked =
    isPublishedStory &&
    !userIsEditor;

  /* ======================================================= */
  /* INTERFACE STATE */
  /* ======================================================= */

  const [
    mobileSettingsOpen,
    setMobileSettingsOpen,
  ] = useState(false);
  const [desktopSettingsOpen,setDesktopSettingsOpen]=useState(true);
 const [desktopSlot,setDesktopSlot]=useState<HTMLDivElement|null>(null),[mobileSlot,setMobileSlot]=useState<HTMLDivElement|null>(null);
 const [videoPreview,setVideoPreview]=useState(false);
 const [step,setStep]=useState(0),[publishOpen,setPublishOpen]=useState(false),[busyPublishing,setBusyPublishing]=useState(false),[publishError,setPublishError]=useState('');
 const [due,setDue]=useState(''),[later,setLater]=useState(false);
 const [queue,setQueue]=useState<{due:string|null;request:string|null;failed:boolean}|null>(null);
 async function scheduleCommand(action:string,extra:Record<string,string>={}){
  const {mediaClient}=await import('@/lib/services/multimedia-library');
  const db=await mediaClient(user.id);
  const {data,error}=await db.rpc('staff_owner_queue',{p_action:action,p_story:story.id,p_kind:isPublishedStory?'revision':'draft',...extra});
  if(error||!data)throw Error();
  return data;
 }
 useEffect(()=>{
  if(!publishOpen)return;
  let live=true;
  setDue('');setLater(false);setQueue(null);
  void scheduleCommand('read').then(q=>{if(live)setQueue(q)}).catch(()=>{});
  return()=>{live=false};
 },[publishOpen,story.id,isPublishedStory]);
 const publishingLock=useRef(false);

  const [
    workflowError,
    setWorkflowError,
  ] = useState<
    string | null
  >(null);

  /* ======================================================= */
  /* TAXONOMY */
  /* ======================================================= */

  const taxonomy =
    useStoryTaxonomy({
      initialCategoryIds:
        story.categories.map(
          (category) =>
            category.id
        ),

      initialPrimaryCategoryId:
        story.primaryCategory
          ?.id ??
        null,

      initialTags:
        story.tags,
    });

  /* ======================================================= */
  /* FEATURED MEDIA */
  /* ======================================================= */

  const media =
    useStoryMedia({
      initialFeaturedImage:
        story.featuredImage,

      initialImageCaption:
        story.imageCaption ??
        '',

      initialImageCredit:
        story.imageCredit ??
        '',
    });

  /* ======================================================= */
  /* MAIN EDITABLE STATE */
  /* ======================================================= */

  const editor =
    useStoryEditorState({
      story,

      selectedCategoryIds:
        taxonomy
          .selectedCategoryIds,

      tagIds:
        taxonomy.tagIds,

      featuredImageId:
        media.featuredImageId,

      imageCaption:
        media.imageCaption,

      imageCredit:
        media.imageCredit,

      primaryCategoryId:
        taxonomy
          .primaryCategoryId,
    });

  /* ======================================================= */
  /* AUTOSAVE */
  /* ======================================================= */

  const autosave =
    useStoryAutosave({
      storyId:
        story.id,

      payload:
        editor.savePayload,

      errorMessage:
        dict.common
          .errorDesc,

      /**
       * Published stories never autosave directly into
       * their live stories row.
       */
      saveEndpoint:
        isPublishedStory
          ? `/api/stories/${story.id}/revision`
          : undefined,
    });

  // A browser reload or tab close should not silently discard unsaved work.
  useEffect(()=>{
    if(autosave.saveState==='saved')return;
    const warn=(event:BeforeUnloadEvent)=>{event.preventDefault();event.returnValue='';};
    window.addEventListener('beforeunload',warn);
    return()=>window.removeEventListener('beforeunload',warn);
  },[autosave.saveState]);

  /* ======================================================= */
  /* STABLE REVISION ADAPTERS */
  /* ======================================================= */

  const revisionState =
    useMemo(
      () => ({
        setHeadline:
          editor.setHeadline,

        setStoryType:editor.setStoryType,
        setShortTitle:
          editor.setShortTitle,

        setSubheadline:
          editor.setSubheadline,

        setSummary:
          editor.setSummary,

        setBody:
          editor.setBody,

        setLanguage:
          editor.setLanguage,

        setAccessLevel:
          editor.setAccessLevel,

        setAuthorId:
          editor.setAuthorId,

        setEditorId:
          editor.setEditorId,

        setIsland:
          editor.setIsland,

        setSlug:
          editor.setSlug,

        setSeoTitle:
          editor.setSeoTitle,

        setSeoDescription:
          editor.setSeoDescription,

        setOriginallyPublishedAt:
          editor
            .setOriginallyPublishedAt,

        setScheduledAt:
          editor.setScheduledAt,
      }),
      [
        editor.setHeadline,
        editor.setStoryType,
        editor.setShortTitle,
        editor.setSubheadline,
        editor.setSummary,
        editor.setBody,
        editor.setLanguage,
        editor.setAccessLevel,
        editor.setAuthorId,
        editor.setEditorId,
        editor.setIsland,
        editor.setSlug,
        editor.setSeoTitle,
        editor.setSeoDescription,
        editor
          .setOriginallyPublishedAt,
        editor.setScheduledAt,
      ]
    );

  const revisionTaxonomy =
    useMemo(
      () => ({
        setPrimaryCategoryId:
          taxonomy
            .setPrimaryCategoryId,

        setSelectedCategoryIds:
          taxonomy
            .setSelectedCategoryIds,

        setTagIds:
          taxonomy.setTagIds,
      }),
      [
        taxonomy
          .setPrimaryCategoryId,
        taxonomy
          .setSelectedCategoryIds,
        taxonomy.setTagIds,
      ]
    );

  /**
   * Keep the latest media revision loader in a ref while
   * exposing a stable object to useStoryRevision.
   */
  const loadRevisionMediaRef =
    useRef(
      media.loadRevisionMedia
    );

  useEffect(() => {
    loadRevisionMediaRef.current =
      media.loadRevisionMedia;
  }, [
    media.loadRevisionMedia,
  ]);

  const revisionMedia =
    useMemo(
      () => ({
        loadRevisionMedia:
          (
            options: Parameters<
              typeof media.loadRevisionMedia
            >[0]
          ) => {
            loadRevisionMediaRef.current(
              options
            );
          },
      }),
      []
    );

  /* ======================================================= */
  /* REVISION LIFECYCLE */
  /* ======================================================= */

  const revision =
    useStoryRevision({
      story,

      dict,

      isPublishedStory,

      state:
        revisionState,

      taxonomy:
        revisionTaxonomy,

      media:
        revisionMedia,

      onError:
        setWorkflowError,
    });

  /**
   * A changed published story effectively has unpublished
   * changes as soon as autosave enters unsaved/saving.
   */
  useEffect(() => {
    if (
      !isPublishedStory
    ) {
      return;
    }

    if (
      autosave.saveState ===
        'unsaved' ||
      autosave.saveState ===
        'saving'
    ) {
      revision
        .markRevisionPending();
    }
  }, [
    autosave.saveState,
    isPublishedStory,
    revision
      .markRevisionPending,
  ]);

  /* ======================================================= */
  /* WORKFLOW */
  /* ======================================================= */

  const workflow =
    useStoryWorkflow({
      storyId:
        story.id,

      dict,

      router,

      isPublishedStory,

      savePayload:
        editor.savePayload,

      flushSave:
        autosave.flushSave,

      resetSavedState:
        autosave
          .resetSavedState,

      setStatus:
        editor.setStatus,

      setWorkflowError,

      markRevisionPending:
        revision
          .markRevisionPending,

      discardRevision:
        revision
          .discardRevision,

      clearPendingRevision:
        revision
          .clearPendingRevision,
    });

  /* ======================================================= */
  /* SHARED SETTINGS PROPS */
  /* ======================================================= */

  const settingsProps = {
    ownerLaunch,
    reviewedPublication,
    storyType:editor.storyType,setStoryType:editor.setStoryType,
    dict,

    locale,

    language:
      editor.language,

    status:
      editor.status,

    accessLevel:
      editor.accessLevel,

    shortTitle:
      editor.shortTitle,

    authorId:
      editor.authorId,

    editorId:
      editor.editorId,

    primaryCategoryId:
      taxonomy
        .primaryCategoryId,

    selectedCategoryIds:
      taxonomy
        .selectedCategoryIds,

    tags:
      taxonomy.tags,

    allTags:
      taxonomy.allTags,

    tagSearch:
      taxonomy.tagSearch,

    island:
      editor.island,

    featuredImage:
      media.featuredImage,

    imageCaption:
      media.imageCaption,

    imageCredit:
      media.imageCredit,

    seoTitle:
      editor.seoTitle,

    seoDescription:
      editor.seoDescription,

    slug:
      editor.slug,

    slugLocked,

    originallyPublishedAt:
      editor
        .originallyPublishedAt,

    /**
     * Display-only.
     *
     * Actual West Island Times publication time is
     * controlled by the server.
     */
    publishedAt:
      editor.publishedAt,

    scheduledAt:
      editor.scheduledAt,

    versions,

    userIsEditor,

    categories,

    authors,

    editors,

    /* ----------------------------------------------------- */
    /* Setters */
    /* ----------------------------------------------------- */

    setLanguage:
      editor.setLanguage,

    setAccessLevel:
      editor.setAccessLevel,

    setShortTitle:
      editor.setShortTitle,

    setAuthorId:
      editor.setAuthorId,

    setEditorId:
      editor.setEditorId,

    setPrimaryCategoryId:
      taxonomy
        .setPrimaryCategoryId,

    setIsland:
      editor.setIsland,

    setSlug:
      editor.setSlug,

    setOriginallyPublishedAt:
      editor
        .setOriginallyPublishedAt,

    setScheduledAt:
      editor.setScheduledAt,

    setImageCaption:
      media.setImageCaption,

    setImageCredit:
      media.setImageCredit,

    setSeoTitle:
      editor.setSeoTitle,

    setSeoDescription:
      editor.setSeoDescription,

    toggleCategory:
      taxonomy
        .toggleCategory,

    toggleTag:
      taxonomy.toggleTag,

    searchTags:
      taxonomy.searchTags,

    createTag:
      taxonomy.createTag,

    setFeaturedImage:
      media
        .setStoryFeaturedImage,

    removeFeaturedImage:
      media
        .removeFeaturedImage,

    setMediaPickerOpen:
      media
        .setMediaPickerOpen,

    handleRestoreVersion:
      workflow
        .handleRestoreVersion,
  };

  /* ======================================================= */
  /* ERRORS */
  /* ======================================================= */

  const error =
    autosave.error ??
    workflowError;

  /* ======================================================= */
  /* INITIAL REVISION LOADING */
  /* ======================================================= */

  // Never expose editable live-copy state after a failed revision read.
  if(revision.revisionLoadError){
    return <div role="alert" className="mx-auto max-w-xl space-y-3 p-6 text-center"><p className="text-sm font-semibold text-deep">{locale==='es'?'No se pudieron cargar los cambios sin publicar.':'Unpublished changes could not be loaded.'}</p><p className="text-xs text-muted-foreground">{locale==='es'?'Para proteger el borrador guardado, vuelve a cargar el editor antes de editar.':'To protect the saved draft, reload the editor before editing.'}</p><button type="button" className="rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-white" onClick={()=>window.location.reload()}>{locale==='es'?'Recargar editor':'Reload editor'}</button></div>;
  }
  if (
    !revision
      .revisionLoaded
  ) {
    return (
      <div
        className="
          flex
          h-full
          items-center
          justify-center
          bg-white
        "
      >
        <div
          className="
            text-sm
            text-muted-foreground
          "
        >
          {locale === 'es'
            ? 'Cargando cambios…'
            : 'Loading changes…'}
        </div>
      </div>
    );
  }

  /* ======================================================= */
  /* RENDER */
  /* ======================================================= */

  const reviewReady=Boolean(reviewHref)&&((editorialPublicationReady(editor.body)&&!hasEditorialBlocks(editor.body)&&!hasEditorialRelationships(editor.body))||canOpenInitialRecordingReview(editor.body,unifiedRecordingPublication,ownerPublicationMode,editor.status,unifiedStructuredPublication)||canOpenRecordingRevisionReview(editor.body,story.body,unifiedRecordingRevision,ownerPublicationMode,editor.status,unifiedStructuredPublication)||canOpenStructuredReview(editor.body,story.body,unifiedStructuredPublication,ownerPublicationMode,editor.status));

 const es=locale==='es',captionOnly=unifiedEditorial&&validEditorialBody(editor.body)&&editorialSpec(editor.body).treatment==='watch';
 const recording=unifiedEditorial&&validEditorialBody(editor.body)&&['video','short','audio'].includes(editorialSpec(editor.body).format);
 const steps=[
  ['format','Format','Formato'],['details','Story','Artículo'],['classification','Categories','Categorías'],['location','Location','Ubicación'],
  ['media','Image','Imagen'],['seo','SEO','SEO'],['access','Access','Acceso'],['history','History','Historial']
 ].filter(([key])=>(key!=='location'||editor.storyType==='video_story')&&(!captionOnly||!['details','media','seo'].includes(key)));
 const current=Math.min(step,steps.length-1),group=steps[current][0];
 const category=categories.find(c=>c.id===taxonomy.primaryCategoryId);
 const author=authors.find(a=>a.id===editor.authorId);
 const geometry=articleLayout(editor.body);
 async function publishSaved(){
  if(publishingLock.current)return;
  publishingLock.current=true;setBusyPublishing(true);setPublishError('');
  try{
   const kind=isPublishedStory?'revision':'draft',url='/api/newsroom/stories/'+story.id+'/publish-own';
   const check=await fetch(url+'?kind='+kind,{cache:'no-store'});
   if(!check.ok)throw Error();
   const {fingerprint,headline}=await check.json(),requestId=crypto.randomUUID();
   if(typeof headline!=='string'||headline.trim()!==editor.headline.trim())throw Error();
   if(later){
    const queued=await scheduleCommand('schedule',{p_due:new Date(due).toISOString(),p_request:requestId,p_fingerprint:fingerprint});
    if(queued.request!==requestId)throw Error();
    setQueue(queued);setLater(false);return;
   }
   const response=await fetch(url,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({kind,fingerprint,requestId,reason:'Owner confirmed publication in the story editor'})});
   const result=await response.json();
   if(!response.ok||result.requestId!==requestId||result.storyId!==story.id||result.status!=='published')throw Error();
   window.location.assign('/newsroom/stories/'+story.id+'/preview');
  }catch{setPublishError(es?'Comprueba el estado, los campos y los derechos antes de volver a intentar.':'Check publication status, required fields and media rights before retrying.');}
  finally{publishingLock.current=false;setBusyPublishing(false);}
 }
  return (
    <div
      className="
        flex
        h-full
        min-w-0
        flex-col
      "
    >
      {/* =================================================== */}
      {/* EDITOR HEADER */}
      {/* =================================================== */}

      <StoryEditorHeader
        assignmentHref={assignmentHref}
        pollPlacementHref={pollPlacementHref}
        translationHref={translationHref}
        reviewEnabled={reviewReady||ownerPublicationMode}
        publicationBlocked={!editorialPublicationReady(editor.body)||hasEditorialBlocks(editor.body)||hasEditorialRelationships(editor.body)}
        ownerPublicationMode={ownerPublicationMode}
        reviewedPublication={reviewedPublication}
        onOpenReview={()=>{if(ownerPublicationMode){setPublishError('');setPublishOpen(true);}else if(reviewHref)void (async()=>{if(await autosave.flushSave())router.push(reviewHref);})();}}
        dict={dict}
        locale={locale}
        status={
          editor.status
        }
        saveState={
          autosave.saveState
        }
        isSaving={
          autosave.isSaving
        }
        userIsAuthor={
          userIsAuthor
        }
        userIsEditor={
          userIsEditor
        }
        isPublishedStory={
          isPublishedStory
        }
        hasPendingRevision={
          revision
            .hasPendingRevision
        }
        onBackToStories={() => {
          void workflow
            .handleBackToStories();
        }}
        onPreview={() => {
          if(captionOnly)setVideoPreview(true);else void workflow.handlePreview();
        }}
        onSave={() => {
          void autosave
            .saveNow();
        }}
        onSubmitReview={() => {
          void workflow
            .handleSubmitReview();
        }}
        onPublish={() => {
          void workflow
            .handlePublish();
        }}
        onPublishUpdate={() => {
          void workflow
            .handlePublishUpdate();
        }}
        onRevertChanges={() => {
          void workflow
            .handleRevertChanges();
        }}
        onReturnToDraft={() => {
          void workflow
            .handleReturnToDraft();
        }}
        onArchive={() => {
          void workflow
            .handleArchive();
        }}
      />

      {/* =================================================== */}
      {/* ERROR BANNER */}
      {/* =================================================== */}


















<Dialog.Root open={videoPreview} onOpenChange={setVideoPreview}><Dialog.Portal><Dialog.Overlay className="fixed inset-0 z-[98] bg-black/60"/><Dialog.Content aria-describedby={undefined} className="fixed inset-0 z-[99] m-auto h-fit max-h-[95dvh] w-[94vw] max-w-5xl overflow-auto rounded-xl bg-white p-5"><Dialog.Close className="float-right">{dict.nav.close}</Dialog.Close><Dialog.Title className="font-headline text-2xl font-bold">{editor.headline}</Dialog.Title><DraftVideo userId={user.id} refs={recordingRefs(editor.body)} caption={editor.summary}/></Dialog.Content></Dialog.Portal></Dialog.Root>
<Dialog.Root open={publishOpen} onOpenChange={v=>{if(!busyPublishing)setPublishOpen(v)}}><Dialog.Portal><Dialog.Overlay className="fixed inset-0 z-[90] bg-deep/50"/><Dialog.Content aria-describedby={undefined} className="fixed left-1/2 top-1/2 z-[91] max-h-[90dvh] w-[94vw] max-w-lg -translate-x-1/2 -translate-y-1/2 space-y-4 overflow-auto rounded-xl bg-white p-5">
 <Dialog.Title className="font-bold">{es?'Publicar':'Publish'} · {editor.headline}</Dialog.Title>
 {queue?.due?<div className="space-y-3"><p>{queue.failed?(es?'No publicado. Revisa el borrador.':'Publication failed. Check the draft.'):(es?'Programado':'Scheduled')} · {new Date(queue.due).toLocaleString()}</p>
 <button type="button" disabled={busyPublishing} className="text-primary underline" onClick={async()=>{setBusyPublishing(true);try{await scheduleCommand('cancel',{p_request:queue.request!});setQueue({...queue,due:null,request:null});setPublishError('')}catch{setPublishError(es?'Actualiza el estado':'Refresh to check status')}finally{setBusyPublishing(false)}}}>{es?'Cancelar programación':'Cancel schedule'}</button></div>:queue&&<div className="space-y-2">
 <label className="block"><input type="checkbox" checked={later} disabled={busyPublishing} onChange={e=>setLater(e.target.checked)}/> {es?'Programar para después':'Schedule for later'}</label>
 {later&&<label className="block text-sm">{Intl.DateTimeFormat().resolvedOptions().timeZone}<input type="datetime-local" className="block rounded-lg border p-2" value={due} disabled={busyPublishing} onChange={e=>setDue(e.target.value)}/>{es?'Elige al menos dos minutos en el futuro. Los cambios posteriores detienen la publicación.':'Choose at least two minutes ahead. Later draft changes stop publication.'}</label>}</div>}
       {!queue?.due&&unifiedEditorial&&ownerPublicationMode&&validEditorialBody(editor.body)&&['video','short','audio'].includes(editorialSpec(editor.body).format)&&<UnifiedRecordingControls selectionKey={JSON.stringify(recordingRefs(editor.body))} onPrepared={()=>void publishSaved()} key={story.id} storyId={story.id} userId={user.id} locale={locale} published={isPublishedStory} publicationReviewEnabled={unifiedRecordingPublication} revisionEnabled={unifiedRecordingRevision&&editorialSpec(editor.body).format===editorialSpec(story.body).format} episode={editorialSpec(editor.body).treatment==='episode'} disabled={autosave.isSaving||busyPublishing||(later&&!(Date.parse(due)>Date.now()+60000))} save={()=>autosave.saveNow()} liveBody={story.body} onRestoreSelections={body=>editor.setBody(prev=>applyRecordingSelections(prev,body))}/>}
 {publishError&&<p role="alert">{publishError}</p>}
 <div className="flex flex-wrap items-center gap-4 text-sm">
 {!queue?.due&&!recording&&<button type="button" className="rounded-lg bg-deep px-4 py-2 text-white" disabled={busyPublishing||autosave.isSaving||(later&&!(Date.parse(due)>Date.now()+60000))} onClick={async()=>{if(await autosave.flushSave())await publishSaved();else setPublishError(es?'No se pudo guardar':'Save failed')}}>{later?(es?'Confirmar programación':'Confirm schedule'):(es?'Confirmar':'Confirm')}</button>}
 <button type="button" disabled={busyPublishing} onClick={()=>{if(captionOnly)setVideoPreview(true);else void workflow.handlePreview()}}>{es?'Vista previa':'Preview'}</button>
 <Dialog.Close disabled={busyPublishing}>{es?'Cancelar':'Dismiss'}</Dialog.Close></div></Dialog.Content></Dialog.Portal></Dialog.Root>
 
      {error && (
        <div
          role="alert"
          className="
            fixed bottom-5 left-5 z-50 max-w-md rounded-lg border
            border-breaking/30
            bg-breaking/5
            px-4
            py-2
            text-sm
            text-breaking
          "
        >
          {error}
        </div>
      )}
      {/* =================================================== */}
      {/* MAIN EDITOR */}
      {/* =================================================== */}

      <div
        className="
          flex
          min-h-0
          flex-1
          overflow-hidden
        "
      >
        <StoryEditorContent
          uiLocale={locale} tagsPanel={<StorySettingsPanel {...settingsProps} group="tags"/>}
          settingsSlot={mobileSettingsOpen?mobileSlot:desktopSlot}
          storyId={story.id}
          unifiedEditorial={unifiedEditorial}
          structuredPublication={unifiedStructuredPublication}
          recordingPublication={isPublishedStory?unifiedRecordingRevision:unifiedRecordingPublication}
          storyType={editor.storyType}
          audioOptions={audioOptions}
          dict={dict}
          language={
            editor.language
          }
          userId={
            user.id
          }
          headline={
            editor.headline
          }
          subheadline={
            editor.subheadline
          }
          summary={
            editor.summary
          }
          body={
            editor.body
          }
          isSaving={
            autosave.isSaving
          }
          setHeadline={
            editor.setHeadline
          }
          setSubheadline={
            editor
              .setSubheadline
          }
          setSummary={
            editor.setSummary
          }
          setBody={
            editor.setBody
          }
          onSaveVersion={() => {
            void autosave
              .saveVersion();
          }}
        />

        {/* ================================================= */}
        {/* DESKTOP SETTINGS */}
        {/* ================================================= */}

        <aside aria-label={locale==='es'?'Ajustes del artículo':'Article settings'} className={'hidden min-h-0 shrink-0 flex-col border-l border-border bg-surface-muted lg:flex '+(desktopSettingsOpen?'w-80 xl:w-[22rem]':'w-11')}>
          <div className="flex shrink-0 items-center justify-between gap-2 border-b border-border bg-white p-2">
            {desktopSettingsOpen&&<span className="min-w-0 truncate px-1 text-xs font-semibold text-deep">{locale==='es'?'Ajustes del artículo':'Article settings'}</span>}{desktopSettingsOpen&&<button type="button" className="text-xs font-semibold text-primary" onClick={()=>{setStep(0);setMobileSettingsOpen(true)}}>{es?'Ampliar':'Expand'}</button>}
            <button type="button" aria-label={desktopSettingsOpen?(locale==='es'?'Ocultar ajustes del artículo':'Hide article settings'):(locale==='es'?'Mostrar ajustes del artículo':'Show article settings')} aria-expanded={desktopSettingsOpen} aria-controls="story-desktop-settings" onClick={()=>setDesktopSettingsOpen(v=>!v)} className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-muted-foreground hover:bg-surface-muted focus-visible:ring-2 focus-visible:ring-ring">{desktopSettingsOpen?<PanelRightClose size={16}/>:<PanelRightOpen size={16}/>}</button>
          </div>
          <div id="story-desktop-settings" className={desktopSettingsOpen?'min-h-0 flex-1 overflow-y-auto overscroll-contain':'hidden'}>
<div ref={setDesktopSlot}/><StorySettingsPanel {...settingsProps} locationTools={editor.storyType==='video_story'&&<VideoLocations story={story.id} user={user.id} es={es}/>}  compactVideo={captionOnly}/>
          </div>
        </aside>
      </div>

      {/* =================================================== */}
      {/* MOBILE SETTINGS TRIGGER */}
      {/* =================================================== */}

      <button
        id="story-mobile-settings-trigger"
        aria-haspopup="dialog"
        aria-expanded={mobileSettingsOpen}
        type="button"
        onClick={() =>
          setMobileSettingsOpen(
            true
          )
        }
        className="
          fixed
          bottom-14
          right-3
          z-30
          inline-flex
          h-10
          items-center
          rounded-lg
          bg-deep
          px-4
          text-sm
          font-semibold
          text-white
          shadow-lg
          transition-colors
          hover:bg-deep/90
          focus-visible:outline-none
          focus-visible:ring-2
          focus-visible:ring-ring
          lg:hidden
        "
      >
        {locale === 'es'
          ? 'Ajustes'
          : 'Settings'}
      </button>

      {/* =================================================== */}
      {/* MOBILE SETTINGS DRAWER */}
      {/* =================================================== */}

      <Dialog.Root open={mobileSettingsOpen} onOpenChange={v=>{setMobileSettingsOpen(v);if(!v)setStep(0)}}>
        <Dialog.Portal>
          <Dialog.Overlay className="fixed inset-0 z-[70] bg-deep/50 "/>
          <Dialog.Content aria-describedby={undefined} onCloseAutoFocus={event=>{event.preventDefault();document.getElementById('story-mobile-settings-trigger')?.focus();}} className="fixed inset-y-0 right-0 z-[71] flex w-full flex-col overflow-hidden border-l border-border bg-surface-muted shadow-xl focus:outline-none ">
            <header className="flex shrink-0 items-center justify-between border-b border-border bg-white px-4 py-3">
              <Dialog.Title className="text-sm font-semibold text-deep">{locale==='es'?'Ajustes del artículo':'Article settings'}</Dialog.Title>
              <Dialog.Close asChild><button type="button" aria-label={dict.nav.close} className="rounded-md p-2 hover:bg-surface-muted focus-visible:ring-2 focus-visible:ring-ring"><X size={18}/></button></Dialog.Close>
            </header>
<div className="grid min-h-0 flex-1 grid-rows-[38%_1fr] lg:grid-cols-[minmax(0,1fr)_26rem] lg:grid-rows-1">
 <article className="overflow-auto bg-white p-5 lg:p-10">
  <div className={'mx-auto space-y-4 '+(geometry==='focused'?'max-w-lg':geometry==='wide'?'max-w-5xl':'max-w-2xl')}>
   {category&&<p className="text-xs font-bold uppercase text-primary">{editor.language==='es'?category.nameEs:category.nameEn}</p>}
   <h1 className="break-words font-headline text-3xl font-bold">{editor.headline}</h1>
   {!captionOnly&&editor.subheadline&&<p className="text-xl">{editor.subheadline}</p>}
   {author&&<p className="text-sm font-semibold">{author.name}</p>}
   {validEditorialBody(editor.body)&&editorialSpec(editor.body).format==='video'?<DraftVideo userId={user.id} refs={recordingRefs(editor.body)} caption={editor.summary}/>:<>
    {media.featuredImage?.url&&<figure><img src={media.featuredImage.url} className="w-full rounded-lg" alt={media.featuredImage.altText||''}/><figcaption className="text-xs">{[media.imageCaption,media.imageCredit].filter(Boolean).join(' · ')}</figcaption></figure>}
    <p className="whitespace-pre-wrap break-words">{editor.summary}</p>
    {group==='seo'&&<section className="rounded-lg border p-4"><p className="break-all text-xs">{editor.slug}</p><h2 className="text-xl text-primary">{editor.seoTitle||editor.headline}</h2><p>{editor.seoDescription||editor.summary}</p></section>}
   </>}
  </div>
 </article>
 <div className="flex min-h-0 min-w-0 flex-col">
  <nav className="flex flex-wrap gap-1 border-b p-2">{steps.map(([key,en,sp],i)=><button key={key} type="button" aria-current={current===i?'step':undefined} aria-pressed={current===i} className="rounded-lg px-2 py-2 text-xs aria-pressed:bg-deep aria-pressed:text-white" onClick={()=>setStep(i)}>{i+1}. {es?sp:en}</button>)}</nav>
  <div className="min-h-0 flex-1 overflow-auto" key={group}><div hidden={current!==0} ref={setMobileSlot}/>{current!==0&&<StorySettingsPanel {...settingsProps} locationTools={editor.storyType==='video_story'&&<VideoLocations story={story.id} user={user.id} es={es}/>}  group={group} compactVideo={captionOnly}/>}</div>
  <footer className="flex items-center justify-between border-t bg-white p-3 text-sm"><button type="button" disabled={!current} className="disabled:opacity-40" onClick={()=>setStep(current-1)}>{es?'Anterior':'Back'}</button><span>{current+1} / {steps.length}</span><button type="button" className="rounded-lg bg-deep px-4 py-2 text-white" onClick={()=>current===steps.length-1?setMobileSettingsOpen(false):setStep(current+1)}>{current===steps.length-1?(es?'Listo':'Done'):(es?'Siguiente':'Next')}</button></footer>
 </div>
</div>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>

      {/* =================================================== */}
      {/* FEATURED IMAGE PICKER */}
      {/* =================================================== */}

      {media.mediaPickerOpen && (
        <MediaPicker
          dict={dict}
          userId={
            user.id
          }
          onSelect={(
            selectedMedia
          ) => {
            media
              .selectFeaturedImage(
                selectedMedia
              );
          }}
          onClose={() =>
            media
              .setMediaPickerOpen(
                false
              )
          }
        />
      )}
    </div>
  );
}