import {unifiedEditorialDraftsEnabled} from '@/lib/permissions/unified-editorial-gate';
import {privateDraftMediaEnabled} from '@/lib/permissions/private-draft-media';
import {reviewPerformanceMark,reviewPerformanceNow} from '@/lib/services/review-performance';
import {homepageHistoryEnabled} from '@/lib/services/homepage-history';
import {newsroomSearchEnabled} from '@/lib/services/newsroom-search';
import {actionReceiptsEnabled} from '@/lib/services/action-notifications';
import {directMessagesEnabled,readDirectInbox} from '@/lib/services/direct-messages';
import {dashboardReviewDemo} from '@/lib/permissions/dashboard-review-demo';
import {quickLinksEnabled,readQuickLinks} from '@/lib/services/quick-links';
import {newsroomUnreadCounts} from '@/lib/services/newsroom-unread';
import {reviewInboxEnabled} from '@/lib/services/review-inbox';
import { redirect } from 'next/navigation';
import { getRenderUser as getCurrentUser } from '@/lib/auth/session';
import { mayEnterNewsroom } from '@/lib/permissions/staff-route-gates';
import { getDictionary } from '@/lib/i18n/dictionaries';
import { defaultLocale } from '@/lib/i18n/config';
import {getWorkspaceAccess,scopedNewsroomEnabled,readWorkspaceOnboarding} from '@/lib/services/newsroom-workspace';
import {ownerLaunchNavigation} from '@/lib/permissions/workspace-policy';
import { NewsroomShell } from '@/components/editorial/newsroom-shell';
import {storyTypesEnabled} from '@/lib/permissions/story-types';
import {mayCreateStory} from '@/lib/permissions/editorial-route-gates';

export const dynamic = 'force-dynamic';

/**
 * Newsroom layout — NOT locale-prefixed (it is an internal tool).
 * The interface language follows the user's preferred_locale from their
 * profile, defaulting to the site default locale.
 * Access is restricted server-side: only authors and editors may enter.
 */
export default async function NewsroomLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const started=reviewPerformanceNow();
  const scopedEnabled=scopedNewsroomEnabled();
  // These read paths independently verify the current actor; overlap latency.
  // Never mount the shell unless identity and access both succeed.
  const accessRequest=scopedEnabled?getWorkspaceAccess():Promise.resolve(null);
  const onboardingRequest=scopedEnabled?readWorkspaceOnboarding():Promise.resolve(null);
  let user;
  try {
    user = await getCurrentUser();
  } catch {
    redirect('/en/auth/sign-in?next=%2Fnewsroom');
  }

  if (!user) {
    redirect('/en/auth/sign-in?next=%2Fnewsroom');
  }

  const identityAt=reviewPerformanceNow();
  const scoped=await accessRequest;
  if(scoped?!scoped.allowed:!(await mayEnterNewsroom(user))) {
    // Signed in but lacks staff role — send to access-denied page.
    redirect('/newsroom/denied');
  }

  const accessAt=reviewPerformanceNow();
  let locale = user.profile?.preferredLocale ?? defaultLocale;
  const onboarding=scoped?await onboardingRequest:null;
  locale=onboarding?.profile?.locale??locale;
  const dict = getDictionary(locale);
  // Legacy owner mode reduces the shell to the old launch UI. Keep the modern
  // scoped dashboard and approved sidebar design for the modern release.
  const modernOwner=!!scoped&&process.env.CT_PCR_OWNER_EDITORIAL_PUBLICATION_ENABLED==='true';
  const ownerLaunch=!modernOwner&&process.env.CT_OWNER_LAUNCH_MODE==='true';
  const showTeamNav = !modernOwner&&!ownerLaunch&&(scoped?.viewTeam??false);
  const authorizedNav=scoped?[...scoped.nav,...(scoped.fullEditor&&scoped.createStory&&scoped.fullMedia&&privateDraftMediaEnabled()?['podcasts' as const]:[]),'notifications' as const,'help' as const,...(scoped.fullHomepage?['ads' as const]:[]),...(reviewInboxEnabled()?['reviewInbox' as const]:[])]:undefined;
  const deferred=new Set(['team','reviewInbox','contributor','contributorNew']);
  const launchNav=modernOwner&&authorizedNav?authorizedNav.filter(key=>!deferred.has(key)):
    ownerLaunch&&authorizedNav?ownerLaunchNavigation(authorizedNav):authorizedNav;
  // Presentation only; every route and RPC retains its existing access checks.
  // Keep Assignments, Schedule, Page Editor, quick links and current widgets.

  const [unread,quickLinks,messages]=await Promise.all([scoped&&!ownerLaunch?newsroomUnreadCounts():Promise.resolve(null),scoped&&!ownerLaunch&&quickLinksEnabled()?readQuickLinks().catch(()=>null):Promise.resolve(null),scoped&&!modernOwner&&!ownerLaunch&&directMessagesEnabled()?readDirectInbox().catch(()=>null):Promise.resolve(null)]);
  reviewPerformanceMark('shell',{identityMs:identityAt-started,accessMs:accessAt-identityAt,totalMs:reviewPerformanceNow()-started});
  const previewBookmarks=!!scoped&&!ownerLaunch&&!quickLinks&&dashboardReviewDemo(!!onboarding?.roles.some(r=>r.key==='owner'),false,{VERCEL_ENV:process.env.VERCEL_ENV,VERCEL_GIT_COMMIT_REF:process.env.VERCEL_GIT_COMMIT_REF});
  return (
    <NewsroomShell
  ownerLaunch={ownerLaunch}
  reviewNavigationExperiment={!!scoped?.allowed&&dashboardReviewDemo(!!onboarding?.roles.some(r=>r.key==='owner'),false,{VERCEL_ENV:process.env.VERCEL_ENV,VERCEL_GIT_COMMIT_REF:process.env.VERCEL_GIT_COMMIT_REF})}
  reviewVersionedEditorPrefetch={!!scoped?.fullHomepage&&homepageHistoryEnabled()}
  canCreateStory={scoped?scoped.createStory:await mayCreateStory(user)} storyTypesEnabled={storyTypesEnabled()} unifiedEditorial={unifiedEditorialDraftsEnabled()}
  liveStatus={!modernOwner&&!ownerLaunch&&!!scoped&&(directMessagesEnabled()||actionReceiptsEnabled())}
  globalSearch={!ownerLaunch&&!!scoped&&newsroomSearchEnabled()}
  notificationCount={unread?.total??null}
  quickLinks={quickLinks} previewBookmarks={previewBookmarks}
  conversations={messages?.conversations??null}
  dict={dict}
  locale={locale}
  user={user}
  showTeamNav={showTeamNav} scopedNav={launchNav}
  staffName={onboarding?.profile?.displayName} staffRoles={onboarding?.roles.map(r=>locale==='es'?r.nameEs:r.nameEn).join(' · ')}
>
  {children}
</NewsroomShell>
  );
}
