import {readTranslationBudget,readTranslationDailyUsage,readTranslationDashboardHistory,translationUsageEnabled} from '@/lib/services/translation-budget';
import {WidgetArrow} from './WidgetArrow';
import {dashboardDemoUsage,dashboardDemoHistory} from '@/lib/permissions/dashboard-review-demo';
import {AzureUsageDots} from './AzureUsageDots';
import {AzureUsageChart} from './AzureUsageChart';
import {translationBudgetProgress} from '@/lib/permissions/translation-budget-contract';
export async function TranslationUsage({locale,compact=false,demo=false}:{locale:'en'|'es';compact?:boolean;demo?:boolean}){
 const es=locale==='es',t=(en:string,sp:string)=>es?sp:en;
 const enabled=translationUsageEnabled();
 const usage=enabled?await readTranslationBudget().catch(()=>null):null;
 if(compact&&(usage||(demo&&!usage))){
  const synthetic=demo&&(!usage||usage.reservedCharacters===0);
  const data=synthetic?dashboardDemoUsage(new Date()):null;
  const progress=usage?translationBudgetProgress(usage):null;
  const history=synthetic?dashboardDemoHistory(new Date()):await readTranslationDashboardHistory().catch(()=>null);
  return <section data-review-sample={synthetic?true:undefined} data-dashboard-compact="azure" className="min-w-0 rounded-xl border border-border/70 bg-surface p-3" aria-label={t('Azure usage','Uso de Azure')}>
   <div className="mb-2 flex min-h-7 items-center justify-between gap-2"><h2 className="ct-widget-heading text-sm font-semibold">{t('Azure usage','Uso de Azure')}</h2><div className="flex items-center gap-1"><WidgetArrow href="/newsroom/translation-settings" label={t('Open translation settings','Abrir configuración de traducción')}/></div></div>
   <AzureUsageChart locale={locale} percentage={data?.percentage??progress!.percentage} remaining={data?.remaining??progress!.remaining} periodStart={data?.periodStart??usage!.periodStart} periodEnd={data?.periodEnd??usage!.periodEnd} reserved={data?.reserved??usage!.reservedCharacters} limit={data?.limit??usage!.monthlyLimit} history={history}/>
  </section>;
 }
 if(!enabled)return compact?<section className="rounded-xl border border-border/70 bg-surface p-3"><div className="mb-2 flex min-h-7 items-center justify-between gap-2"><h2 className="ct-widget-heading text-sm font-semibold">{t('Azure usage','Uso de Azure')}</h2><WidgetArrow href="/newsroom/translation-settings" label={t('Open translation settings','Abrir configuración de traducción')}/></div><p className="mt-2 text-xs text-muted-foreground">{t('Usage unavailable.','Uso no disponible.')}</p></section>:null;
 if(!usage)return <section className="mt-3 rounded-lg border border-border bg-surface p-3"><h2 className={compact?"text-sm font-semibold text-deep":"font-headline text-lg font-semibold text-deep"}>{compact?t('Azure usage','Uso de Azure'):t('Translation usage','Uso de traducción')}</h2><p className="text-sm text-muted-foreground">{t('Usage could not be verified.','No se pudo verificar el uso.')}</p></section>;
 const history=await readTranslationDailyUsage();
 const {percentage,remaining,threshold}=translationBudgetProgress(usage);
 const fmt=new Intl.NumberFormat(es?'es':'en-US');
 const period=new Intl.DateTimeFormat(es?'es':'en-US',{month:'long',year:'numeric',timeZone:'UTC'}).format(new Date(usage.periodStart));
 return <section className="mt-3 min-w-0 space-y-2 rounded-xl border border-border/70 bg-surface p-3" aria-label={compact?t('Azure usage','Uso de Azure'):t('Translation usage','Uso de traducción')}>
  <div className="flex flex-wrap items-center justify-between gap-2"><h2 className={compact?"text-sm font-semibold text-deep":"font-headline text-lg font-semibold text-deep"}>{compact?t('Azure usage','Uso de Azure'):t('Translation usage','Uso de traducción')} · {period}</h2><span className="text-xs font-semibold text-muted-foreground">{usage.enabled?t('Budget reservation enabled','Reserva de presupuesto habilitada'):t('Automatic translation disabled','Traducción automática deshabilitada')}</span></div>
  <div className="flex flex-wrap justify-between gap-2 text-sm"><span>{fmt.format(usage.reservedCharacters)} / {fmt.format(usage.monthlyLimit)} {t('characters reserved','caracteres reservados')}</span><span>{fmt.format(remaining)} {t('remaining','restantes')}</span></div>
  <AzureUsageDots locale={locale} percentage={percentage} remaining={remaining} periodStart={usage.periodStart} periodEnd={usage.periodEnd} reserved={usage.reservedCharacters} limit={usage.monthlyLimit} history={history}/>
  {threshold>=50&&<p role="status" className="text-sm font-semibold text-breaking">{threshold===100?t('Monthly application limit reached. Manual translation remains available.','Límite mensual alcanzado. La traducción manual sigue disponible.'):t('Monthly usage threshold reached: ','Umbral mensual alcanzado: ')+threshold+'% ('+fmt.format(Math.round(percentage))+'%)'}</p>}
  <dl className={compact?"grid grid-cols-2 gap-1 text-xs":"grid grid-cols-2 gap-2 text-sm sm:grid-cols-4"}><div><dt className="text-xs text-muted-foreground">{t('Articles','Artículos')}</dt><dd>{fmt.format(usage.storyCharacters)}</dd></div><div><dt className="text-xs text-muted-foreground">{t('Polls','Encuestas')}</dt><dd>{fmt.format(usage.pollCharacters)}</dd></div><div><dt className="text-xs text-muted-foreground">{t('Reservations','Reservas')}</dt><dd>{fmt.format(usage.requestCount)}</dd></div><div><dt className="text-xs text-muted-foreground">{t('Daily staff limit','Límite diario por miembro')}</dt><dd>{fmt.format(usage.dailyActorLimit)}</dd></div></dl>
  <p className="text-xs text-muted-foreground">{t('UTC monthly period. This is conservative application reservation accounting, not an Azure invoice or confirmed translation count. Failed or uncertain sends remain reserved. No paid upgrade is automatic.','Período mensual UTC. Son reservas conservadoras de la aplicación, no una factura de Azure ni traducciones confirmadas. Los envíos fallidos o inciertos siguen reservados. No hay actualización de pago automática.')}</p>
 </section>;
}
