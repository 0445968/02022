import {newsroomSearchEnabled} from '@/lib/services/newsroom-search';
import {actionReceiptsEnabled} from '@/lib/services/action-notifications';
import {directMessagesEnabled,readDirectInbox} from '@/lib/services/direct-messages';
import {quickLinksEnabled,readQuickLinks} from '@/lib/services/quick-links';
import {newsroomUnreadCounts} from '@/lib/services/newsroom-unread';
import {reviewInboxEnabled} from '@/lib/services/review-inbox';
import { redirect } from 'next/navigation';
import { getCurrentUser } from '@/lib/auth/session';
import { mayEnterNewsroom } from '@/lib/permissions/staff-route-gates';
import { getDictionary } from '@/lib/i18n/dictionaries';
import { defaultLocale } from '@/lib/i18n/config';
import {getWorkspaceAccess,scopedNewsroomEnabled,readWorkspaceOnboarding} from '@/lib/services/newsroom-workspace';
import { NewsroomShell } from '@/components/editorial/newsroom-shell';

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
  let user;
  try {
    user = await getCurrentUser();
  } catch {
    redirect('/en/auth/sign-in?next=%2Fnewsroom');
  }

  if (!user) {
    redirect('/en/auth/sign-in?next=%2Fnewsroom');
  }

  const scoped=scopedNewsroomEnabled()?await getWorkspaceAccess():null;
  if(scoped?!scoped.allowed:!(await mayEnterNewsroom(user))) {
    // Signed in but lacks staff role — send to access-denied page.
    redirect('/newsroom/denied');
  }

  let locale = user.profile?.preferredLocale ?? defaultLocale;
  const onboarding=scoped?await readWorkspaceOnboarding():null;
  locale=onboarding?.profile?.locale??locale;
  const dict = getDictionary(locale);
  const showTeamNav = scoped?.viewTeam??false;

  const [unread,quickLinks,messages]=await Promise.all([scoped?newsroomUnreadCounts():Promise.resolve(null),scoped&&quickLinksEnabled()?readQuickLinks().catch(()=>null):Promise.resolve(null),scoped&&directMessagesEnabled()?readDirectInbox().catch(()=>null):Promise.resolve(null)]);
  return (
    <NewsroomShell
  liveStatus={!!scoped&&(directMessagesEnabled()||actionReceiptsEnabled())}
  globalSearch={!!scoped&&newsroomSearchEnabled()}
  notificationCount={unread?.total??null}
  quickLinks={quickLinks}
  conversations={messages?.conversations??null}
  dict={dict}
  locale={locale}
  user={user}
  showTeamNav={showTeamNav} scopedNav={scoped?[...scoped.nav,'notifications','help',...(scoped.fullHomepage?['ads' as const]:[]),...(reviewInboxEnabled()?['reviewInbox' as const]:[])]:undefined}
  staffName={onboarding?.profile?.displayName} staffRoles={onboarding?.roles.map(r=>locale==='es'?r.nameEs:r.nameEn).join(' · ')}
>
  {children}
</NewsroomShell>
  );
}
