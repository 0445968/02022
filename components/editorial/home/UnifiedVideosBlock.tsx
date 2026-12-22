'use client';
import Link from 'next/link';
import {useEffect,useState} from 'react';
import type {SupabaseClient} from '@supabase/supabase-js';
import {Play} from 'lucide-react';
import {createClient} from '@/lib/db/supabase-client';
import {parseUnifiedVideos,selectedVideo,videoArticlePath,type UnifiedVideo} from '@/lib/permissions/unified-video-directory';
import {STORY_VIDEO_BUCKET} from '@/lib/permissions/story-video-release';
import {StoryVideoPlayer} from '@/components/editorial/article/StoryVideoPlayer';
type Item=UnifiedVideo&{cover:string|null};
export function UnifiedVideosBlock({locale,limit=6,hideEmpty=false,playlist=[],article}:{locale:'en'|'es';limit?:number;hideEmpty?:boolean;playlist?:string[];article?:{id:string;headline:string;caption:string}}){
 const t=(en:string,es:string)=>locale==='es'?es:en;
 const [items,setItems]=useState<Item[]>([]),[selected,setSelected]=useState<string|null>(null),[state,setState]=useState<'loading'|'ready'|'error'>('loading');
 const pins=playlist.join(',');
 useEffect(()=>{let active=true;setState('loading');setItems([]);setSelected(null);
 const db=createClient() as unknown as SupabaseClient;
 void(async()=>{try{const {data,error}=await db.rpc('read_unified_curated_videos',{p_limit:Math.max(1,Math.min(24,limit)),p_pins:pins?pins.split(','):[],p_locale:locale});if(error)throw Error('Unavailable');
 const rows=parseUnifiedVideos(data); // server preserves group pin order
 const result:Item[]=[];for(let i=0;i<rows.length;i+=6){const batch=await Promise.all(rows.slice(i,i+6).map(async row=>{try{const signed=await db.storage.from(STORY_VIDEO_BUCKET).createSignedUrl(row.coverPath,300);return {...row,cover:signed.error?null:signed.data?.signedUrl??null};}catch{return {...row,cover:null};}}));result.push(...batch);}
 if(active){setItems(result);setState('ready');}}catch{if(active)setState('error');}})();
 return()=>{active=false;};},[limit,pins,locale]);
 const featured=selectedVideo(items,selected);
 if(article){
  const others=items.filter(v=>v.storyId!==article.id);
  return <section className="bg-deep bg-[radial-gradient(ellipse_at_left,#143a78,transparent_75%)] text-white">
   <div className="container-wide py-8 lg:py-12">
    <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,2.6fr)_minmax(18rem,1fr)]">
     <div className="min-w-0 overflow-hidden rounded-lg"><StoryVideoPlayer storyId={article.id} locale={locale}/></div>
     <aside className="min-w-0 space-y-4">
      <h1 className="break-words font-headline text-2xl font-bold">{article.headline}</h1>
      <p className="whitespace-pre-wrap break-words text-sm leading-relaxed text-white/85">{article.caption}</p>
      {!!others.length&&<><h2 className="border-t border-white/20 pt-4 font-bold">{t('Up next','A continuación')}</h2><div className="max-h-72 space-y-3 overflow-auto">
       {others.slice(0,5).map(v=><Link key={v.storyId} href={videoArticlePath(v,locale)} className="flex items-center gap-3 rounded-lg hover:bg-white/10">
       {v.cover&&<img alt="" className="aspect-video w-2/5 rounded-md object-cover" src={v.cover}/>}<span className="text-sm font-semibold">{v.title}</span></Link>)}
      </div></>}
     </aside>
    </div>
    {others.length>5&&<><h2 className="mb-4 mt-10 text-xl font-bold">{t('More videos','Más videos')}</h2><div className="grid grid-cols-2 gap-5 lg:grid-cols-4">{others.slice(5,13).map(v=><Link key={v.storyId} href={videoArticlePath(v,locale)} className="text-sm font-semibold">{v.cover&&<img src={v.cover} alt="" className="mb-2 aspect-video w-full rounded-lg object-cover"/>}{v.title}</Link>)}</div></>}
   </div>
  </section>
 }
 if(hideEmpty&&state!=='loading'&&!featured)return null;
 return <section className="ct-home-section bg-white"><div className="container-wide py-7 lg:py-8"><div aria-hidden="true" className="h-[2px] bg-black"/><div className="mt-3 flex items-center justify-between gap-3"><h2 className="font-headline text-sm font-bold uppercase tracking-[0.08em]">Videos</h2>{hideEmpty&&<Link href={'/'+locale+'/videos'} className="text-sm font-semibold text-primary hover:underline">{t('All videos','Todos los videos')}</Link>}</div>
 {state==='loading'?<p role="status" className="mt-4 text-sm text-muted-foreground">{t('Loading videos…','Cargando videos…')}</p>:!featured?<p role="status" className="mt-4 text-sm text-muted-foreground">{state==='error'?t('Videos unavailable.','Videos no disponibles.'):t('No published videos yet.','No hay videos publicados.')}</p>:
 <div className="mt-5 grid items-start gap-4 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
 <article className="min-w-0 rounded-2xl bg-[#f3f6f8] p-3 sm:p-5">
 <StoryVideoPlayer key={featured.storyId+':'+featured.releaseId} storyId={featured.storyId} locale={locale}/>
 <div className="mt-4 flex items-center gap-2 text-xs font-semibold uppercase text-muted-foreground"><span>{featured.language==='es'?'Español':'English'}</span>{featured.hasCaptions&&<span>CC</span>}</div>
 <h3 className="mt-2 font-headline text-2xl font-bold leading-tight sm:text-3xl" lang={featured.language}><Link href={videoArticlePath(featured,locale)}>{featured.title}</Link></h3>
 {featured.description&&<p lang={featured.language} className="mt-2 line-clamp-3 text-sm text-muted-foreground">{featured.description}</p>}
 <Link href={videoArticlePath(featured,locale)} className="mt-3 inline-block text-sm font-semibold text-primary underline">{t('Open full story','Abrir historia completa')}</Link>
 </article>
 <aside className="min-w-0 overflow-hidden rounded-2xl bg-[#121820] text-white" aria-label={t('Video playlist','Lista de videos')}><div className="flex items-center justify-between border-b border-white/15 px-4 py-4"><h3 className="font-headline text-sm font-bold uppercase tracking-wide">{t('Video playlist','Lista de videos')}</h3><span className="text-xs text-white/70">{items.length}</span></div>
 <div className="max-h-[520px] overflow-y-auto overscroll-contain">{items.map((row,i)=><button type="button" key={row.storyId} aria-pressed={featured.storyId===row.storyId} onClick={()=>setSelected(row.storyId)} className={'flex w-full items-center gap-3 border-b border-white/10 p-3 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-white '+(featured.storyId===row.storyId?'bg-white/15':'hover:bg-white/10')}><span aria-hidden="true" className="w-5 shrink-0 text-xs tabular-nums text-white/60">{String(i+1).padStart(2,'0')}</span><span className="relative aspect-video w-[100px] shrink-0 overflow-hidden rounded-lg bg-black sm:w-[118px]">{row.cover&&<img src={row.cover} alt="" loading="lazy" className="h-full w-full object-cover"/>}<span className="absolute inset-0 flex items-center justify-center"><span className="rounded-full bg-black/60 p-1.5"><Play size={14} fill="currentColor"/></span></span></span><span className="min-w-0 flex-1"><span lang={row.language} className="line-clamp-2 text-sm font-semibold leading-snug">{row.title}</span><span className="mt-1 block text-xs text-white/65">{row.language.toUpperCase()}{row.hasCaptions?' · CC':''}{featured.storyId===row.storyId?' · '+t('Selected','Seleccionado'):''}</span></span></button>)}</div></aside>
 </div>}</div></section>;
}
