import Link from 'next/link';
import {articleAudioEnabled} from '@/lib/services/article-audio';
import {redirect} from 'next/navigation';
import {getWorkspaceCoreAccess,scopedNewsroomEnabled,newsroomLocale} from '@/lib/services/newsroom-workspace';
import { getRenderUser as getCurrentUser } from '@/lib/auth/session';
import { getDictionary } from '@/lib/i18n/dictionaries';
import { defaultLocale } from '@/lib/i18n/config';
import { MediaLibrary } from '@/components/editorial/media-library';
import { PrivateMediaWorkspace } from '@/components/editorial/media-library/PrivateDraftMediaDialog';
import { privateDraftMediaEnabled } from '@/lib/permissions/private-draft-media';
import { resolveStaffPermissionOnServer } from '@/lib/permissions/server';

export default async function MediaPage({searchParams}:{searchParams:Promise<{search?:string;asset?:string}>}) {
  const [access,user,query]=await Promise.all([scopedNewsroomEnabled()?getWorkspaceCoreAccess():Promise.resolve(null),getCurrentUser(),searchParams]);
  if(access&&(!access.allowed||(!access.fullMedia&&!access.privateMedia)))redirect('/newsroom/denied');
  const initialSearch=typeof query.search==='string'?query.search.slice(0,120):'';
  const locale = await newsroomLocale(user);
  const dict = getDictionary(locale);

  if (!user) return null;

  const privateDraftsEnabled=privateDraftMediaEnabled();
  const canReview=privateDraftsEnabled && (await Promise.all([
    resolveStaffPermissionOnServer('media.approve'),
    resolveStaffPermissionOnServer('media.edit_all'),
    resolveStaffPermissionOnServer('media.upload'),
    resolveStaffPermissionOnServer('media.view_all')
  ])).every(decision=>decision.allowed);
  return (
    <>
      {privateDraftsEnabled&&(!access||access.fullMedia)&&<div className="px-4 pt-3"><Link href="/newsroom/media/originals" className="inline-flex rounded-lg border border-border bg-white px-3 py-2 text-sm font-medium text-primary">{locale==='es'?'Originales privados · video, audio y archivos':'Private originals · video, audio & files'}</Link></div>}
      {articleAudioEnabled()&&<div className="px-4 pt-3"><Link href="/newsroom/media/audio" className="rounded-lg border border-border bg-white px-3 py-2 text-sm font-medium text-primary">{locale==='es'?'Audio privado':'Private audio'}</Link></div>}
      {(!access||access.fullMedia)?<MediaLibrary key={initialSearch} initialSearch={initialSearch} dict={dict} userId={user.id} privateAudioEnabled={articleAudioEnabled()} privateDraftsEnabled={privateDraftsEnabled} canReviewPrivate={canReview} locale={locale}/>:privateDraftsEnabled&&access.privateMedia?<PrivateMediaWorkspace canReview={canReview} locale={locale}/>:null}
    </>
  );
}
