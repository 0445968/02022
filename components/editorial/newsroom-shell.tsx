import {
  NewsroomSidebar,
} from '@/components/editorial/newsroom-sidebar';

import {
  NewsroomTopBar,
} from '@/components/editorial/newsroom-top-bar';

import type {
  Dictionary,
} from '@/lib/i18n/dictionaries';

import type {
  CurrentUser,
  Locale,
} from '@/types';

import {NewsroomPageToolbar} from '@/components/editorial/newsroom-page-toolbar';
import { DocumentLanguage } from '@/components/layout/document-language';
import type {WorkspaceNavKey} from '@/lib/permissions/workspace-policy';

import type {DirectConversation} from '@/lib/permissions/direct-messages';
import type {QuickLinks} from '@/lib/permissions/quick-links';

import {NewsroomLiveStatus} from '@/components/editorial/NewsroomLiveStatus';
import {NewStoryPromptProvider} from '@/components/editorial/NewStoryPrompt';

interface NewsroomShellProps {
  dict: Dictionary;
  locale: Locale;
  user: CurrentUser;
  children: React.ReactNode;
  showTeamNav?: boolean;
  ownerLaunch?:boolean;
  reviewNavigationExperiment?:boolean;
  reviewVersionedEditorPrefetch?:boolean;
  scopedNav?:WorkspaceNavKey[];
  notificationCount?:number|null;
  liveStatus?:boolean;
  globalSearch?:boolean;
  quickLinks?:QuickLinks|null;
  previewBookmarks?:boolean;
  conversations?:DirectConversation[]|null;
  staffName?:string;
  staffRoles?:string;
  canCreateStory?:boolean;
  storyTypesEnabled?:boolean;
  unifiedEditorial?:boolean;
}

export function NewsroomShell({
  dict,
  locale,
  user,
  children,
  ownerLaunch=false,reviewNavigationExperiment=false,reviewVersionedEditorPrefetch=false,showTeamNav = false,scopedNav,staffName,staffRoles,notificationCount,quickLinks,previewBookmarks=false,conversations,liveStatus=false,globalSearch=false,canCreateStory=false,storyTypesEnabled=false,unifiedEditorial=false,
}: NewsroomShellProps) {
  return (
    <NewStoryPromptProvider dict={dict} locale={locale} authorId={user.id} enabled={canCreateStory} storyTypesEnabled={storyTypesEnabled} unifiedEditorial={unifiedEditorial}><NewsroomLiveStatus enabled={liveStatus} initial={{notificationCount:notificationCount??null,conversations:conversations??null}}><div lang={locale} className="ct-newsroom-shell flex min-w-0 flex-col overflow-hidden bg-surface-subtle">
      <DocumentLanguage locale={locale}/>
      <a href="#newsroom-main" className="sr-only focus:not-sr-only focus:absolute focus:left-3 focus:top-3 focus:z-50 focus:rounded-md focus:bg-white focus:p-3 focus:text-deep focus:ring-2 focus:ring-primary">{locale==='es'?'Ir al contenido':'Skip to content'}</a>
      <NewsroomTopBar
        dict={dict}
        locale={locale}
        scopedNav={scopedNav} showTeamNav={showTeamNav} notificationCount={notificationCount} globalSearch={globalSearch}
      />

      <div className="ct-newsroom-body flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden lg:flex-row">
        <NewsroomSidebar
          dict={dict}
          user={user}
          ownerLaunch={ownerLaunch}
          reviewNavigationExperiment={reviewNavigationExperiment}
          reviewVersionedEditorPrefetch={reviewVersionedEditorPrefetch}
          showTeamNav={showTeamNav} scopedNav={scopedNav} locale={locale} staffName={staffName} staffRoles={staffRoles} quickLinks={quickLinks} previewBookmarks={previewBookmarks} conversations={conversations}
        />

        <div className="ct-newsroom-content flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
          <main
            className="ct-newsroom-main min-h-0 min-w-0 flex-1 overflow-auto overscroll-contain focus:outline-none"
            id="newsroom-main"
            tabIndex={-1}
          >
            <NewsroomPageToolbar dict={dict} locale={locale} scopedNav={scopedNav} showTeamNav={showTeamNav}/>
            {children}
          </main>
        </div>
      </div>
    </div></NewsroomLiveStatus></NewStoryPromptProvider>
  );
}