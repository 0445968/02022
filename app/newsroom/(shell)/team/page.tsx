import {reviewPerformanceMark,reviewPerformanceNow} from '@/lib/services/review-performance';
import Link from 'next/link';
import {readerAccountEnabled,privacyQueue} from '@/lib/services/reader-account';
import {redirect} from 'next/navigation';
import {getRenderUser as getCurrentUser} from '@/lib/auth/session';
import {newsroomLocale} from '@/lib/services/newsroom-workspace';
import {getStaffTeamAccess,readStaffTeamDirectory} from '@/lib/services/staff-team-directory';
import {canReviewStaffBylines} from '@/lib/services/staff-byline-review';
import {canManageStaffInvitations} from '@/lib/services/staff-invitations';
import {OwnerEditorialControls} from '@/components/editorial/team/OwnerEditorialControls';
import {ownerEditorialControlsEnabled,readOwnerEditorialControls} from '@/lib/services/owner-editorial-controls';
import {StaffTeamManager} from '@/components/editorial/team/StaffTeamManager';

export const dynamic='force-dynamic';
export default async function NewsroomTeamPage(){
 const started=reviewPerformanceNow();
  const [access,user]=await Promise.all([getStaffTeamAccess(),getCurrentUser()]);
  if(!access.allowed)redirect('/newsroom/denied');
  const gateReady=reviewPerformanceNow();
  const [locale,canPrivacy,controls,showInvitations,showBylines,initialDirectory]=await Promise.all([
    newsroomLocale(user),readerAccountEnabled()?privacyQueue(0).then(()=>true).catch(()=>false):Promise.resolve(false),
    ownerEditorialControlsEnabled()&&access.canManageOverrides?readOwnerEditorialControls().catch(()=>null):Promise.resolve(null),
    canManageStaffInvitations(),canReviewStaffBylines(),readStaffTeamDirectory(access).catch(()=>null)
  ]);
 reviewPerformanceMark('team',{totalMs:reviewPerformanceNow()-started,gateMs:gateReady-started,dataMs:reviewPerformanceNow()-gateReady});
  return <>{controls&&<OwnerEditorialControls initial={controls} locale={locale}/>}{canPrivacy&&<div className="px-6 pt-5"><Link className="text-sm font-semibold text-primary underline" href="/newsroom/privacy">{locale==='es'?'Solicitudes de privacidad':'Privacy requests'}</Link></div>}<StaffTeamManager initialDirectory={initialDirectory} locale={locale} showInvitations={showInvitations} showBylines={showBylines}/></>;
}
