import Link from 'next/link';
import {notFound,redirect} from 'next/navigation';
import {getCurrentUser} from '@/lib/auth/session';
import {getWorkspaceAccess,newsroomLocale} from '@/lib/services/newsroom-workspace';
import {actionReceiptsEnabled,readNotificationHistory} from '@/lib/services/action-notifications';
import {newsroomNotificationSources} from '@/lib/services/newsroom-unread';
import {actionSource} from '@/lib/permissions/action-notification-contract';
export const dynamic='force-dynamic';
export const metadata={robots:{index:false,follow:false},referrer:'no-referrer'};
export default async function NotificationHistoryPage({searchParams}:{searchParams:Promise<{page?:string}>}){
 if(!actionReceiptsEnabled())notFound();
 const user=await getCurrentUser();if(!user)redirect('/en/auth/sign-in');
 if(!(await getWorkspaceAccess()).allowed)notFound();
 const raw=(await searchParams).page??'0';
 if(!/^\d{1,3}$/.test(raw)||Number(raw)>200)notFound();
 const page=Number(raw),locale=await newsroomLocale(user),t=(en:string,es:string)=>locale==='es'?es:en;
 const sources=await newsroomNotificationSources();
 const data=sources===null?null:await readNotificationHistory(sources.filter(actionSource),page).catch(()=>null);
 const labels={polls:t('Poll review','Revisión de encuesta'),comments:t('Comment moderation','Moderación de comentarios'),work:t('Assignment deadline','Entrega de asignación')};
 const hrefs={polls:'/newsroom/polls',comments:'/newsroom/comments',work:'/newsroom/assignments?mode=personal'};
 return <div className="space-y-4 p-4"><header className="flex flex-wrap items-center justify-between gap-2"><h1 className="font-headline text-2xl font-bold text-deep">{t('Notification read history','Historial de lectura')}</h1><Link className="text-sm text-primary underline" href="/newsroom/notifications">{t('Current notifications','Notificaciones actuales')}</Link></header>
 <p className="text-sm text-muted-foreground">{t('Your acknowledgements of polls, comments and assignments that you may still access. Earlier revisions are retained; revoked or deleted items are hidden. This is not a complete event log. Editorial feedback history remains in the review inbox.','Sus confirmaciones de encuestas, comentarios y asignaciones a los que aún tiene acceso. Se conservan revisiones anteriores; se ocultan elementos eliminados o sin acceso. No es un registro completo. El historial editorial permanece en su bandeja.')}</p>
 {data===null?<p role="alert">{t('History could not be verified.','No se pudo verificar el historial.')}</p>:data.items.length?<ul className="divide-y divide-border rounded-xl border border-border bg-white px-3">{data.items.map(r=><li key={r.source+':'+r.id+':'+r.revision} className="flex flex-wrap items-center justify-between gap-2 py-3"><div><p className="text-sm font-medium text-deep">{labels[r.source]}</p><p className="text-xs text-muted-foreground">{t('Read','Leída')} · {new Intl.DateTimeFormat(locale,{dateStyle:'medium',timeStyle:'short',timeZone:'America/Bogota'}).format(new Date(r.readAt!))} · {t('Revision','Revisión')} {r.revision}</p></div><Link className="text-xs text-primary underline" href={hrefs[r.source]}>{t('Open source','Abrir fuente')}</Link></li>)}</ul>:<p className="rounded-xl bg-white p-3 text-sm text-muted-foreground">{t('No accessible acknowledgements on this page.','No hay confirmaciones accesibles en esta página.')}</p>}
 <nav className="flex justify-between gap-3 text-sm">{page>0?<Link href={'/newsroom/notifications/history?page='+(page-1)} className="text-primary underline">{t('Previous','Anterior')}</Link>:<span/>}{data?.hasMore&&<Link href={'/newsroom/notifications/history?page='+(page+1)} className="text-primary underline">{t('Next','Siguiente')}</Link>}</nav></div>;
}
