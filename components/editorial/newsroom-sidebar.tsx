'use client';
import Link from 'next/link';
import Image from 'next/image';
import {useEffect,useRef,useState} from 'react';
import {usePathname,useRouter} from 'next/navigation';
import {LayoutDashboard,ClipboardCheck,Flag,FileText,PlusCircle,Image as ImageIcon,Newspaper,Megaphone,MessageSquare,BarChart3,Calendar,ShieldCheck,User,Users,Bell,ChevronDown,ChevronRight,HelpCircle,Link2} from '@/components/icons/solar-icons';
import {SignOutButton} from '@/components/editorial/sign-out-button';
import type {Dictionary} from '@/lib/i18n/dictionaries';
import type {CurrentUser,Locale} from '@/types';
import type {WorkspaceNavKey} from '@/lib/permissions/workspace-policy';
import type {DirectConversation} from '@/lib/permissions/direct-messages';
import type {QuickLinks,QuickLinkMutation} from '@/lib/permissions/quick-links';
import {EMPTY_PREVIEW_BOOKMARKS,readPreviewBookmarks,changePreviewBookmark} from '@/lib/permissions/preview-bookmarks';
import {QuickLinkAdd} from '@/components/editorial/quick-links/QuickLinkAdd';
import {useNewsroomLiveStatus} from '@/components/editorial/NewsroomLiveStatus';
import {cn} from '@/lib/utils';
import {newsroomProfileLabel} from '@/lib/permissions/newsroom-profile-label';
type Props={dict:Dictionary;user:CurrentUser;ownerLaunch?:boolean;reviewNavigationExperiment?:boolean;showTeamNav?:boolean;scopedNav?:WorkspaceNavKey[];locale?:Locale;staffName?:string;staffRoles?:string;quickLinks?:QuickLinks|null;previewBookmarks?:boolean;conversations?:DirectConversation[]|null};
// Proven four landing pages retain eager prefetch. Other editorial overview
// routes warm on intent or after a visit, avoiding a large startup request burst.
const REVIEW_FULL_PREFETCH=new Set(['/newsroom','/newsroom/stories','/newsroom/authors','/newsroom/media']);
const REVIEW_SECONDARY_PREFETCH=new Set(['/newsroom/assignments','/newsroom/comments','/newsroom/polls','/newsroom/schedule','/newsroom/reviews','/newsroom/reports','/newsroom/ads','/newsroom/help']);
const NAV=[
 {key:'dashboard',icon:LayoutDashboard,href:'/newsroom'},
 {key:'contributor',icon:LayoutDashboard,href:'/newsroom/contributor'},
 {key:'stories',icon:FileText,href:'/newsroom/stories'},
 {key:'newStory',icon:PlusCircle,href:'/newsroom/stories/new'},
 {key:'contributorNew',icon:PlusCircle,href:'/newsroom/contributor/new'},
 {key:'media',icon:ImageIcon,href:'/newsroom/media'},
 {key:'authors',icon:Users,href:'/newsroom/authors'},
 {key:'pageEditor',icon:Newspaper,href:'/newsroom/page-editor'},
 {key:'comments',icon:MessageSquare,href:'/newsroom/comments'},
 {key:'reports',icon:Flag,href:'/newsroom/reports'},
 {key:'polls',icon:BarChart3,href:'/newsroom/polls'},
 {key:'workAssignments',icon:ClipboardCheck,href:'/newsroom/assignments'},
 {key:'schedule',icon:Calendar,href:'/newsroom/schedule'},
 {key:'team',icon:ShieldCheck,href: '/newsroom/team'},
 {key:'reviewInbox',icon:ClipboardCheck,href:'/newsroom/reviews'},
 {key:'profile',icon:User,href:'/newsroom/profile'},
 {key:'notifications',icon:Bell,href:'/newsroom/notifications'},
 {key:'ads',icon:Megaphone,href:'/newsroom/ads'},
 {key:'help',icon:HelpCircle,href:'/newsroom/help'},
] as const;
export function newsroomNavigation(dict:Dictionary,locale:Locale,scopedNav?:WorkspaceNavKey[],showTeamNav=false){
 const items=scopedNav?scopedNav.map(key=>NAV.find(item=>item.key===key)).filter((item):item is typeof NAV[number]=>!!item):NAV.filter(item=>!['contributor','contributorNew','reports','polls','workAssignments','reviewInbox','notifications','ads','help'].includes(item.key)&&item.key!=='comments'&&item.key!=='schedule'&&(item.key!=='team'||showTeamNav));
 const es=locale==='es';
 return items.map(item=>({...item,label:item.key==='ads'?(es?'Anuncios':'Ads'):item.key==='help'?(es?'Centro de ayuda':'Help Center'):item.key==='media'?(es?'Biblioteca':'Library'):item.key==='notifications'?(es?'Notificaciones':'Notifications'):item.key==='workAssignments'?(es?'Asignaciones':'Assignments'):item.key==='contributorNew'?(es?'Nuevo borrador':'New draft'):item.key==='contributor'?(es?'Mi espacio de trabajo':'My workspace'):item.key==='reviewInbox'?(es?'Bandeja editorial':'Review inbox'):item.key==='reports'?(es?'Denuncias':'Reports'):dict.newsroom[item.key as keyof typeof dict.newsroom]}));
}
// User-supplied chat (8).png, resized to 40px for the utility rail, preserving transparency.
const CHAT_ICON='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAACgAAAAoCAMAAAC7IEhfAAAAYFBMVEUfb/T9awQlY+glY+3+ZAD/ZwFejO//aAEVFf9gYN1LYb2tw/X//wAAVaolZfEA//+RbW2RbZElY+v/ZgEAAAAVWOr8/fqMrPL/AAD9aQHo7fn9ZgIlYupRaMXQZy04cOw1KjqYAAAAIHRSTlMOEF3TWtn/uQIEF/8BA7cBBwf+/AD///8BEP+EhBYW/zr9NvkAAAEISURBVHja1dTbcoMgEAbgXQ6iSXqCJYHGtu//lsUxUjmIXvQm/3jlfLPOL7oAxLjeyggENAdo1I3wKIFp3ZYL5G2o2WMk6P+CYw5tni3Y3dJ0NkLn/qC9XfOsJ14wwu4zzfUc4YCeCJdHW/0Tk5X5lkaJepkMmhARYaXHGspqmcpEUykTe9Sgttsnk0L9zJAdhg4PQf5B4hCEx8A25OG/pnsGRzidvrK8U3QRMqqlR2VSyGjw4l5EGpPAsDgGQrO6XWaCr0C9I2+aCStlnFbVPpyWULj2YWD9VBCdbMO3l/lNIOHeRFqkUIdgkOTLiBISXmqng7KAoXsZJK9KWJ04fxj7kDDUNOoXwWN1OXLKV4gAAAAASUVORK5CYII=';
function avatarUrl(value:string|null|undefined){
 if(!value)return null;
 if(value.startsWith('/')&&!value.startsWith('//')&&!value.includes('\\'))return value;
 try{const u=new URL(value);return u.protocol==='https:'&&!u.username&&!u.password?u.href:null;}catch{return null;}
}
export function NewsroomSidebar({dict,user,ownerLaunch=false,reviewNavigationExperiment=false,showTeamNav=false,scopedNav,locale='en',staffName,staffRoles,quickLinks:initialLinks,previewBookmarks=false,conversations:initialConversations}:Props){
 const live=useNewsroomLiveStatus(),conversations=live?live.conversations:initialConversations;
 const pathname=usePathname(),router=useRouter(),es=locale==='es';
 const [reviewVisited,setReviewVisited]=useState<ReadonlySet<string>>(()=>new Set());
 const reviewWarmup=useRef<{actor:string;paths:Set<string>}>({actor:user.id,paths:new Set()});
 // Warm only authorized default secondary landing pages, once per shell.
 // Pace requests after the initial paint and suspend in a hidden tab.
 useEffect(()=>{
  if(!reviewNavigationExperiment||!scopedNav)return;
  if(reviewWarmup.current.actor!==user.id)reviewWarmup.current={actor:user.id,paths:new Set()};
  const permitted=NAV.filter(item=>scopedNav.includes(item.key)&&REVIEW_SECONDARY_PREFETCH.has(item.href)).map(item=>item.href);
  let timer:ReturnType<typeof setTimeout>|undefined;
  function tick(){
   if(document.visibilityState!=='visible'){timer=setTimeout(tick,1500);return;}
   const href=permitted.find(h=>h!==pathname&&!reviewWarmup.current.paths.has(h));
   if(!href)return;
   reviewWarmup.current.paths.add(href);
   router.prefetch(href);
   timer=setTimeout(tick,1500);
  }
  timer=setTimeout(tick,1800);
  return()=>clearTimeout(timer);
 },[reviewNavigationExperiment,scopedNav,user.id,pathname,router]);
 useEffect(()=>{
  if(!reviewNavigationExperiment||!REVIEW_SECONDARY_PREFETCH.has(pathname))return;
  const timer=setTimeout(()=>setReviewVisited(previous=>previous.has(pathname)?previous:new Set([...previous,pathname])),0);
  return()=>clearTimeout(timer);
 },[pathname,reviewNavigationExperiment]);
 function reviewPrefetch(href:string){
  if(reviewNavigationExperiment&&REVIEW_SECONDARY_PREFETCH.has(href)&&href!==pathname)router.prefetch(href);
 }
 const [linkOverride,setLinkOverride]=useState<{base:QuickLinks;value:QuickLinks}|null>(null);
 const bookmarkKey='ct-review-bookmarks-v1:'+user.id;
 const [localBookmarks,setLocalBookmarks]=useState<{key:string;value:QuickLinks}|null>(null);
 useEffect(()=>{if(!previewBookmarks)return;const timer=setTimeout(()=>{try{setLocalBookmarks({key:bookmarkKey,value:readPreviewBookmarks(localStorage.getItem(bookmarkKey))});}catch{setLocalBookmarks({key:bookmarkKey,value:EMPTY_PREVIEW_BOOKMARKS});}},0);return()=>clearTimeout(timer);},[previewBookmarks,bookmarkKey]);
 const quickLinks=previewBookmarks?(localBookmarks?.key===bookmarkKey?localBookmarks.value:EMPTY_PREVIEW_BOOKMARKS):linkOverride&&linkOverride.base===initialLinks?linkOverride.value:initialLinks;
 async function savePreviewBookmark(command:QuickLinkMutation){
  if(!previewBookmarks)throw Error('Preview bookmarks unavailable');
  const next=changePreviewBookmark(readPreviewBookmarks(localStorage.getItem(bookmarkKey)),command);
  localStorage.setItem(bookmarkKey,JSON.stringify(next));
  setLocalBookmarks({key:bookmarkKey,value:next});return next;
 }
 const navRef=useRef<HTMLElement>(null),menuRef=useRef<HTMLDivElement>(null),menuButton=useRef<HTMLButtonElement>(null);
 const [collapsed,setCollapsed]=useState(false),[menuOpen,setMenuOpen]=useState(false),[avatarFailed,setAvatarFailed]=useState(false);
 const pref='ct-newsroom-sidebar-v1:'+user.id;
 useEffect(()=>{const id=setTimeout(()=>{try{setCollapsed(localStorage.getItem(pref)==='1');}catch{}},0);return()=>clearTimeout(id);},[pref]);
 useEffect(()=>{const nav=navRef.current;if(!nav||!window.matchMedia('(max-width: 1023px)').matches)return;const active=nav.querySelector<HTMLElement>('[aria-current="page"]');if(!active)return;const bounds=nav.getBoundingClientRect(),item=active.getBoundingClientRect();if(item.left<bounds.left||item.right>bounds.right)nav.scrollLeft+=item.left-bounds.left-(bounds.width-item.width)/2;},[pathname]);
 useEffect(()=>{if(!menuOpen)return;function outside(e:PointerEvent){if(!menuRef.current?.contains(e.target as Node))setMenuOpen(false);}function key(e:KeyboardEvent){if(e.key==='Escape'){setMenuOpen(false);menuButton.current?.focus();}}document.addEventListener('pointerdown',outside);document.addEventListener('keydown',key);return()=>{document.removeEventListener('pointerdown',outside);document.removeEventListener('keydown',key);};},[menuOpen]);
 const all=newsroomNavigation(dict,locale,scopedNav,showTeamNav),items=all.filter(i=>i.key!=='newStory').map(i=>i.key==='profile'?{...i,label:es?'Configuración':'Settings'}:i);
 const groups=[{label:es?'Navegar':'Navigate',keys:['dashboard','contributor','contributorNew','stories','media','workAssignments','authors','comments','polls','schedule','reviewInbox','team','notifications']},{label:es?'Administrar':'Admin',keys:['ads','pageEditor','profile']},{label:es?'Más':'More',keys:['reports','help']}];
 const activeHref=items.filter(i=>pathname===i.href||(i.href!=='/newsroom'&&pathname.startsWith(i.href+'/'))).sort((a,b)=>b.href.length-a.href.length)[0]?.href;
 const {name,greeting,role}=newsroomProfileLabel({locale,staffName,staffRoles,profile:user.profile});
 const photo=avatarUrl(user.profile?.image);
 const initials=name.trim().split(/\s+/).slice(0,2).map(p=>Array.from(p)[0]??'').join('').toUpperCase();
 function toggle(){const next=!collapsed;setCollapsed(next);try{localStorage.setItem(pref,next?'1':'0');}catch{}}
 return <>{!ownerLaunch&&<aside className="ct-newsroom-utility hidden w-14 shrink-0 flex-col items-center border-r border-border bg-surface-muted py-3 lg:flex" aria-label={es?'Barra de accesos rápidos':'Quick Access Rail'}>
  {conversations!=null?<div className="flex max-h-[35%] w-full shrink-0 flex-col items-center gap-2 overflow-hidden pb-2">
   <Link href="/newsroom/messages" title={es?'Mensajes':'Messages'} aria-label={es?'Mensajes':'Messages'} className="inline-flex h-9 w-9 items-center justify-center rounded-md focus-visible:ring-2 focus-visible:ring-ring"><Image src={CHAT_ICON} alt="" width={26} height={26} unoptimized/></Link>
   {conversations.slice(0,3).map(c=><Link key={c.id} href={'/newsroom/messages?id='+c.id} title={c.name} aria-label={c.name+' · '+c.unread+(es?' no leídos':' unread')} className="relative flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-border bg-white text-xs font-semibold text-primary focus-visible:ring-2 focus-visible:ring-ring">{c.name.slice(0,2).toUpperCase()}{c.unread>0&&<span className="absolute -right-1 -top-1 rounded-full bg-blue-600 px-1 text-[9px] text-white">{c.unread>99?'99+':c.unread}</span>}</Link>)}
  </div>:all.some(i=>i.key==='notifications')&&<Link href="/newsroom/notifications" title={es?'Bandeja de actividad':'Activity inbox'} aria-label={es?'Bandeja de actividad':'Activity inbox'} className="inline-flex h-9 w-9 items-center justify-center rounded-md focus-visible:ring-2 focus-visible:ring-ring"><Image src="/icons/activity-inbox.png" alt="" width={28} height={28} unoptimized className="h-7 w-7 object-contain"/></Link>}
  <div className="flex min-h-12 flex-1 items-center"><button type="button" onClick={toggle} aria-expanded={!collapsed} aria-controls="newsroom-sidebar-nav" title={collapsed?(es?'Expandir':'Expand'):(es?'Contraer':'Collapse')} aria-label={collapsed?(es?'Expandir barra lateral':'Expand sidebar'):(es?'Contraer barra lateral':'Collapse sidebar')} className="rounded-full border border-border bg-white p-2 text-muted-foreground hover:text-deep focus-visible:ring-2 focus-visible:ring-ring"><ChevronRight size={16} aria-hidden className={collapsed?undefined:"rotate-180"}/></button></div>
  {quickLinks?<div className="group/links flex min-h-0 w-full shrink-0 flex-col items-center gap-2 py-2">
   {quickLinks.items.slice(0,3).map(i=><a key={i.id} href={i.url} target="_blank" rel="noopener noreferrer" title={i.name} aria-label={i.name} data-rail-bookmark className="flex h-8 w-8 shrink-0 items-center justify-center overflow-hidden rounded-[4px] bg-white text-sm font-semibold text-primary focus-visible:ring-2 focus-visible:ring-ring">{i.logo?<Image src={i.logo} unoptimized alt="" width={32} height={32} className="h-full w-full object-cover"/>:i.name.slice(0,1).toUpperCase()}</a>)}
   {!previewBookmarks&&quickLinks.items.length>3&&<Link href="/newsroom/settings/quick-links" title={es?'Todos los accesos rápidos':'All quick links'} aria-label={es?'Todos los accesos rápidos':'All quick links'} data-rail-bookmark-overflow className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[4px] border border-border bg-white text-xs font-semibold text-deep focus-visible:ring-2 focus-visible:ring-ring">+{quickLinks.items.length-3}</Link>}
   <QuickLinkAdd initial={quickLinks} locale={locale} previewSave={previewBookmarks?savePreviewBookmark:undefined} onSaved={value=>{if(initialLinks)setLinkOverride({base:initialLinks,value});}}/>
  </div>:<span className="p-2 text-muted-foreground" title={es?'Accesos personalizados aún no disponibles':'Custom links not yet available'}><Link2 size={18}/></span>}
 </aside>}<aside className={cn('ct-newsroom-nav relative flex min-h-0 w-full min-w-0 shrink-0 flex-col border-b border-border bg-surface-muted lg:h-full lg:border-b-0 lg:border-r',collapsed?'lg:w-[4.5rem]':ownerLaunch?'lg:w-[14rem] xl:w-[15rem]':'lg:w-[10.4rem] xl:w-[12.35rem]')}>
  <div className={cn('hidden shrink-0 items-center gap-2 px-3 pb-2 pt-5 lg:flex',collapsed?'justify-center':'justify-between')}>
   {!collapsed&&<span className="pl-2 text-left ct-widget-heading text-xs font-semibold">{es?'Navegar':'Navigate'}</span>}
   {ownerLaunch&&<button type="button" onClick={toggle} aria-expanded={!collapsed} aria-controls="newsroom-sidebar-nav" title={collapsed?(es?'Expandir':'Expand'):(es?'Contraer':'Collapse')} aria-label={collapsed?(es?'Expandir barra lateral':'Expand sidebar'):(es?'Contraer barra lateral':'Collapse sidebar')} className="rounded-full border border-border bg-white p-1.5 text-muted-foreground hover:text-deep focus-visible:ring-2 focus-visible:ring-ring"><ChevronRight size={16} aria-hidden className={collapsed?undefined:"rotate-180"}/></button>}
  </div>
  <nav id="newsroom-sidebar-nav" ref={navRef} className="min-h-0 min-w-0 flex-1 overflow-x-auto py-1.5 lg:overflow-y-auto lg:overscroll-contain" aria-label={es?'Barra de navegación':'Navigation Sidebar'}>
   <div className="flex min-w-max gap-2 px-2 lg:flex lg:min-h-full lg:min-w-0 lg:flex-col lg:gap-2">{groups.map((group,index)=>{
    const visible=group.keys.flatMap(key=>items.filter(i=>i.key===key));if(!visible.length)return null;
    return <div key={group.label} data-nav-group={index===0?'navigate':index===1?'admin':'more'} className={cn('shrink-0',index===1&&'lg:mt-auto',index===2&&'lg:pt-3',index===2&&!groups[1].keys.some(key=>items.some(item=>item.key===key))&&'lg:mt-auto')}>
     {index>0&&!collapsed&&<h2 className="hidden px-3 pb-2 ct-widget-heading text-xs font-semibold lg:block">{group.label}</h2>}
     <ul className="flex gap-1 lg:block lg:space-y-0.5">{visible.map(item=>{const Icon=item.icon,active=item.href===activeHref;return <li key={item.key}><Link href={item.href} prefetch={reviewNavigationExperiment&&(REVIEW_FULL_PREFETCH.has(item.href)||REVIEW_SECONDARY_PREFETCH.has(item.href)&&reviewVisited.has(item.href))?true:undefined} onMouseEnter={()=>reviewPrefetch(item.href)} onFocus={()=>reviewPrefetch(item.href)} title={item.label} aria-label={item.label} aria-current={active?'page':undefined} className={cn('flex items-center gap-2.5 whitespace-nowrap rounded-[9px] px-3 py-1.5 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring lg:whitespace-normal',collapsed&&'lg:justify-center lg:px-2',active?'bg-deep text-white':'text-foreground hover:bg-white hover:text-deep')}><Icon className="h-4 w-4 shrink-0" strokeWidth={2.25} aria-hidden/><span className={cn('truncate',collapsed&&'lg:sr-only')}>{item.label}</span></Link></li>;})}</ul>
    </div>;})}</div>
  </nav>
  <div ref={menuRef} data-sidebar-profile className="relative mt-auto shrink-0 px-2 pb-2 pt-2 lg:px-3 lg:pb-3">
   <button ref={menuButton} type="button" aria-label={es?'Menú de cuenta':'Account menu'} aria-expanded={menuOpen} aria-controls="newsroom-account-menu" onClick={()=>setMenuOpen(v=>!v)} className={cn('flex w-full min-w-0 items-center gap-2 rounded-[8px] border border-border bg-white px-2.5 py-2 text-left shadow-sm hover:border-primary/30 focus-visible:ring-2 focus-visible:ring-ring',collapsed&&'lg:justify-center lg:px-0')}>
    <span className="relative flex h-8 w-8 shrink-0 items-center justify-center overflow-hidden rounded-full bg-primary/10 text-xs font-bold text-primary">{photo&&!avatarFailed?<Image src={photo} alt="" width={32} height={32} unoptimized onError={()=>setAvatarFailed(true)} className="h-full w-full object-cover"/>:initials||<User size={16}/>}</span>
    <span className={cn('min-w-0 flex-1',collapsed&&'lg:hidden')}><span data-sidebar-greeting className="block truncate text-xs font-semibold text-deep" title={greeting}>{greeting}</span><span data-sidebar-role className="block truncate text-[10px] text-muted-foreground" title={role}>{role}</span></span>
    <ChevronDown size={14} aria-hidden className={cn('shrink-0 text-muted-foreground transition-transform',menuOpen&&'rotate-180',collapsed&&'lg:hidden')}/>
   </button>
   {menuOpen&&<div id="newsroom-account-menu" className={cn('absolute left-2 top-full z-50 mt-1 w-60 max-w-[calc(100vw-1rem)] space-y-1 rounded-2xl border border-border bg-white p-2 shadow-lg lg:bottom-full lg:top-auto lg:mb-2 lg:mt-0',collapsed&&'lg:left-full lg:bottom-1 lg:ml-2')}>
    <p className="truncate px-2 py-1 text-xs font-semibold text-muted-foreground">{name}</p>
    {all.some(i=>i.key==='profile')&&<Link onClick={()=>setMenuOpen(false)} href="/newsroom/profile" className="block rounded-lg px-2 py-2 text-sm hover:bg-surface-muted focus-visible:ring-2 focus-visible:ring-ring">{es?'Perfil de redacción':'Newsroom profile'}</Link>}
    {conversations!=null&&<Link onClick={()=>setMenuOpen(false)} href="/newsroom/messages" className="block rounded-lg px-2 py-2 text-sm hover:bg-surface-muted">{es?'Mensajes':'Messages'}</Link>}
    {quickLinks&&!previewBookmarks&&<Link onClick={()=>setMenuOpen(false)} href="/newsroom/settings/quick-links" className="block rounded-lg px-2 py-2 text-sm hover:bg-surface-muted">{es?'Accesos rápidos':'Quick link settings'}</Link>}
    <Link onClick={()=>setMenuOpen(false)} href="/account/profile" className="block rounded-lg px-2 py-2 text-sm hover:bg-surface-muted focus-visible:ring-2 focus-visible:ring-ring">{es?'Cambiar a perfil privado':'Switch to private profile'}</Link>
    <Link onClick={()=>setMenuOpen(false)} href="/account/security" className="block rounded-lg px-2 py-2 text-sm hover:bg-surface-muted focus-visible:ring-2 focus-visible:ring-ring">{es?'Seguridad y privacidad':'Security and privacy'}</Link>
    <div className="border-t border-border pt-2"><SignOutButton dict={dict} locale={locale}/></div>
   </div>}
  </div>
 </aside></>;
}
