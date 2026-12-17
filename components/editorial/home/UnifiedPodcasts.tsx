import Link from 'next/link';
import {episodeArticlePath,episodeDeliveryPath} from '@/lib/permissions/unified-podcast-directory';
import {readUnifiedDirectory} from '@/lib/podcasts/unified-directory-server';
export async function UnifiedPodcasts({locale,showId,limit}:{locale:'en'|'es';showId?:string;limit?:number}){
 const t=(en:string,es:string)=>locale==='es'?es:en;
 let episodes:import('@/lib/permissions/unified-podcast-directory').UnifiedEpisode[]=[];let unavailable=false;
 try{const result=await readUnifiedDirectory(showId??null,null,locale);episodes=result?.episodes??[];}catch{unavailable=true;}
 const base='/'+locale+'/podcasts';
 if(limit&&!episodes.length)return null;
 return <section className="ct-home-section bg-white"><div className="container-wide py-7"><div className="flex justify-between border-b-2 border-black pb-2"><h2 className="font-headline text-2xl font-bold">{showId?episodes[0]?.show_title??'Podcasts':'Podcasts'}</h2>{(showId||limit)&&<Link href={base}>{t('All podcasts','Todos los podcasts')}</Link>}</div>
 {!showId&&!limit&&<div className="mt-4 flex flex-wrap gap-2">{Array.from(new Map(episodes.map(p=>[p.show_id,p.show_title]))).map(([id,title])=><Link key={id} href={base+'/show/'+id} className="rounded-full border px-3 py-2 text-sm">{title}</Link>)}</div>}
 {!episodes.length?<p className="py-4 text-sm">{unavailable?t('Podcasts unavailable.','Podcasts no disponibles.'):t('No published episodes.','No hay episodios publicados.')}</p>:<div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{episodes.slice(0,limit??100).map(p=><article key={p.story_id} className="rounded-xl border border-border p-3"><div className="flex gap-3"><img src={episodeDeliveryPath(p,'artwork')} alt="" loading="lazy" className="h-24 w-24 shrink-0 rounded-lg object-cover"/><div className="min-w-0"><Link href={base+'/show/'+p.show_id} className="text-xs font-semibold text-muted-foreground">{p.show_title}</Link><h3 className="mt-1 font-headline text-lg font-bold" lang={p.language}><Link href={episodeArticlePath(p)}>{p.title}</Link></h3><p className="text-xs">{p.language.toUpperCase()}</p><Link href={episodeArticlePath(p)} className="mt-2 inline-block rounded-lg bg-deep px-3 py-1.5 text-sm text-white">{t('Open episode','Abrir episodio')}</Link></div></div></article>)}</div>}</div></section>;
}
