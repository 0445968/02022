'use client';
import {useEffect,useRef,useState} from 'react';
import {Camera} from 'lucide-react';
import {ORIGINALS_BUCKET,type Original,type OriginalGroup} from '@/lib/permissions/multimedia-originals';
import {MEDIA_ROLES,type EditorialMedia,type MediaRole} from '@/lib/permissions/editorial-media';
import {mediaClient,readOriginalPage,getOriginal} from '@/lib/services/multimedia-library';
import {uploadMultimediaOriginal} from '@/lib/services/upload-multimedia-original';
import {captureVideoCover} from '@/lib/services/video-cover';
import type {EditorialFormat} from '@/lib/permissions/editorial-formats';

const field='w-full rounded-lg border border-border bg-white px-3 py-2 text-sm';
const btn='rounded-lg border border-border px-3 py-2 text-xs font-semibold disabled:opacity-50';
const labels:Record<MediaRole,[string,string]>={primary:['Recording','Grabación'],cover:['Cover image','Portada'],captionEn:['English captions','Subtítulos en inglés'],captionEs:['Spanish captions','Subtítulos en español']};
export function EditorialMediaPanel({basic,advanced,onDone,userId,locale,format,refs,onChange,disabled}:{basic?:React.ReactNode;advanced?:React.ReactNode;onDone?:()=>void;userId:string;locale:'en'|'es';format:EditorialFormat;refs:EditorialMedia;onChange:(role:MediaRole,id:string|null)=>void;disabled?:boolean}){
 const es=locale==='es',t=(en:string,sp:string)=>es?sp:en;
 const inline=format==='video'&&!!basic;
 const [tab,setTab]=useState(0),[cover,setCover]=useState(false),[subs,setSubs]=useState(false);
 const [poster,setPoster]=useState('');
 useEffect(()=>{let active=true;setPoster('');const id=refs.cover;
 if(inline&&id)void (async()=>{const db=await mediaClient(userId),row=await getOriginal(db,id);const {data}=await db.storage.from(ORIGINALS_BUCKET).createSignedUrl(row.path,3600);if(active&&data)setPoster(data.signedUrl)})().catch(()=>{});
 return()=>{active=false}},[inline,userId,refs.cover]);
 const [pending,setPending]=useState('');useEffect(()=>()=>{if(pending)URL.revokeObjectURL(pending)},[pending]);
 const [role,setRole]=useState<MediaRole>('primary'),[query,setQuery]=useState(''),[offset,setOffset]=useState(0),[items,setItems]=useState<Original[]>([]),[more,setMore]=useState(false),[selected,setSelected]=useState<Partial<Record<MediaRole,Original>>>({}),[busy,setBusy]=useState(false),[error,setError]=useState(''),[loading,setLoading]=useState(true),[revision,setRevision]=useState(0),[audioGroup,setAudioGroup]=useState<'audio'|'videos'>('audio'),[preview,setPreview]=useState<{id:string;url:string;mime:string}|null>(null);
 const [libraryOpen,setLibraryOpen]=useState(false);
 const video=useRef<HTMLVideoElement>(null),lock=useRef(false),generation=useRef(0),mounted=useRef(false),latest=useRef({format,refs,onChange});
 latest.current={format,refs,onChange};
 const group:OriginalGroup=role==='primary'?(format==='audio'?audioGroup:'videos'):role==='cover'?'images':'captions';
 useEffect(()=>{mounted.current=true;return()=>{mounted.current=false;generation.current++;};},[]);
 useEffect(()=>{if(refs.primary&&format==='video'&&!preview&&!busy&&(inline||role==='cover'))loadFrame()},[refs.primary,role]);
 useEffect(()=>{return()=>{if(preview)URL.revokeObjectURL(preview.url);};},[preview]);
 useEffect(()=>{setPreview(current=>current?.id===refs.primary?current:null);},[refs.primary]);
 useEffect(()=>{if(!libraryOpen)return;let active=true;setLoading(true);const timer=setTimeout(()=>void(async()=>{try{const db=await mediaClient(userId);const page=await readOriginalPage(db,group,query,offset);if(active){setItems(page.items.filter(v=>v.state==='stored'));setMore(page.hasMore);}}catch(e){if(active){setItems([]);setMore(false);setError(e instanceof Error?e.message:'Library unavailable');}}finally{if(active)setLoading(false);}})(),180);return()=>{active=false;clearTimeout(timer);};},[libraryOpen,userId,group,query,offset,revision]);
 const ids=MEDIA_ROLES.map(k=>refs[k]??'').join('|');
 useEffect(()=>{let active=true;const keys=ids.split('|');void(async()=>{try{const db=await mediaClient(userId);const pairs=await Promise.all(MEDIA_ROLES.map(async(k,i)=>[k,keys[i]?await getOriginal(db,keys[i]).catch(()=>null):null] as const));if(active)setSelected(Object.fromEntries(pairs.filter(([,v])=>v)));}catch{if(active)setSelected({});}})();return()=>{active=false;};},[ids,userId,revision]);
 function choose(k:MediaRole,id:string|null){try{latest.current.onChange(k,id);setError('');return true;}catch(e){setError(e instanceof Error?e.message:'Invalid selection');}}
 async function run(fn:()=>Promise<void>){if(lock.current||disabled)return;lock.current=true;setBusy(true);setError('');try{await fn();}catch(e){if(mounted.current)setError(e instanceof Error?e.message:'Operation failed');}finally{lock.current=false;if(mounted.current)setBusy(false);}}
 function upload(file:File,k:MediaRole){const token=generation.current,initial=latest.current.format,initialPrimary=latest.current.refs.primary;if(k==='primary'&&initial==='video')setPending(URL.createObjectURL(file));void run(async()=>{const db=await mediaClient(userId);const row=await uploadMultimediaOriginal(db,userId,file,k==='primary'?(initial==='audio'?'recording':'video'):k==='cover'?'cover':'caption');if(!mounted.current||token!==generation.current||latest.current.format!==initial)return;setRevision(v=>v+1);if(k!=='primary'&&latest.current.refs.primary!==initialPrimary)throw Error('Video changed; upload saved in Library. Select it again.');if(k==='primary'&&latest.current.refs.primary!==initialPrimary)throw Error(t('Selection changed. Upload saved in Library.','Cambió la selección. Archivo guardado en la biblioteca.'));
 if(choose(k,row.id)&&k==='primary'&&(initial==='video'||initial==='short')){
  setPreview({id:row.id,url:URL.createObjectURL(file),mime:row.mime});
  selectRole('cover');
 }
 }).finally(()=>setPending(''));}
 function loadFrame(){const id=latest.current.refs.primary;if(!id)return;const token=generation.current;void run(async()=>{const db=await mediaClient(userId),row=await getOriginal(db,id);if(!row.mime.startsWith('video/'))throw Error('Select a video first.');const {data,error}=await db.storage.from(ORIGINALS_BUCKET).download(row.path);if(error||!data||data.size!==row.bytes)throw Error('Video preview unavailable');if(!mounted.current||token!==generation.current||latest.current.refs.primary!==id)return;setPreview({id,url:URL.createObjectURL(data),mime:row.mime});});}
 function capture(){const el=video.current,id=latest.current.refs.primary;if(!el||!id||preview?.id!==id)return;const token=generation.current;void run(async()=>{el.pause();const frame=await captureVideoCover(el),db=await mediaClient(userId),row=await uploadMultimediaOriginal(db,userId,frame,'cover');if(!mounted.current||token!==generation.current)return;setRevision(v=>v+1);if(latest.current.refs.primary!==id)throw Error('Video changed; cover saved in Library.');choose('cover',row.id);});}
 function selectRole(k:MediaRole){if(inline)setCover(k==='cover');setRole(k);setOffset(0);setQuery('');}
 const accept=role==='primary'?(format==='audio'?'.mp4,.webm,.mp3,.wav,.m4a':'.mp4,.webm'):role==='cover'?'.jpg,.jpeg,.png,.webp':'.vtt';
 const videoSelected=!!refs.primary&&(preview?.id===refs.primary||selected.primary?.mime.startsWith('video/'));
 return <section className="mx-auto max-w-3xl space-y-3 px-6 pt-4 lg:px-12" aria-label={t('Story media','Multimedia')}>
 <div className="space-y-3 rounded-xl border border-border p-4">
{!inline&&(<div className="flex justify-between"><h2 className="font-bold">{t('Featured media','Multimedia destacada')}</h2><button type="button" disabled={busy} className={btn} onClick={onDone}>{t('Done','Listo')}</button></div>)}
{inline?<div className="space-y-2">
 {(pending||preview?.url)?<video key={pending||preview?.url} ref={video} poster={pending?undefined:poster||undefined} src={pending||preview?.url} controls playsInline preload="metadata" className="aspect-video max-h-[45vh] w-full rounded-xl bg-black"/>:refs.primary?<button className={btn} type="button" disabled={busy} onClick={loadFrame}>{t('Load video','Cargar video')}</button>:null}
 {refs.primary&&<div className="flex flex-wrap items-center gap-2">
 <button type="button" className={btn+' inline-flex items-center gap-2'} aria-label={t('Select cover','Seleccionar portada')} aria-expanded={cover} disabled={busy} onClick={()=>{setTab(0);selectRole(cover?'primary':'cover')}}><Camera size={18}/>{cover&&t('Select cover','Seleccionar portada')}</button>
 {cover&&<button type="button" className={btn} disabled={!preview||busy||disabled} onClick={capture}>{t('Use this frame as cover','Usar este fotograma')}</button>}
 {poster&&<img alt={t('Current cover','Portada actual')} className="ml-auto h-10 rounded" src={poster}/>}</div>}
 <nav className="flex gap-4 overflow-auto border-b border-border">{[t('Basic info','Información básica'),t('Captions','Subtítulos'),t('Advanced settings','Ajustes avanzados')].map((name,i)=><button key={i} type="button" disabled={busy} aria-pressed={tab===i} className="shrink-0 border-b-2 border-transparent px-1 py-3 text-sm font-semibold aria-pressed:border-primary aria-pressed:text-primary" onClick={()=>{setTab(i);selectRole(i===1?'captionEn':'primary')}}>{name}</button>)}</nav>
 {tab===0?basic:tab===2?advanced:<button type="button" aria-expanded={subs} className={btn} onClick={()=>setSubs(v=>!v)}>{t('Add subtitles','Añadir subtítulos')}</button>}
 </div>:<>{pending&&<video controls playsInline className="w-full max-h-80 rounded-lg bg-black" src={pending}/>}  {!pending&&videoSelected&&<div className="space-y-2 border-t border-border pt-3"><h3 className="text-sm font-medium">{t('Choose cover from video','Elegir portada del video')}</h3>{!preview||preview.id!==refs.primary?<button type="button" className={btn} disabled={busy||disabled} onClick={loadFrame}>{t('Load video frame picker','Cargar selector de fotograma')}</button>:<><video ref={video} src={preview.url} controls playsInline preload="auto" className="max-h-80 w-full rounded-lg bg-black"/><p className="text-xs text-muted-foreground">{t('Pause or scrub to the frame you want, then use it as the cover.','Pausa o busca el fotograma y úsalo como portada.')}</p><button type="button" className={btn} disabled={busy||disabled} onClick={capture}>{t('Use current frame as cover','Usar fotograma como portada')}</button></>}</div>}</>}
{(!inline||tab===0||(tab===1&&subs))&&<> {MEDIA_ROLES.filter(k=>!inline||(tab===1?k==="captionEn"||k==="captionEs":k===role)).map(k=><div key={k} className="flex flex-wrap items-center gap-2 border-b border-border pb-2 text-sm"><span className="min-w-28 font-medium">{k==='primary'&&format!=='audio'?'Video':labels[k][es?1:0]}</span><span className="min-w-0 flex-1 break-all text-xs text-muted-foreground">{refs[k]?(selected[k]?.name??t('Selected file','Archivo seleccionado')):t('Not selected','Sin seleccionar')}</span>{(!inline||role!==k)&&<button type="button" className={btn} disabled={busy||disabled} onClick={()=>selectRole(k)}>{t('Choose','Elegir')}</button>}{refs[k]&&<button type="button" className={btn} disabled={busy||disabled} onClick={()=>choose(k,null)}>{t('Remove','Quitar')}</button>}</div>)}
 <div className="space-y-2"><h3 className="text-xs font-semibold">{role==='primary'&&format!=='audio'?'Video':labels[role][es?1:0]} · {t('Upload or choose from Library','Subir o elegir de la biblioteca')}</h3>
 <input aria-label={role==='primary'&&format!=='audio'?'Video':labels[role][es?1:0]} type="file" className={field} accept={accept} disabled={busy||disabled} onChange={e=>{const f=e.currentTarget.files?.[0];e.currentTarget.value='';if(f)upload(f,role);}}/>
 {role==='primary'&&format==='audio'&&<select className={field} value={audioGroup} onChange={e=>{setAudioGroup(e.target.value==='videos'?'videos':'audio');setOffset(0);}}><option value="audio">Audio</option><option value="videos">Video</option></select>}
<button type="button" className={btn} disabled={busy} onClick={()=>setLibraryOpen(true)}>{t('Choose from Library','Elegir de la biblioteca')}</button>
 {libraryOpen&&<dialog ref={node=>{if(node&&!node.open)node.showModal()}} onCancel={()=>setLibraryOpen(false)} className="fixed m-auto max-h-[85dvh] w-[92vw] max-w-3xl space-y-4 overflow-auto rounded-2xl p-5 backdrop:bg-black/50"><header className="flex justify-between"><h2 className="font-bold">{t('Media Library','Biblioteca')} · {group==='videos'?'Videos':group}</h2><button className={btn} type="button" onClick={()=>setLibraryOpen(false)}>{t('Close','Cerrar')}</button></header>
 <input type="search" className={field} value={query} placeholder={t('Search Library','Buscar biblioteca')} onChange={e=>{setQuery(e.target.value);setOffset(0);}}/>
 {loading?<p className="text-xs text-muted-foreground">{t('Loading…','Cargando…')}</p>:items.length===0?<p className="text-xs text-muted-foreground">{t('No matching stored files.','No hay archivos guardados.')}</p>:<div className="grid max-h-[53dvh] grid-cols-2 gap-3 overflow-auto sm:grid-cols-3">{items.map(row=><button key={row.id} type="button" disabled={busy||disabled} onClick={()=>{if(!choose(role,row.id))return;setLibraryOpen(false);if(role==='primary'&&format!=='audio')selectRole('cover')}} className="rounded-xl border block w-full break-all px-3 py-2 text-left text-sm hover:bg-surface-muted disabled:opacity-50">{group==='videos'&&<LibraryPoster userId={userId} path={row.path}/>}{row.name}<span className="block text-xs text-muted-foreground">{(row.bytes/1048576).toFixed(1)} MiB</span></button>)}</div>}
 <div className="flex gap-2"><button type="button" className={btn} disabled={loading||offset===0} onClick={()=>setOffset(v=>Math.max(0,v-30))}>{t('Previous','Anterior')}</button><button type="button" className={btn} disabled={loading||!more} onClick={()=>setOffset(v=>v+30)}>{t('Next','Siguiente')}</button></div></dialog>}</div></>}
 {busy&&<p role="status" className="text-xs">{t('Working…','Procesando…')}</p>}{error&&<p role="alert" className="text-xs text-breaking">{error}</p>}
 </div></section>;
}

export function DraftVideo({userId,refs,caption}:{userId:string;refs:EditorialMedia;caption:string}){
 const [urls,setUrls]=useState<string[]>([]),[failed,setFailed]=useState(false);
 const {primary,cover}=refs;
 useEffect(()=>{
   let active=true;const created:string[]=[];
   setUrls([]);setFailed(false);
   if(primary)void (async()=>{
    const db=await mediaClient(userId);
    const result=await Promise.all([primary,cover].map(async id=>{
      if(!id)return '';
      const row=await getOriginal(db,id);
      const {data,error}=await db.storage.from(ORIGINALS_BUCKET).download(row.path);
      if(error||!data||!active)throw Error();
      const url=URL.createObjectURL(data);created.push(url);return url;
    }));
    if(active)setUrls(result);
   })().catch(()=>{if(active)setFailed(true)});
   return()=>{active=false;created.forEach(url=>URL.revokeObjectURL(url))};
 },[userId,primary,cover]);
 return <figure className="my-4 grid gap-4 rounded-xl bg-deep bg-[radial-gradient(ellipse_at_left,#153f80,transparent_75%)] p-4 text-white md:grid-cols-[minmax(0,2fr)_1fr]">
 {urls[0]?<video className="aspect-video w-full rounded-lg bg-black" controls playsInline src={urls[0]} poster={urls[1]||undefined}/>:<div className="grid aspect-video place-items-center rounded-lg bg-slate-100">{failed?'Preview unavailable':primary?'…':'▶'}</div>}
 <figcaption className="whitespace-pre-wrap break-words rounded-lg bg-white/10 p-4 text-sm">{caption}</figcaption></figure>;
}

function LibraryPoster({userId,path}:{userId:string;path:string}){
 const [url,setUrl]=useState('');
 useEffect(()=>{let active=true;void mediaClient(userId).then(db=>db.storage.from(ORIGINALS_BUCKET).createSignedUrl(path,300)).then(({data})=>{if(active&&data)setUrl(data.signedUrl)}).catch(()=>{});return()=>{active=false}},[userId,path]);
 return <video aria-hidden muted playsInline preload="metadata" src={url?url+'#t=0.1':undefined} className="mb-2 aspect-video w-full rounded-lg bg-deep object-cover"/>;
}