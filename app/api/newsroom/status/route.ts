import {NextResponse} from 'next/server';
import {getWorkspaceAccess,scopedNewsroomEnabled} from '@/lib/services/newsroom-workspace';
import {getCurrentUser} from '@/lib/auth/session';
import {newsroomUnreadCounts} from '@/lib/services/newsroom-unread';
import {actionReceiptsEnabled} from '@/lib/services/action-notifications';
import {directMessagesEnabled,readDirectInbox} from '@/lib/services/direct-messages';
export const dynamic='force-dynamic';
const reply=(data:unknown,status=200)=>NextResponse.json(data,{status,headers:{'Cache-Control':'private, no-store'}});
export async function GET(){
 try{
  const user=await getCurrentUser();if(!user||!scopedNewsroomEnabled()||!(await getWorkspaceAccess()).allowed)return reply({error:'Unavailable'},403);
  const [counts,inbox]=await Promise.all([actionReceiptsEnabled()?newsroomUnreadCounts():null,directMessagesEnabled()?readDirectInbox().catch(()=>null):null]);
  return reply({notificationCount:counts?.total??null,conversations:inbox?.conversations.slice(0,6)??null});
 }catch{return reply({error:'Unavailable'},503);}
}
