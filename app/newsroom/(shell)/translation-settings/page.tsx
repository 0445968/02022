import Link from 'next/link';
import {notFound} from 'next/navigation';
import {getCurrentUser} from '@/lib/auth/session';
import {newsroomLocale} from '@/lib/services/newsroom-workspace';
import {terminologyEnabled,readTerminology} from '@/lib/services/translation-terminology';
import {translationBudgetControlsEnabled,readBudgetCaps} from '@/lib/services/translation-budget';
import {TranslationBudgetEditor} from '@/components/editorial/dashboard/TranslationBudgetEditor';
import {TerminologyEditor} from '@/components/editorial/dashboard/TerminologyEditor';
export const dynamic='force-dynamic';
export const metadata={robots:{index:false,follow:false},referrer:'no-referrer'};
export default async function TranslationSettingsPage(){if(!terminologyEnabled()&&!translationBudgetControlsEnabled())notFound();const user=await getCurrentUser();if(!user)notFound();const [locale,state,caps]=await Promise.all([newsroomLocale(user),readTerminology().catch(()=>null),readBudgetCaps().catch(()=>null)]);if(!state&&!caps)notFound();return <section className="space-y-4 p-4 md:p-6"><Link href="/newsroom" className="text-sm text-primary underline">{locale==='es'?'Volver al panel':'Back to dashboard'}</Link><h1 className="font-headline text-2xl font-bold text-deep">{locale==='es'?'Configuración de traducción':'Translation settings'}</h1>{caps&&<TranslationBudgetEditor initial={caps} locale={locale}/>} {state&&<TerminologyEditor initial={state} locale={locale}/>}</section>;}
