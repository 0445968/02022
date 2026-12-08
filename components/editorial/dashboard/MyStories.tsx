import Link from 'next/link';
import {requestTimestamp} from '@/lib/services/request-clock';
import {getRenderUser as getCurrentUser} from '@/lib/auth/session';
import {listStories} from '@/lib/services/stories';
import {resolveRenderStoryPermissionBatch} from '@/lib/permissions/server';
import {getWorkspaceCoreAccess} from '@/lib/services/newsroom-workspace';
import {MyStoryActions} from './MyStoryActions';
import {WidgetArrow} from './WidgetArrow';
import {WidgetScrollArea} from './WidgetScrollArea';
import type {Locale} from '@/types';

const examples=[
 ['Island heritage festival returns in December','published','Culture','Cultura'],
 ['Community transport update','draft','Community','Comunidad'],
 ['A guide to the island’s walking trails','published','Travel','Viajes'],
 ['Interview: preserving island heritage','draft','Culture','Cultura'],
 ['New coastal conservation initiative','published','Environment','Medio ambiente'],
 ['Weekend events roundup','in_review','Community','Comunidad'],
 ['Local market holiday guide','draft','Business','Negocios'],
] as const;
export async function MyStories({locale,demo=false}:{locale:Locale;demo?:boolean}){
 const es=locale==='es',t=(en:string,sp:string)=>es?sp:en;
 const user=await getCurrentUser();
 const authored=user?await listStories({personal:true,authorId:user.id,page:1,perPage:15,sortBy:'updated_desc'}).catch(()=>null):null;
 // RLS public visibility alone does not grant access to editorial story previews.
 const editorKeys=['story.view_all','story.edit_all','story.assign','story.publish','story.schedule','story.archive_delete','story.submit_review','story.review','revision.view','revision.publish','revision.discard'];
 const [access,grants]=await Promise.all([getWorkspaceCoreAccess(),resolveRenderStoryPermissionBatch((authored?.items??[]).map(story=>story.id),editorKeys)]);
 const stories=(authored?.items??[]).filter(story=>grants.get(story.id)?.has('story.view_all'));
 const editable=stories.map(story=>access.allowed&&access.fullEditor&&editorKeys.every(key=>grants.get(story.id)?.has(key)));
 const asOf=requestTimestamp();
 const livePath=(story:typeof stories[number])=>story.status==='published'&&story.publishedAt&&Date.parse(story.publishedAt)<=asOf?'/'+story.language+'/article/'+encodeURIComponent(story.slug):null;
 const samples=demo?examples.slice(0,Math.max(0,7-stories.length)):[];
 const status=(value:string)=>{const labels:Record<string,string>={published:t('Live','Publicado'),draft:t('Draft','Borrador'),in_review:t('In review','En revisión'),scheduled:t('Scheduled','Programado'),archived:t('Archived','Archivado')};return labels[value]??t('Unknown','Desconocido');};
 const content=(title:string,state:string,category:string|null)=><><p className="line-clamp-2 text-xs font-medium leading-snug text-deep">{title}</p><div className="mt-1.5 flex flex-wrap items-center gap-1.5"><span className={'rounded px-1.5 py-0.5 text-[10px] font-medium '+(state==='published'?'bg-emerald-100 text-emerald-800':state==='draft'?'bg-surface-subtle text-muted-foreground':'bg-blue-50 text-deep')}>{status(state)}</span>{category&&<span className="rounded bg-surface-subtle px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground">{category}</span>}</div></>;
 return <section data-my-stories className="ct-dashboard-lower-card flex min-w-0 flex-col rounded-xl border border-border/70 bg-surface p-3"><div className="mb-2 flex min-h-7 shrink-0 items-center justify-between gap-2"><h2 className="ct-widget-heading text-sm font-semibold">{t('My Stories','Mis artículos')}</h2>{user&&<WidgetArrow href={'/newsroom/stories?author='+encodeURIComponent(user.id)} label={t('Open my stories','Abrir mis artículos')}/>}</div><WidgetScrollArea label={t('My Stories','Mis artículos')}>{stories.length||samples.length?<ul className="divide-y divide-border">{stories.map((story,index)=><li key={story.id}><div className="ct-widget-row flex items-center gap-2"><Link data-widget-row-link className="block min-w-0 flex-1 py-2.5" href={'/newsroom/stories/'+story.id+'/preview'}>{content(story.headline,story.status,es?story.primaryCategoryNameEs:story.primaryCategoryNameEn)}</Link><MyStoryActions locale={locale} editHref={editable[index]?'/newsroom/stories/'+story.id+'/edit':null} previewHref={'/newsroom/stories/'+story.id+'/preview'} liveHref={livePath(story)}/></div></li>)}{samples.map(([title,state,en,sp])=><li key={title} data-review-sample><div className="ct-widget-row flex items-center gap-2 py-2.5"><div className="min-w-0 flex-1">{content(title,state,es?sp:en)}</div><MyStoryActions locale={locale} editHref={null} previewHref={null} liveHref={null}/></div></li>)}</ul>:<p className="text-xs text-muted-foreground">{authored?t('No authored stories yet.','Aún no hay artículos propios.'):t('Stories unavailable.','Artículos no disponibles.')}</p>}</WidgetScrollArea></section>;
}
