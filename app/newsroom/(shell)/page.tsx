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
import { getStoryCounts } from '@/lib/services/stories';
import {readNewsroomAnalytics} from '@/lib/services/newsroom-analytics';
import {readDashboardMetrics} from '@/lib/services/dashboard-metrics';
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
  const counts=owner?ownerData?.summary:access?sample?.summary:await getStoryCounts();
  const recent=owner?ownerData?.items:sample?.items;
  const es=locale==='es';


  const [metrics,analytics]=await Promise.all([access&&!ownerLaunch?readDashboardMetrics(owner?mode:'team'):Promise.resolve(null),!ownerLaunch&&owner&&mode==='team'&&ownerData?readNewsroomAnalytics():Promise.resolve(null)]);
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
        <div className="flex flex-wrap items-center gap-2">{owner&&!ownerLaunch&&<nav aria-label={es?'Modo de panel':'Dashboard mode'} className="inline-flex rounded-lg border border-border bg-white p-1">{(['team','personal'] as const).map(v=><Link key={v} href={'/newsroom?mode='+v} aria-current={mode===v?'page':undefined} className={'rounded-md px-3 py-1.5 text-sm font-semibold '+(mode===v?'bg-blue-600 text-white':'text-muted-foreground hover:bg-surface-muted')}>{v==='team'?(es?'Equipo':'Team'):(es?'Personal':'Personal')}</Link>)}</nav>}{!access&&<Link
          href="/newsroom/stories/new"
          className="inline-flex h-9 items-center gap-1.5 rounded-[6px] bg-primary px-4 text-sm font-semibold text-white transition-colors hover:bg-primary/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          + {dict.newsroom.newStory}
        </Link>}</div>
      </div>

      {ownerLaunch?null:owner?<p className="mt-2 text-xs text-muted-foreground">{ownerData?(mode==='team'?(es?'Totales de todas las historias autorizadas del equipo.':'Totals across all authorized team stories.'):(es?'Historias propias o asignadas y asignaciones activas propias.':'Your authored, created or assigned stories and your active assignments.')):(es?'No se pudo verificar el resumen.':'Unable to verify dashboard totals.')} {ownerData&&<>· {es?'Asignaciones activas':'Active assignments'}: {ownerData.summary.assignments}</>}</p>:access&&<p className="mt-4 text-xs text-muted-foreground">{sample?.unavailable?(locale==='es'?'Resumen no disponible.':'Story summary unavailable.'):(locale==='es'?'Resumen de hasta 25 historias recientes con acceso editorial verificado; no son totales de toda la redacción.':'Summary of up to 25 recent stories with verified editorial access; not newsroom-wide totals.')}</p>}
      {/* Stats grid */}
      <div className="mt-2 grid grid-cols-1 gap-2 min-[360px]:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
        {stats.map((stat) => {
          const Icon = stat.icon;
          const tone = ({statStories:"bg-sky-50 text-sky-700",statDrafts:"bg-amber-50 text-amber-700",statInReview:"bg-violet-50 text-violet-700",statPublished:"bg-emerald-50 text-emerald-700",weeklyStories:'bg-sky-50 text-sky-700',activeAssignments:'bg-violet-50 text-violet-700',pendingComments:'bg-amber-50 text-amber-700',users:'bg-emerald-50 text-emerald-700',pendingArticles:'bg-indigo-50 text-indigo-700',activeAds:'bg-orange-50 text-orange-700',subscribers:'bg-rose-50 text-rose-700',siteVisitors:'bg-cyan-50 text-cyan-700'} as Record<string,string>)[stat.key];
          return (
            <div key={stat.key} className="min-w-0 rounded-xl border border-border/70 bg-white px-3 py-2.5">
              <div className="flex items-center justify-between">
                <span className={"flex h-8 w-8 items-center justify-center rounded-xl "+tone}><Icon className="h-4 w-4" aria-hidden /></span>
                <span className="text-2xl font-bold tabular-nums text-deep">{stat.value==null?'—':new Intl.NumberFormat(locale).format(stat.value)}</span>
              </div>
              <p className="mt-1.5 text-xs font-medium leading-tight text-muted-foreground">{stat.label}</p>
            </div>
          );
        })}
      </div>

      {access&&!ownerLaunch&&<p className="mt-2 text-xs text-muted-foreground">{t('— means unavailable, not zero. Weekly stories use the Bogotá calendar week. Users and newsletter totals are Owner team-only.','— indica no disponible, no cero. La semana corresponde a Bogotá. Los usuarios y suscriptores son exclusivos del propietario en modo equipo.')}</p>}
      {access&&!ownerLaunch&&<DashboardDesignWidgets locale={locale} mode={owner?mode:undefined} owner={owner} access={access} library={metrics?.library??null} trending={analytics?.trending??null}/>}
      <details className="mt-3 rounded-xl border border-border bg-white p-3" open={!access||undefined}><summary className="cursor-pointer text-sm font-semibold text-deep focus-visible:ring-2 focus-visible:ring-ring">{t('More dashboard details','Más detalles del panel')}</summary><div className="mt-3 grid min-w-0 items-start gap-2 md:grid-cols-2 xl:grid-cols-3 [&>section]:mt-0">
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

      </div></details>
      {!access&&!ownerLaunch&&<p className="mt-6 text-xs text-muted-foreground">{dict.newsroom.stageNotice}</p>}
    </div>
  );
}
