import {Suspense} from 'react';
import {reviewPerformanceMark,reviewPerformanceNow} from '@/lib/services/review-performance';
import {NewStoryLink} from '@/components/editorial/NewStoryPrompt';
import {readDashboardStorySample,readRenderOwnerDashboard as readOwnerDashboard,type OwnerDashboardMode} from '@/lib/services/newsroom-dashboard';
import { FileText, FileEdit, Send, Eye, ClipboardCheck, MessageSquare, Users, Megaphone, Mail, ChartNoAxesCombined } from '@/components/icons/solar-icons';
import Link from 'next/link';
import {redirect} from 'next/navigation';
import type {StaffOnboardingState} from '@/lib/permissions/staff-onboarding-types';
import {getWorkspaceAccess,scopedNewsroomEnabled,readWorkspaceOnboarding} from '@/lib/services/newsroom-workspace';
import {staffOnboardingEnabled} from '@/lib/services/staff-onboarding';
import { getRenderUser as getCurrentUser } from '@/lib/auth/session';
import { getDictionary } from '@/lib/i18n/dictionaries';
import { defaultLocale } from '@/lib/i18n/config';
import { getStoryCounts, listStories } from '@/lib/services/stories';
import {statusLabel} from '@/types/editorial';
import {Image as ImageIcon, Newspaper, ArrowUpRight, Plus} from '@/components/icons/solar-icons';
import {readNewsroomAnalytics} from '@/lib/services/newsroom-analytics';
import {readDashboardMetrics,readDashboardAcquisition} from '@/lib/services/dashboard-metrics';
import {dashboardReviewDemo,DEMO_COUNTERS} from '@/lib/permissions/dashboard-review-demo';
import {DashboardCounter} from '@/components/editorial/dashboard/DashboardCounter';
import {DashboardDesignWidgets} from '@/components/editorial/dashboard/DashboardDesignWidgets';

export default async function NewsroomDashboard({searchParams}:{searchParams:Promise<{mode?:string;calendarMonth?:string}>}) {
  const started=reviewPerformanceNow();
  const modernOwner=scopedNewsroomEnabled()&&process.env.CT_PCR_OWNER_EDITORIAL_PUBLICATION_ENABLED==='true';
  const ownerLaunch=!modernOwner&&process.env.CT_OWNER_LAUNCH_MODE==='true';
  const params=await searchParams;
  const requested=params.mode;
  const [user,access,onboarding]:[Awaited<ReturnType<typeof getCurrentUser>>,Awaited<ReturnType<typeof getWorkspaceAccess>>|null,StaffOnboardingState|null]=await Promise.all([
    getCurrentUser(),scopedNewsroomEnabled()?getWorkspaceAccess():Promise.resolve(null),staffOnboardingEnabled()?readWorkspaceOnboarding():Promise.resolve(null)
  ]);
  if(staffOnboardingEnabled()&&!onboarding?.profile)redirect('/newsroom/onboarding');
  const locale = onboarding?.profile?.locale??user?.profile?.preferredLocale??defaultLocale;
  const dict = getDictionary(locale);
  if(access&&!access.allowed)redirect('/newsroom/denied');
  if(access&&!access.viewStories)redirect('/newsroom/contributor');
  const owner=!!access&&!!onboarding?.roles.some(r=>r.key==='owner');
  const mode:OwnerDashboardMode=!ownerLaunch&&requested==='personal'?'personal':'team';
  const demo=dashboardReviewDemo(owner&&!ownerLaunch&&!modernOwner,mode==='personal',{VERCEL_ENV:process.env.VERCEL_ENV,VERCEL_GIT_COMMIT_REF:process.env.VERCEL_GIT_COMMIT_REF});
  // Start independent authorized read paths together; analytics still depends
  // on a successful owner dashboard read, exactly as before.
  const dataStarted=reviewPerformanceNow();
  const ownerDataRequest=owner?readOwnerDashboard(mode):Promise.resolve(null);
  const [ownerData,sample,legacyCounts,legacyRecent,metrics,analytics,acquisition]=await Promise.all([
    ownerDataRequest,access&&!owner?readDashboardStorySample():Promise.resolve(null),
    !access?getStoryCounts():Promise.resolve(null),
    ownerLaunch&&!access?listStories({page:1,perPage:6,sortBy:'updated_desc'}).catch(()=>null):Promise.resolve(null),
    access&&!ownerLaunch?readDashboardMetrics(owner?mode:'team'):Promise.resolve(null),
    !ownerLaunch&&owner&&mode==='team'?ownerDataRequest.then(data=>data?readNewsroomAnalytics():null):Promise.resolve(null),
    !ownerLaunch&&owner&&mode==='team'?readDashboardAcquisition():Promise.resolve(null)
  ]);
  reviewPerformanceMark('dashboard',{gateMs:dataStarted-started,dataMs:reviewPerformanceNow()-dataStarted,totalMs:reviewPerformanceNow()-started});
  const counts=owner?ownerData?.summary:access?sample?.summary:legacyCounts;
  const recent=owner?ownerData?.items:sample?.items;
  const es=locale==='es';


  const t=(en:string,sp:string)=>es?sp:en;
  const legacyStats = [
    { key: 'statStories', value: counts?.total, icon: FileText },
    { key: 'statDrafts', value: counts?.drafts, icon: FileEdit },
    { key: 'statInReview', value: counts?.inReview, icon: Eye },
    { key: 'statPublished', value: counts?.published, icon: Send },
  ];

  const stats=access&&!ownerLaunch?[
    {key:'weeklyStories',label:t('New stories this week','Nuevos artículos esta semana'),value:metrics?.weeklyStories,icon:FileText},
    {key:'activeAssignments',label:t('Active assignments','Asignaciones activas'),value:metrics?.activeAssignments,icon:ClipboardCheck},
    {key:'pendingComments',label:t('Pending comments','Comentarios pendientes'),value:metrics?.pendingComments,icon:MessageSquare},
    {key:'users',label:t('Verified users','Usuarios verificados'),value:metrics?.users,icon:Users},
    {key:'pendingArticles',label:t('Pending articles','Artículos pendientes'),value:metrics?.pendingArticles,icon:FileEdit},
    {key:'activeAds',label:t('Active ads','Anuncios activos'),value:metrics?.activeAds,icon:Megaphone},
    {key:'subscribers',label:t('Newsletter subscribers','Suscriptores del boletín'),value:metrics?.subscribers,icon:Mail},
    {key:'siteVisitors',label:t('Site visitors (30d)','Visitantes (30 días)'),value:analytics?.visitors,icon:ChartNoAxesCombined},
  ]:legacyStats.filter(s=>!ownerLaunch||s.key!=='statInReview').map(s=>({...s,label:dict.newsroom[s.key as keyof typeof dict.newsroom]}));
  return (
    <div className="w-full min-w-0 px-3 py-3 sm:px-4 xl:px-5">
      <h1 className="sr-only">{dict.newsroom.dashboardTitle}</h1>
      {/* Stats grid */}
      <div data-dashboard-counter-grid className="grid min-w-0 gap-2" style={{gridTemplateColumns:'repeat(auto-fit,minmax(min(100%,max(145px,calc((100% - 1.5rem) / 4))),1fr))'}}>
        {stats.map((stat) => {
          const Icon = stat.icon;
          const tone = ({statStories:"bg-sky-50 text-sky-700",statDrafts:"bg-amber-50 text-amber-700",statInReview:"bg-violet-50 text-violet-700",statPublished:"bg-emerald-50 text-emerald-700",weeklyStories:'bg-sky-50 text-sky-700',activeAssignments:'bg-violet-50 text-violet-700',pendingComments:'bg-amber-50 text-amber-700',users:'bg-emerald-50 text-emerald-700',pendingArticles:'bg-indigo-50 text-indigo-700',activeAds:'bg-orange-50 text-orange-700',subscribers:'bg-rose-50 text-rose-700',siteVisitors:'bg-cyan-50 text-cyan-700'} as Record<string,string>)[stat.key];
          const sample=demo&&stat.value==null&&DEMO_COUNTERS[stat.key]!==undefined;
          return <DashboardCounter key={stat.key} id={stat.key} scope={(user?.id??'local')+':'+(ownerLaunch?'launch':owner?mode:'staff')} locale={locale} label={stat.label} value={sample?DEMO_COUNTERS[stat.key]:stat.value??null} demo={sample} tone={tone??'bg-surface-muted text-deep'} icon={<Icon className="h-4 w-4" aria-hidden/>} customizable={owner||ownerLaunch} acquisition={acquisition&&stat.key==='users'&&stat.value===acquisition.usersTotal?{newCount:acquisition.usersNew,total:acquisition.usersTotal}:acquisition&&stat.key==='subscribers'&&stat.value===acquisition.subscribersTotal?{newCount:acquisition.subscribersNew,total:acquisition.subscribersTotal}:null}/>;
        })}
      </div>

      {ownerLaunch&&<div className="mt-3 grid min-w-0 gap-3 xl:grid-cols-[minmax(0,2fr)_minmax(16rem,1fr)]">
        <section className="min-w-0 rounded-xl border border-border bg-white p-3">
          <div className="flex items-center justify-between gap-2"><h2 className="font-headline text-base font-semibold text-deep">{t('Recently edited stories','Artículos editados recientemente')}</h2><Link href="/newsroom/stories" className="shrink-0 text-xs font-semibold text-primary hover:underline">{t('All stories','Todos los artículos')} <ArrowUpRight size={12} className="inline" aria-hidden/></Link></div>
          {legacyRecent?.items.length?<ul className="mt-2 divide-y divide-border/70">{legacyRecent.items.map(story=><li key={story.id} className="flex min-w-0 items-center gap-2 py-2"><div className="min-w-0 flex-1"><Link href={'/newsroom/stories/'+story.id+'/edit'} className="block truncate text-sm font-medium text-deep hover:text-primary hover:underline">{story.headline||t('Untitled','Sin título')}</Link><p className="mt-0.5 text-[11px] text-muted-foreground">{new Intl.DateTimeFormat(locale,{dateStyle:'medium'}).format(new Date(story.updatedAt))} · {story.language.toUpperCase()}</p></div><span className="shrink-0 rounded-md bg-surface-muted px-2 py-1 text-[11px] font-medium text-deep">{statusLabel(story.status,locale)}</span>{story.hasUnpublishedChanges&&<span className="shrink-0 rounded-md bg-primary/10 px-2 py-1 text-[11px] font-medium text-primary">{t('Unpublished changes','Cambios sin publicar')}</span>}</li>)}</ul>:recent?.length?<ul className="mt-2 divide-y divide-border/70">{recent.slice(0,6).map(story=><li key={story.id} className="py-2"><Link href={'/newsroom/stories/'+story.id+'/preview'} className="block truncate text-sm font-medium text-deep hover:underline">{story.headline}</Link></li>)}</ul>:<p className="py-4 text-xs text-muted-foreground">{legacyRecent?t('No stories yet.','Aún no hay artículos.'):t('Recent stories unavailable.','Artículos recientes no disponibles.')}</p>}
        </section>
        <section className="rounded-xl border border-border bg-white p-3"><h2 className="font-headline text-base font-semibold text-deep">{t('Editorial workspace','Espacio editorial')}</h2><div className="mt-2 grid gap-2 sm:grid-cols-2 xl:grid-cols-1">{[
          {href:'/newsroom/stories/new',label:t('New story','Nuevo artículo'),icon:Plus,allowed:!access||access.createStory},
          {href:'/newsroom/stories?status=draft',label:t('Continue drafts','Continuar borradores'),icon:FileEdit,allowed:!access||access.viewStories},
          {href:'/newsroom/media',label:t('Media library','Biblioteca multimedia'),icon:ImageIcon,allowed:!access||access.nav.includes('media')},
          {href:'/newsroom/page-editor',label:t('Edit front page','Editar portada'),icon:Newspaper,allowed:!access||access.nav.includes('pageEditor')},
        ].filter(item=>item.allowed).map(({href,label,icon:Icon})=>{const ActionLink=href==='/newsroom/stories/new'?NewStoryLink:Link;return <ActionLink key={href} href={href} className="flex min-w-0 items-center gap-2 rounded-lg border border-border bg-white px-3 py-2 text-sm font-medium text-deep hover:border-primary/40 hover:bg-surface-muted focus-visible:ring-2 focus-visible:ring-ring"><Icon size={16} className="shrink-0 text-primary" aria-hidden/><span className="flex-1">{label}</span><ArrowUpRight size={13} className="text-muted-foreground" aria-hidden/></ActionLink>;})}</div></section>
      </div>}
      {access&&!ownerLaunch&&<Suspense fallback={<div role="status" className="mt-3 grid gap-3 sm:grid-cols-2 xl:grid-cols-3"><span className="sr-only">{t('Loading dashboard widgets','Cargando paneles')}</span>{[0,1,2,3,4,5].map(i=><div key={i} aria-hidden className="h-40 rounded-xl border border-border/70 bg-surface motion-safe:animate-pulse"/>)}</div>}><DashboardDesignWidgets accountKey={user?.id??'local'} locale={locale} mode={owner?mode:undefined} owner={owner} access={access} library={metrics?.library??null} trending={analytics?.trending??null} demo={demo} calendarMonth={params.calendarMonth}/></Suspense>}
    </div>
  );
}
