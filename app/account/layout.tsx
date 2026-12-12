import {readSharedAvatarUrls} from '@/lib/services/public-editorial-media';
export const dynamic = 'force-dynamic';
export const metadata={robots:{index:false,follow:false},referrer:'no-referrer'};
import {readerReportingEnabled} from '@/lib/services/reader-reports';
import {readerAccountEnabled} from '@/lib/services/reader-account';
import {getWorkspaceCoreAccess,scopedNewsroomEnabled} from '@/lib/services/newsroom-workspace';

import {
    redirect,
  } from 'next/navigation';
  
  import {
    AccountShell,
  } from '@/components/account/account-shell';
  
  import {
    getRenderUser as getCurrentUser,
  } from '@/lib/auth/session';
  
  import {
    defaultLocale,
  } from '@/lib/i18n/config';
  
  import {
    getDictionary,
  } from '@/lib/i18n/dictionaries';

  import {
    getServerLocale,
  } from '@/lib/i18n/server-locale';
  
  /**
   * Authentication boundary for My West Island Times.
   *
   * Every authenticated account may enter this area,
   * including accounts without Newsroom capabilities.
   */
  export default async function AccountLayout({
    children,
  }: {
    children:
      React.ReactNode;
  }) {
    let user:
      Awaited<
        ReturnType<
          typeof getCurrentUser
        >
      > = null;
  
    try {
      user =
        await getCurrentUser();
    } catch (
      error
    ) {
      console.error(
        'Unable to load account session:',
        error
      );
  
      redirect(
        `/${defaultLocale}/auth/sign-in`
      );
    }
  
    if (!user) {
      redirect(
        `/${defaultLocale}/auth/sign-in`
      );
    }
  
    const avatars=readerAccountEnabled()?await readSharedAvatarUrls([user.id]).catch(()=>new Map<string,string>()):new Map<string,string>();
    const publicUser={...user,publicAvatarUrl:avatars.get(user.id)};
    const locale =
        getServerLocale(
            user.profile
                ?.preferredLocale
        );
  
    const dict =
      getDictionary(
        locale
      );
  
    const canOpenNewsroom=scopedNewsroomEnabled()?await getWorkspaceCoreAccess().then(a=>a.allowed).catch(()=>false):!!(user.profile?.isAuthor||user.profile?.isEditor);
    return (
      <AccountShell
        readerAccountEnabled={readerAccountEnabled()}
        reportsEnabled={readerReportingEnabled()}
        scopedAccessEnabled={scopedNewsroomEnabled()}
        canOpenNewsroom={canOpenNewsroom}
        dict={
          dict
        }
        locale={
          locale
        }
        user={
          publicUser
        }
      >
        {children}
      </AccountShell>
    );
  }