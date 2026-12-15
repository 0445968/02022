import {notFound,redirect} from 'next/navigation';
import {getRenderUser as getCurrentUser} from '@/lib/auth/session';
import {getWorkspaceCoreAccess,newsroomLocale} from '@/lib/services/newsroom-workspace';
import {privateDraftMediaEnabled} from '@/lib/permissions/private-draft-media';
import {PodcastManager} from '@/components/editorial/podcasts/PodcastManager';
export const dynamic='force-dynamic';
export default async function PodcastsPage(){
 if(!privateDraftMediaEnabled())notFound();
 const [user,access]=await Promise.all([getCurrentUser(),getWorkspaceCoreAccess()]);
 if(!user||!access.allowed||!access.fullEditor||!access.createStory||!access.fullMedia)redirect('/newsroom/denied');
 return <div className="w-full min-w-0 px-3 py-4 sm:px-5"><PodcastManager locale={await newsroomLocale(user)} userId={user.id}/></div>;
}
