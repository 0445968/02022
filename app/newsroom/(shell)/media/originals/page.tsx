import Link from 'next/link';
import {notFound,redirect} from 'next/navigation';
import {getCurrentUser} from '@/lib/auth/session';
import {newsroomLocale,getWorkspaceCoreAccess} from '@/lib/services/newsroom-workspace';
import {privateDraftMediaEnabled} from '@/lib/permissions/private-draft-media';
import {resolveStaffPermissionOnServer} from '@/lib/permissions/server';
import {MultimediaOriginals} from '@/components/editorial/media-library/MultimediaOriginals';
export const dynamic='force-dynamic';
export default async function OriginalsPage(){
 if(!privateDraftMediaEnabled())notFound();
 const user=await getCurrentUser();if(!user)redirect('/en/auth/sign-in');
 const access=await getWorkspaceCoreAccess();
 if(!access.allowed||!access.fullMedia||!(await Promise.all(['media.upload','media.edit_all','media.view_all'].map(k=>resolveStaffPermissionOnServer(k)))).every(d=>d.allowed))redirect('/newsroom/denied');
 const locale=await newsroomLocale(user),es=locale==='es';
 return <div className="mx-auto max-w-5xl space-y-4 p-4"><Link href="/newsroom/media" className="text-sm text-primary underline">{es?'Biblioteca':'Library'}</Link><h1 className="font-headline text-2xl font-bold text-deep">{es?'Originales multimedia privados':'Private multimedia originals'}</h1><MultimediaOriginals locale={locale} userId={user.id}/></div>;
}
