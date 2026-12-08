import {reviewPerformanceMark,reviewPerformanceNow} from '@/lib/services/review-performance';
import {quickLinksEnabled,readQuickLinks} from '@/lib/services/quick-links';
import {readSelfBylineOptions} from '@/lib/services/editorial-privileges';
import {SelfBylinePanel} from '@/components/editorial/team/SelfBylinePanel';
import Link from 'next/link';
import {Suspense} from 'react';
import type {Locale} from '@/types';
import {readerAccountEnabled} from '@/lib/services/reader-account';
import {redirect} from 'next/navigation';
import {getRenderUser as getCurrentUser} from '@/lib/auth/session';
import {getWorkspaceCoreAccess,scopedNewsroomEnabled,newsroomLocale} from '@/lib/services/newsroom-workspace';
import {readRenderStaffOnboarding,readOwnByline,staffOnboardingEnabled,StaffOnboardingError} from '@/lib/services/staff-onboarding';
import {StaffOnboardingForm} from '@/components/editorial/team/StaffOnboardingForm';
import type {OwnByline} from '@/lib/permissions/staff-profile-contract';
import {localizedPath} from '@/lib/i18n/config';
export const dynamic='force-dynamic';
export const metadata={robots:{index:false,follow:false},referrer:'no-referrer'};
export default async function NewsroomProfile(){
 const started=reviewPerformanceNow();
 const scoped=scopedNewsroomEnabled();
 const [user,access]=await Promise.all([getCurrentUser(),scoped?getWorkspaceCoreAccess():Promise.resolve(null)]);
 if(!user)redirect('/en/auth/sign-in?next=%2Fnewsroom%2Fprofile');
 if(scoped&&!access?.allowed)redirect('/newsroom/denied');
 const locale=await newsroomLocale(user),es=locale==='es';
 let state=null,unavailable=false;
 if(staffOnboardingEnabled()){
  try{state=await readRenderStaffOnboarding();}catch(e){if(e instanceof StaffOnboardingError&&e.status===403)redirect('/newsroom/denied');unavailable=true;}
  if(state&&!state.profile)redirect('/newsroom/onboarding');
 }
 const linksRequest=quickLinksEnabled()?readQuickLinks().catch(()=>null):Promise.resolve(null);
 const bylineRequest=state?.profile?Promise.all([readSelfBylineOptions(),readOwnByline().catch(()=>null)]):null;
 reviewPerformanceMark('profile',{totalMs:reviewPerformanceNow()-started});
 return <div className="w-full min-w-0 space-y-4 px-4 py-5 sm:px-5">
  <header className="border-b border-border pb-5"><h1 className="font-headline text-2xl font-bold text-deep">{es?'Perfil de redacción':'Newsroom profile'}</h1><p className="mt-1 text-sm text-muted-foreground">{es?'Su identidad privada, preferencias y cuenta de acceso.':'Your private working identity, preferences and sign-in account.'}</p></header>
  <Suspense fallback={null}><ProfileQuickLinks request={linksRequest} locale={locale}/></Suspense>
  <div className="grid min-w-0 items-start gap-4 lg:grid-cols-2 [&>*]:min-w-0"><section className="space-y-2 rounded-2xl border border-border bg-white p-4"><h2 className="font-headline text-lg font-semibold text-deep">{es?'Cuenta de acceso':'Sign-in account'}</h2><dl><dt className="text-xs text-muted-foreground">{es?'Correo electrónico':'Email address'}</dt><dd className="break-all text-sm">{user.email??'—'}</dd></dl>
   <p className="text-sm text-muted-foreground">{es?'Los permisos del equipo y la firma editorial se administran por separado.':'Staff permissions and public editorial attribution are administered separately.'}</p>
   <Link className="text-sm font-medium text-primary underline" href={readerAccountEnabled()?'/account/profile':localizedPath(locale,'/account')}>{es?'Preferencias de mi cuenta':'My account settings'}</Link>
   {readerAccountEnabled()?<Link href="/account/security" className="block text-sm text-primary underline">{es?'Seguridad y privacidad':'Security and privacy'}</Link>:<p className="text-sm text-muted-foreground">{es?'Seguridad de la cuenta aún no habilitada.':'Account security is not enabled yet.'}</p>}
  </section>
  {unavailable&&<p role="alert" className="text-sm text-breaking">{es?'No se pudo cargar el perfil privado. Actualice esta página.':'Unable to load private profile. Refresh this page.'}</p>}
  {state?.profile?<StaffOnboardingForm initial={state} locale={locale} suggestedName="" embedded/>:!unavailable&&<p className="text-sm text-muted-foreground">{es?'La edición privada del equipo aún no está habilitada.':'Private staff profile editing is not enabled yet.'}</p>}
  {bylineRequest&&<Suspense fallback={<p role="status" className="text-sm text-muted-foreground">{es?'Verificando firma editorial…':'Verifying editorial byline…'}</p>}><ProfileByline request={bylineRequest} locale={locale}/></Suspense>}
 </div></div>;
}
async function ProfileByline({request,locale}:{request:Promise<[Awaited<ReturnType<typeof readSelfBylineOptions>>,OwnByline|null]>;locale:Locale}){
 const [selfByline,byline]=await request,es=locale==='es';
 const statuses=es?{not_requested:'No solicitada',pending:'Pendiente de revisión',approved:'Asociación aprobada',rejected:'Solicitud rechazada',unlinked:'Asociación retirada',conflict:'Requiere revisión administrativa'}:{not_requested:'Not requested',pending:'Pending review',approved:'Approved association',rejected:'Request rejected',unlinked:'Association removed',conflict:'Administrator review required'};
 return <section className="space-y-2 rounded-lg border border-border bg-white p-5"><h2 className="font-headline text-lg font-semibold text-deep">{es?'Firma editorial':'Editorial byline'}</h2>
   {byline?<><p className="text-sm font-medium">{statuses[byline.status]}</p>{byline.name&&<p className="break-words text-sm">{byline.name}</p>}</>:<p role="status" className="text-sm text-muted-foreground">{es?'No se pudo verificar la asociación actual.':'Unable to verify the current association.'}</p>}
   {selfByline&&!selfByline.approved&&<SelfBylinePanel initial={selfByline} locale={locale}/>}
   <p className="text-xs text-muted-foreground">{es?'Una asociación privada aprobada no modifica la autoría publicada. La foto y el perfil público se gestionan en el flujo editorial autorizado.':'An approved private association does not change published attribution. Headshots and public profiles are managed through the authorized editorial workflow.'}</p>
  </section>;
}
async function ProfileQuickLinks({request,locale}:{request:Promise<Awaited<ReturnType<typeof readQuickLinks>>|null>;locale:Locale}){
 const links=await request,es=locale==='es';
 return links?<section className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border bg-white p-3"><div><h2 className="text-sm font-semibold text-deep">{es?'Accesos rápidos de redacción':'Newsroom quick links'}</h2><p className="text-xs text-muted-foreground">{links.canManageShared?(es?'Administre los enlaces compartidos y personales.':'Manage shared and personal links.'):(es?'Administre sus enlaces personales.':'Manage your personal links.')}</p></div><Link href="/newsroom/settings/quick-links" className="rounded-lg border border-border px-3 py-2 text-xs font-semibold text-primary">{es?'Administrar':'Manage links'}</Link></section>:null;
}
