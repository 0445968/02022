import {notFound,redirect} from 'next/navigation';
import {getCurrentUser} from '@/lib/auth/session';
import {getWorkspaceAccess,newsroomLocale} from '@/lib/services/newsroom-workspace';
import {quickLinksEnabled,readQuickLinks} from '@/lib/services/quick-links';
import {QuickLinkEditor} from '@/components/editorial/quick-links/QuickLinkEditor';
export const dynamic='force-dynamic';
export default async function QuickLinkSettings(){
 if(!quickLinksEnabled())notFound();
 const user=await getCurrentUser();if(!user)redirect('/en/auth/sign-in');
 if(!(await getWorkspaceAccess()).allowed)notFound();
 const locale=await newsroomLocale(user),es=locale==='es';
 const data=await readQuickLinks().catch(()=>null);
 return <div className="mx-auto max-w-3xl space-y-4 p-4"><h1 className="text-xl font-semibold text-deep">{es?'Accesos rápidos':'Quick link settings'}</h1>{data?<QuickLinkEditor initial={data} locale={locale}/>:<p role="alert">{es?'No disponible.':'Unavailable.'}</p>}</div>;
}
