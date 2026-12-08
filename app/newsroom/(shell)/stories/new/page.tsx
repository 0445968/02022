import {redirect} from 'next/navigation';
import {canStartWriterDraft} from '@/lib/services/writer-drafts';
import {getWorkspaceAccess,scopedNewsroomEnabled,requireWorkspacePage} from '@/lib/services/newsroom-workspace';
import {getCurrentUser} from '@/lib/auth/session';
import {mayCreateStory} from '@/lib/permissions/editorial-route-gates';
/** Keep old links valid, but present the setup in the shell popup. */
export default async function NewStoryPage(){
 if(scopedNewsroomEnabled()&&!(await getWorkspaceAccess()).createStory&&await canStartWriterDraft())redirect('/newsroom/contributor/new');
 await requireWorkspacePage('createStory');
 const user=await getCurrentUser();if(!user||!await mayCreateStory(user))redirect('/newsroom/denied');
 const access=scopedNewsroomEnabled()?await getWorkspaceAccess():null;
 redirect((access&&!access.viewStories?'/newsroom/contributor':'/newsroom/stories')+'?newStory=1');
}
