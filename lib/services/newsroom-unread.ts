import 'server-only';
import {cache} from 'react';
import {getWorkspaceAccess} from '@/lib/services/newsroom-workspace';
import {actionReceiptsEnabled,readNotificationCounts} from '@/lib/services/action-notifications';
import {pollReviewToolsEnabled} from '@/lib/services/polls';
import {workOverviewEnabled} from '@/lib/services/work-assignments';
import {reviewInboxEnabled} from '@/lib/services/review-inbox';
export const newsroomNotificationSources=cache(async()=>{
 if(!actionReceiptsEnabled())return null;
 try{
  const access=await getWorkspaceAccess();if(!access.allowed)return null;
  const sources:('polls'|'comments'|'work'|'feedback')[]=[];
  if(access.nav.includes('polls')&&pollReviewToolsEnabled())sources.push('polls');
  if(access.nav.includes('comments'))sources.push('comments');
  if(access.nav.includes('workAssignments')&&workOverviewEnabled())sources.push('work');
  if(reviewInboxEnabled())sources.push('feedback');
  return sources;
 }catch{return null;}
});

export const newsroomUnreadCounts=cache(async()=>{try{const sources=await newsroomNotificationSources();return sources===null?null:await readNotificationCounts(sources);}catch{return null;}});
