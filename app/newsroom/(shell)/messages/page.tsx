import {notFound,redirect} from 'next/navigation';
import {getCurrentUser} from '@/lib/auth/session';
import {getWorkspaceAccess,newsroomLocale} from '@/lib/services/newsroom-workspace';
import {readDirectInbox,directMessagesEnabled} from '@/lib/services/direct-messages';
import {DRAFT_UUID} from '@/lib/permissions/assigned-draft-contract';
import {DirectInbox} from '@/components/editorial/messages/DirectInbox';
export const dynamic='force-dynamic';
export default async function MessagesPage({searchParams}:{searchParams:Promise<{id?:string}>}){
 if(!directMessagesEnabled())notFound();
 const user=await getCurrentUser();if(!user)redirect('/en/auth/sign-in');
 if(!(await getWorkspaceAccess()).allowed)notFound();
 const locale=await newsroomLocale(user),id=(await searchParams).id??null;
 if(id&&!DRAFT_UUID.test(id))notFound();
 const data=await readDirectInbox(id).catch(()=>null);
 return <div className="space-y-3 p-4"><h1 className="text-xl font-semibold text-deep">{locale==='es'?'Mensajes':'Messages'}</h1>{data?<DirectInbox key={id??'inbox'} initial={data} locale={locale}/>:<p role="alert">{locale==='es'?'Conversación no disponible.':'Conversation unavailable.'}</p>}</div>;
}
