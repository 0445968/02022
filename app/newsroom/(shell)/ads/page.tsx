import {reviewPerformanceMark,reviewPerformanceNow} from '@/lib/services/review-performance';
import {notFound,redirect} from 'next/navigation';
import {getRenderUser as getCurrentUser} from '@/lib/auth/session';
import {getWorkspaceCoreAccess,newsroomLocale,scopedNewsroomEnabled} from '@/lib/services/newsroom-workspace';
export const dynamic='force-dynamic';
export default async function AdsPage(){
 const started=reviewPerformanceNow();
 if(!scopedNewsroomEnabled())notFound();
 const [user,access]=await Promise.all([getCurrentUser(),getWorkspaceCoreAccess()]);if(!user)redirect('/en/auth/sign-in');
 if(!access.allowed||!access.fullHomepage)notFound();
 const es=(await newsroomLocale(user))==='es';
 reviewPerformanceMark('ads',{totalMs:reviewPerformanceNow()-started});
 return <section className="m-4 rounded-2xl border border-border bg-white p-8"><h1 className="text-xl font-bold text-deep">{es?'Anuncios':'Ads'}</h1><p className="mt-2 text-sm text-muted-foreground">{es?'Próximamente':'Coming soon'}</p></section>;
}
