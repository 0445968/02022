import {requireWorkspacePage,scopedNewsroomEnabled,newsroomLocale} from '@/lib/services/newsroom-workspace';
import {
    redirect,
  } from 'next/navigation';
  
  import {
    getRenderUser as getCurrentUser,
  } from '@/lib/auth/session';
  
  import {
    getDictionary,
  } from '@/lib/i18n/dictionaries';
  
  import {
    defaultLocale,
  } from '@/lib/i18n/config';
  
  import {
    getEditorialProfiles,
  } from '@/lib/services/editorial-profiles';
  
  import {
    AuthorManager,
  } from '@/components/editorial/authors/AuthorManager';
  
  export default async function AuthorsPage() {
    const [user]=await Promise.all([getCurrentUser(),requireWorkspacePage('manageBylines')]);
  
    const locale=await newsroomLocale(user);
  
    const dict =
      getDictionary(locale);
  
    if (!user) {
      return null;
    }
  
    if (
      !scopedNewsroomEnabled()&&!user.profile?.isEditor
    ) {
      redirect(
        '/newsroom'
      );
    }
  
    const authors =
      await getEditorialProfiles();
  
    return (
      <div
        className="
          w-full
          min-w-0
          px-3
          py-3
          sm:px-5
        "
      >
        <div
          className="
            border-b
            border-border
            pb-3
          "
        >
          <h1
            className="
              font-headline
              text-xl
              font-bold
              text-deep
            "
          >
            {dict.newsroom.authors}
          </h1>
  

        </div>
  
        <AuthorManager
          authors={authors}
          locale={locale}
          dict={dict}
          userId={user.id}
        />
      </div>
    );
  }