import Link from 'next/link';
import {notFound} from 'next/navigation';
import {getCurrentUser} from '@/lib/auth/session';
import {newsroomLocale} from '@/lib/services/newsroom-workspace';
import {avatarQueue,canReadAvatarModeration} from '@/lib/services/reader-avatar';
import {ReaderAvatarModeration} from '@/components/editorial/comments/ReaderAvatarModeration';
export const dynamic='force-dynamic';
export const metadata={robots:{index:false,follow:false},referrer:'no-referrer'};
export default async function ProfilePicturesPage({searchParams}:{searchParams:Promise<{page?:string}>}){
 const user=await getCurrentUser();if(!user||!await canReadAvatarModeration())notFound();const locale=await newsroomLocale(user),es=locale==='es';const {page:raw='0'}=await searchParams;if(typeof raw!=='string'||!/^\d{1,3}$/.test(raw)||Number(raw)>100)notFound();const page=Number(raw);let queue;try{queue=await avatarQueue(page);}catch{return <p role="alert" className="p-4">{es?'Cola no disponible.':'Queue unavailable.'}</p>;}
 return <div className="space-y-4 p-4"><Link href="/newsroom/comments" className="text-sm text-primary underline">{es?'Volver a comentarios':'Back to comments'}</Link><h1 className="font-headline text-2xl font-bold text-deep">{es?'Fotos de perfil':'Profile Pictures'}</h1><p className="text-sm text-muted-foreground">{es?'Las fotos pendientes no son públicas.':'Pending pictures are not public.'}</p><ReaderAvatarModeration items={queue.items} canModerate={queue.canModerate} locale={locale}/><nav className="flex justify-between text-sm">{page>0?<Link href={'?page='+(page-1)}>{es?'Anterior':'Previous'}</Link>:<span/>}{queue.items.length===20&&page<100&&<Link href={'?page='+(page+1)}>{es?'Siguiente':'Next'}</Link>}</nav></div>;
}
