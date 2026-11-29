import Link from 'next/link';
import {notFound,redirect} from 'next/navigation';
import {getCurrentUser} from '@/lib/auth/session';
import {newsroomLocale,getWorkspaceAccess} from '@/lib/services/newsroom-workspace';
import {articleAudioEnabled,readAudioInventory} from '@/lib/services/article-audio';
import {PrivateAudioWorkspace} from '@/components/editorial/media-library/PrivateAudioWorkspace';
export const dynamic='force-dynamic';
export default async function PrivateAudioPage(){
 if(!articleAudioEnabled())notFound();
 const user=await getCurrentUser();if(!user)redirect('/en/auth/sign-in');
 if(!(await getWorkspaceAccess()).allowed)notFound();
 const locale=await newsroomLocale(user),es=locale==='es';
 const data=await readAudioInventory().catch(()=>null);
 return <div className="mx-auto max-w-4xl space-y-4 p-4"><Link href="/newsroom/media" className="text-sm text-primary underline">{es?'Biblioteca':'Library'}</Link><h1 className="font-headline text-2xl font-bold text-deep">{es?'Audio privado':'Private audio'}</h1>{data?<PrivateAudioWorkspace initial={data} locale={locale} userId={user.id}/>:<p role="alert">{es?'Audio no disponible.':'Audio unavailable.'}</p>}</div>;
}
