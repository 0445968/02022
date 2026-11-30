import {translationBudgetControlsEnabled} from '@/lib/services/translation-budget';
import {terminologyEnabled} from '@/lib/services/translation-terminology';
import {readDashboardStorySample,readOwnerDashboard,type OwnerDashboardMode} from '@/lib/services/newsroom-dashboard';
import {CalendarAlerts} from '@/components/editorial/calendar/CalendarAlerts';
import { FileText, FileEdit, Send, Eye, ClipboardCheck, MessageSquare, Users, Megaphone, Mail, ChartNoAxesCombined } from 'lucide-react';
import Link from 'next/link';
import {redirect} from 'next/navigation';
import type {StaffOnboardingState} from '@/lib/permissions/staff-onboarding-types';
import {getWorkspaceAccess,scopedNewsroomEnabled} from '@/lib/services/newsroom-workspace';
import {staffOnboardingEnabled,readStaffOnboarding} from '@/lib/services/staff-onboarding';
import { getCurrentUser } from '@/lib/auth/session';
import { getDictionary } from '@/lib/i18n/dictionaries';
import { defaultLocale } from '@/lib/i18n/config';
import { resolveRoleLabel } from '@/lib/permissions';
import { getStoryCounts, listStories } from '@/lib/services/stories';
import {statusLabel} from '@/types/editorial';
import {Image as ImageIcon, Newspaper, ArrowUpRight, Plus} from 'lucide-react';
import {readNewsroomAnalytics} from '@/lib/services/newsroom-analytics';
import {readDashboardMetrics,readDashboardAcquisition} from '@/lib/services/dashboard-metrics';
import {DashboardCounter} from '@/components/editorial/dashboard/DashboardCounter';
import {UserRound} from 'lucide-react';
import {DashboardDesignWidgets} from '@/components/editorial/dashboard/DashboardDesignWidgets';

export default async function NewsroomDashboard({searchParams}:{searchParams:Promise<{mode?:string}>}) {
  const ownerLaunch=process.env.CT_OWNER_LAUNCH_MODE==='true';
  const requested=(await searchParams).mode;
  const user = await getCurrentUser();
  let onboarding:StaffOnboardingState|null=null;
  if(staffOnboardingEnabled()){
    try{onboarding=await readStaffOnboarding();}catch{redirect('/newsroom/onboarding');}
    if(!onboarding.profile)redirect('/newsroom/onboarding');
  }
  const locale = onboarding?.profile?.locale??user?.profile?.preferredLocale??defaultLocale;
  const dict = getDictionary(locale);
  const roleLabel = scopedNewsroomEnabled()?null:resolveRoleLabel(user);
  const access=scopedNewsroomEnabled()?await getWorkspaceAccess():null;
  if(access&&!access.allowed)redirect('/newsroom/denied');
  if(access&&!access.viewStories)redirect('/newsroom/contributor');
  const owner=!!access&&!!onboarding?.roles.some(r=>r.key==='owner');
  const mode:OwnerDashboardMode=!ownerLaunch&&requested==='personal'?'personal':'team';
  const ownerData=owner?await readOwnerDashboard(mode):null;
  const sample=access&&!owner?await readDashboardStorySample():null;
  const [legacyCounts,legacyRecent]=await Promise.all([!access?getStoryCounts():Promise.resolve(null),ownerLaunch&&!access?listStories({page:1,perPage:6,sortBy:'updated_desc'}).catch(()=>null):Promise.resolve(null)]);
  const counts=owner?ownerData?.summary:access?sample?.summary:legacyCounts;
  const recent=owner?ownerData?.items:sample?.items;
  const es=locale==='es';


  const [metrics,analytics,acquisition]=await Promise.all([access&&!ownerLaunch?readDashboardMetrics(owner?mode:'team'):Promise.resolve(null),!ownerLaunch&&owner&&mode==='team'&&ownerData?readNewsroomAnalytics():Promise.resolve(null),!ownerLaunch&&owner&&mode==='team'?readDashboardAcquisition():Promise.resolve(null)]);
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
      <div className="flex flex-wrap items-center justify-between gap-2 pb-1">
        <div>
          <h1 className="font-headline text-2xl font-bold text-deep">
            {dict.newsroom.dashboardTitle}
          </h1>
          <p className="mt-0.5 text-xs text-muted-foreground">
            {dict.newsroom.dashboardDesc}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">{owner&&!ownerLaunch&&<nav aria-label={es?'Modo de panel':'Dashboard mode'} className="inline-flex items-center gap-1 rounded-lg border border-border bg-white p-1">{(['team','personal'] as const).map(v=>{const Icon=v==='team'?Users:UserRound,label=v==='team'?(es?'Equipo':'Team'):'Personal';return <Link key={v} href={'/newsroom?mode='+v} aria-label={label} title={label} aria-current={mode===v?'page':undefined} className={'inline-flex h-8 w-8 items-center justify-center rounded-md border focus-visible:ring-2 focus-visible:ring-ring '+(mode===v?'border-deep text-deep':'border-transparent text-muted-foreground hover:text-deep hover:bg-surface-muted')}><Icon size={17} aria-hidden/></Link>})}</nav>}{!access&&<Link
          href="/newsroom/stories/new"
          className="inline-flex h-9 items-center gap-1.5 rounded-[6px] bg-primary px-4 text-sm font-semibold text-white transition-colors hover:bg-primary/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          + {dict.newsroom.newStory}
        </Link>}</div>
      </div>

      {ownerLaunch?null:owner?<p className="mt-2 text-xs text-muted-foreground">{ownerData?(mode==='team'?(es?'Totales de todas las historias autorizadas del equipo.':'Totals across all authorized team stories.'):(es?'Historias propias o asignadas y asignaciones activas propias.':'Your authored, created or assigned stories and your active assignments.')):(es?'No se pudo verificar el resumen.':'Unable to verify dashboard totals.')} {ownerData&&<>· {es?'Asignaciones activas':'Active assignments'}: {ownerData.summary.assignments}</>}</p>:access&&<p className="mt-4 text-xs text-muted-foreground">{sample?.unavailable?(locale==='es'?'Resumen no disponible.':'Story summary unavailable.'):(locale==='es'?'Resumen de hasta 25 historias recientes con acceso editorial verificado; no son totales de toda la redacción.':'Summary of up to 25 recent stories with verified editorial access; not newsroom-wide totals.')}</p>}
      {/* Stats grid */}
      <div data-dashboard-counter-grid className="mt-2 grid min-w-0 gap-2" style={{gridTemplateColumns:'repeat(auto-fit,minmax(min(100%,max(145px,calc((100% - 1.5rem) / 4))),1fr))'}}>
        {stats.map((stat) => {
          const Icon = stat.icon;
          const tone = ({statStories:"bg-sky-50 text-sky-700",statDrafts:"bg-amber-50 text-amber-700",statInReview:"bg-violet-50 text-violet-700",statPublished:"bg-emerald-50 text-emerald-700",weeklyStories:'bg-sky-50 text-sky-700',activeAssignments:'bg-violet-50 text-violet-700',pendingComments:'bg-amber-50 text-amber-700',users:'bg-emerald-50 text-emerald-700',pendingArticles:'bg-indigo-50 text-indigo-700',activeAds:'bg-orange-50 text-orange-700',subscribers:'bg-rose-50 text-rose-700',siteVisitors:'bg-cyan-50 text-cyan-700'} as Record<string,string>)[stat.key];
          return <DashboardCounter key={stat.key} id={stat.key} scope={(user?.id??'local')+':'+(ownerLaunch?'launch':owner?mode:'staff')} locale={locale} label={stat.label} value={stat.value??null} tone={tone??'bg-surface-muted text-deep'} icon={<Icon className="h-4 w-4" aria-hidden/>} customizable={owner||ownerLaunch} acquisition={acquisition&&stat.key==='users'&&stat.value===acquisition.usersTotal?{newCount:acquisition.usersNew,total:acquisition.usersTotal}:acquisition&&stat.key==='subscribers'&&stat.value===acquisition.subscribersTotal?{newCount:acquisition.subscribersNew,total:acquisition.subscribersTotal}:null}/>;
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
        ].filter(item=>item.allowed).map(({href,label,icon:Icon})=><Link key={href} href={href} className="flex min-w-0 items-center gap-2 rounded-lg border border-border bg-white px-3 py-2 text-sm font-medium text-deep hover:border-primary/40 hover:bg-surface-muted focus-visible:ring-2 focus-visible:ring-ring"><Icon size={16} className="shrink-0 text-primary" aria-hidden/><span className="flex-1">{label}</span><ArrowUpRight size={13} className="text-muted-foreground" aria-hidden/></Link>)}</div></section>
      </div>}
      {access&&!ownerLaunch&&<DashboardDesignWidgets accountKey={user?.id??'local'} locale={locale} mode={owner?mode:undefined} owner={owner} access={access} library={metrics?.library??null} trending={analytics?.trending??null}/>}
      <p className="mt-2 text-[10px] text-muted-foreground">{t('Monthly acquisition uses verified Bogotá-month totals when available; other comparisons use earlier recorded values in this browser. Custom PNG icons are saved in this browser.','La adquisición mensual usa totales verificados del mes de Bogotá cuando están disponibles; otras comparaciones usan registros anteriores del navegador. Los iconos PNG se guardan en este navegador.')}</p>
      {access&&!ownerLaunch&&<p className="mt-2 text-xs text-muted-foreground">{t('— means unavailable, not zero. Weekly stories use the Bogotá calendar week. Users and newsletter totals are Owner team-only.','— indica no disponible, no cero. La semana corresponde a Bogotá. Los usuarios y suscriptores son exclusivos del propietario en modo equipo.')}</p>}
      {!ownerLaunch&&<details className="mt-3 rounded-xl border border-border bg-white p-3" open={!access||undefined}><summary className="cursor-pointer text-sm font-semibold text-deep focus-visible:ring-2 focus-visible:ring-ring">{t('More dashboard details','Más detalles del panel')}</summary><div className="mt-3 grid min-w-0 items-start gap-2 md:grid-cols-2 xl:grid-cols-3 [&>section]:mt-0">
      {!ownerLaunch&&(!owner||mode==='team')&&<CalendarAlerts locale={locale}/>}

      {!ownerLaunch&&owner&&ownerData&&mode==='team'&&(terminologyEnabled()||translationBudgetControlsEnabled())&&<Link href="/newsroom/translation-settings" className="rounded-2xl border border-border bg-white p-3 text-sm font-semibold text-primary hover:underline">{es?'Configuración de traducción':'Translation settings'}</Link>}
      {recent?.length?<section className="mt-3 space-y-2 rounded-lg border border-border bg-white p-3"><h2 className="font-headline text-lg font-semibold text-deep">{locale==='es'?'Historias recientes accesibles':'Recent accessible stories'}</h2><ul className="divide-y divide-border">{recent.slice(0,5).map(s=><li key={s.id} className="py-2"><Link className="break-words text-sm font-semibold text-deep underline" href={'/newsroom/stories/'+s.id+'/preview'}>{s.headline}</Link></li>)}</ul><Link href="/newsroom/stories" className="text-sm text-primary underline">{dict.newsroom.stories}</Link></section>:null}
      {/* Profile summary */}
      {(!owner||mode==='personal')&&<div className="mt-3 rounded-xl border border-border bg-white p-3">
        <h2 className="font-headline text-lg font-semibold text-deep">
          {dict.account.profile}
        </h2>
        <dl className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div>
            <dt className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              {dict.auth.name}
            </dt>
            <dd className="mt-1 text-sm font-medium text-foreground">
              {access?(onboarding?.profile?.displayName??'—'):(user?.profile?.name??'—')}
            </dd>
          </div>
          <div>
            <dt className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              {dict.account.role}
            </dt>
            <dd className="mt-1 text-sm font-medium text-foreground">
              {access?onboarding?.roles.map(role=>locale==='es'?role.nameEs:role.nameEn).join(' · ')||'—':dict.account[
                roleLabel === 'author-editor'
                  ? 'roleAuthorEditor'
                  : roleLabel === 'author'
                  ? 'roleAuthor'
                  : roleLabel === 'editor'
                  ? 'roleEditor'
                  : 'roleUser'
              ]}
            </dd>
          </div>
          <div>
            <dt className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              {dict.account.editorialTitle}
            </dt>
            <dd className="mt-1 text-sm font-medium text-foreground">
              {access?'—':user?.profile?.editorialTitle ?? '—'}
            </dd>
          </div>
        </dl>
      </div>}

      </div></details>}
      {!access&&!ownerLaunch&&<p className="mt-6 text-xs text-muted-foreground">{dict.newsroom.stageNotice}</p>}
    </div>
  );
}
