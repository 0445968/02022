import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
test('centered masthead and unified full width command panel',()=>{
 const h=read('components/layout/header.tsx');
 assert.match(h,/grid-cols-\[minmax\(0,1fr\)_auto_minmax\(0,1fr\)\]/);
 assert.doesNotMatch(h,/CalendarDays|editionDate|Search news'}/);
 assert.ok(h.includes('const searchOpen=activePanel'));
 assert.ok(h.includes('const moreOpen=activePanel'));
 assert.ok(h.includes('onClick={togglePanel}'));
 assert.match(h,/SearchMegaMenu[^>]*open=\{searchOpen\}/);
 assert.match(read('components/navigation/search-mega-menu.tsx'),/top-full/);
});
test('all primary categories are visible and mega-menu links are grouped',()=>{
 const d=read('components/navigation/desktop-nav.tsx');
 assert.match(d,/PRIMARY_KEYS=.*'colombia','world','opinion'/);
 assert.match(d,/flex-wrap items-center justify-center/);
 assert.match(d,/rounded-full/);
 assert.ok(d.includes('CommandNavigation'));
 assert.match(d,/grid-cols-2 gap-x-5/);
 assert.ok(read('components/navigation/search-mega-menu.tsx').includes("event.key === 'Escape'"));
 assert.match(read('lib/navigation/nav-config.ts'),/key: 'opinion'.*\/category\/opinion/);
});
test('header avatar uses approved reader image or supplied default, not text',()=>{
 const a=read('components/navigation/account-button.tsx');
 assert.match(a,/safeAvatar\(user.profile\?\.image\)\?\?DEFAULT_READER_AVATAR/);
 assert.match(a,/<Image src=\{avatar\}/);
 assert.doesNotMatch(a,/const initials|hidden max-w-\[80px\]/);
 assert.match(read('components/navigation/language-switcher.tsx'),/aria-expanded=\{open\}/);
});

test('public header refinements: backdrop, text-only sign-in, consistent pills, bottom divider',()=>{
 const h=read('components/layout/header.tsx'),nav=read('components/navigation/desktop-nav.tsx'),a=read('components/navigation/account-button.tsx');
 assert.match(h,/data-public-header-backdrop.*backdrop-blur-sm/);
 assert.match(h,/z-40 bg-white/);
 assert.doesNotMatch(h,/hidden border-t border-border lg:block/);
 assert.ok(h.indexOf("'/listen'")>h.indexOf('justify-end gap-1'));
 assert.doesNotMatch(nav,/key:'home'|bg-deep text-white/);
 assert.match(nav,/hover:bg-primary\/10 hover:text-primary/);
 assert.match(nav,/aria-current=/);
 const guest=a.slice(a.indexOf('if (!user)'),a.indexOf('const ownAvatar'));
 assert.match(guest,/bg-\[#0008D5\]/);
 assert.match(guest,/Sign in/);
 assert.doesNotMatch(guest,/<GuestAvatar|<svg|bg-primary/);
 assert.match(read('components/layout/masthead.tsx'),/CLEAR TALKS NEWS/);
});

test('public controls use newsroom Solar Linear adapter',()=>{
 for(const path of ["components/editorial/pagination.tsx","components/comments/story-comments.tsx","components/comments/reader-report-control.tsx","app/[locale]/(auth)/auth/sign-up/page.tsx","app/[locale]/(auth)/auth/sign-in/page.tsx","app/[locale]/search/page.tsx","app/account/comments/page.tsx","app/account/page.tsx","app/account/saved/page.tsx","components/account/comment-history-list.tsx"]){
  assert.match(read(path),/@\/components\/icons\/solar-icons/);
  assert.doesNotMatch(read(path),/from ['"]lucide-react['"]/);
 }
});

test('requested header glyphs and icon-only language control',()=>{const h=read('components/layout/header.tsx'),l=read('components/navigation/language-switcher.tsx');assert.match(h,/<ListSearch /);assert.match(h,/<ListenHeadset /);assert.match(l,/<LanguageTranslator /);assert.match(l,/English/);assert.match(l,/Español/);assert.match(l,/aria-label=\{label\}/);});

test('header search optical sizing compensates for Phosphor glyph padding',()=>{assert.match(read('components/layout/header.tsx'),/<ListSearch className="h-7 w-7"/);const icons=read('components/icons/public-header-icons.tsx');for(const name of ['LanguageTranslator'])assert.match(icons,new RegExp('function '+name+'.*viewBox="0 0 14 14"'));});

test('scroll collapse preserves access to one shared More panel',()=>{const h=read('components/layout/header.tsx'),n=read('components/navigation/desktop-nav.tsx');assert.match(h,/public-compact-more-trigger/);assert.match(h,/collapsed=\{compact\}/);assert.match(n,/hidden=\{collapsed\}/);assert.ok(n.includes("public-search-panel"));});

test('featured stories headline bar scrolls with document, not sticky masthead',()=>{const bar=read('components/layout/headline-bar.tsx');assert.doesNotMatch(bar,/\bsticky\b|\bfixed\b|top-14|lg:top-/);assert.match(bar,/\brelative\b/);});

test('masthead experiment and compact navigation',()=>{const h=read('components/layout/header.tsx');assert.match(h,/data-compact-topics/);assert.match(h,/key:'politics'/);assert.match(h,/key:'local'/);assert.match(read('app/layout.tsx'),/Reem_Kufi_Ink\(/);assert.match(read('components/navigation/account-button.tsx'),/min-h-8/);assert.doesNotMatch(read('components/navigation/search-mega-menu.tsx'),/shadow-\[0_18px|Search '\+BRAND_NAME/);});

test('search and More share a subtle bottom shadow and dark blurred backdrop',()=>{const shadow='shadow-[0_3px_8px_-3px_rgba(0,0,0,0.16)]';for(const path of ['components/navigation/search-mega-menu.tsx'])assert.ok(read(path).includes(shadow));assert.ok(read('components/layout/header.tsx').includes('bg-black/40 backdrop-blur-sm'));});

test('public wordmark uses uploaded mark with Reem Kufi Ink type',()=>{const m=read('components/layout/masthead.tsx');assert.match(m,/CT-Masthead-Blue-Mark.png/);assert.match(m,/CLEAR TALKS NEWS/);assert.match(read('app/layout.tsx'),/Reem_Kufi_Ink\(/);});

test('full-width masthead divider and matching command submit button',()=>{const h=read('components/layout/header.tsx'),a=read('components/navigation/account-button.tsx');assert.match(h,/!compact&&<div[^>]*data-masthead-divider/);assert.ok(h.includes('hidden ct-content-rule lg:block'));assert.ok(!h.includes('bg-[#0567F3]'));assert.ok(read('components/navigation/search-mega-menu.tsx').includes('bg-[#0567F3]'));assert.ok(a.includes('rounded-[7px] bg-[#0008D5]'));});

test('guest sign-in has a crisp black shadow and increased vertical padding',()=>{const a=read('components/navigation/account-button.tsx');const guest=a.slice(a.indexOf('if (!user)'),a.indexOf('const ownAvatar'));assert.ok(guest.includes('shadow-[2px_2px_0_#000]'));assert.ok(guest.includes('py-[5px]'));});

test('search command submit shares the solid black sign-in shadow',()=>{const s=read('components/navigation/search-mega-menu.tsx');const submit=s.slice(s.indexOf('type="submit"'));assert.ok(submit.includes('shadow-[2px_2px_0_#000]'));});

test('sign-in and search submit have identical modest corner radius and vertical padding',()=>{const a=read('components/navigation/account-button.tsx'),s=read('components/navigation/search-mega-menu.tsx');assert.ok(a.includes('rounded-[7px] bg-[#0008D5]'));assert.ok(s.includes('rounded-[7px]\n                  bg-[#0567F3]'));assert.ok(a.includes('py-[5px]'));assert.ok(s.slice(s.indexOf('type="submit"')).includes('py-[5px]'));});

test('More Top Stories uses brand heading and category kickers instead of bullets',()=>{const s=read('components/editorial/home/TopStoriesColumn.tsx');assert.ok(s.includes('rounded-[7px]'));assert.ok(s.includes('bg-[#0567F3]'));assert.ok(s.includes('shadow-[2px_2px_0_#000]'));assert.ok(s.includes('mb-2 flex items-center gap-2'));assert.ok(s.includes('getCategory(locale, source)'));assert.ok(!s.includes('mt-[0.42rem]'));});

test('front page lead columns have no vertical rules and More Top Stories spans its plain list',()=>{const grid=read('components/editorial/home/LeadNewsGrid.tsx'),top=read('components/editorial/home/TopStoriesColumn.tsx');assert.ok(!grid.includes('xl:border-r'));assert.ok(!grid.includes('xl:pr-6'));assert.ok(!top.includes('bg-surface-muted'));assert.ok(top.includes('flex w-full items-center gap-3'));assert.ok(top.includes('h-[3px] min-w-0 flex-1 bg-black'));assert.ok(top.includes('className="mt-2"'));});

test('front page columns and top stories typography have additional breathing room',()=>{const grid=read('components/editorial/home/LeadNewsGrid.tsx'),top=read('components/editorial/home/TopStoriesColumn.tsx');assert.ok(grid.includes('xl:gap-x-10'));assert.ok(top.includes('mt-8'));assert.ok(top.includes('mb-2 flex items-center gap-2'));assert.ok(top.includes('text-[15px]'));});

test('front page podcast has speech bubble silhouette and top story headlines match supporting headlines',()=>{const top=read('components/editorial/home/TopStoriesColumn.tsx'),p=read('components/editorial/home/HighlightsColumn.tsx');assert.match(top,/text-\[15px\]\s+font-medium/);assert.ok(p.includes('drop-shadow-[3px_3px_0_#000]'));assert.ok(p.includes('bg-primary/10'));assert.ok(p.includes('viewBox="0 0 52 30"'));});

test('homepage article previews have no experimental shadows',()=>{for(const p of ['components/editorial/home/LeadNewsGridShared.tsx','components/editorial/home-page.tsx','components/editorial/home/AcrossTheIslands.tsx'])assert.ok(!read(p).includes('shadow-[2px_2px_0_#000]'));});

test('compact lead story and clean white backdrop',()=>{const lead=read('components/editorial/home/LeadStoryColumn.tsx'),grid=read('components/editorial/home/LeadNewsGrid.tsx');assert.ok(!lead.includes('getCategory'));assert.ok(lead.includes('aspect-[2/1]'));assert.ok(lead.includes('xl:text-[30px]'));assert.ok(!grid.includes('maskImage'));});

test('homepage category tags and article separators use shared editorial styles',()=>{const css=read('app/globals.css');assert.ok(css.includes('.ct-category-tag'));assert.ok(css.includes('.ct-content-rule'));assert.ok(css.includes('linear-gradient(90deg,rgba(0,0,0,.12) 0%'));assert.ok(read('components/editorial/home/TopStoriesColumn.tsx').includes('ct-fade-bottom'));assert.ok(read('components/editorial/home/LatestNewsRail.tsx').includes('ct-fade-list'));});

test('More Top Stories uses a blue dash, black uppercase kicker and at most five list articles',()=>{const top=read('components/editorial/home/TopStoriesColumn.tsx');assert.ok(top.includes('h-[3px] w-3 shrink-0 rounded-full bg-[#0567F3]'));assert.ok(top.includes('uppercase tracking-[0.08em] text-black'));assert.ok(top.includes('.slice(0, 5)'));assert.ok(!top.includes('ct-category-tag'));});

test('lead image without category overlay and one-sided fading separators',()=>{const lead=read('components/editorial/home/LeadStoryColumn.tsx'),grid=read('components/editorial/home/LeadNewsGrid.tsx'),top=read('components/editorial/home/TopStoriesColumn.tsx');assert.ok(!lead.includes('absolute left-3 top-3'));assert.match(lead,/mt-4\s+font-headline/);assert.ok(!grid.includes('ct-home-section'));assert.ok(top.includes('font-black uppercase'));});

test('unified command panel includes navigation and footer; top stories can fill empty slots',()=>{const search=read('components/navigation/search-mega-menu.tsx'),grid=read('components/editorial/home/LeadNewsGrid.tsx');assert.ok(search.includes('<CommandNavigation'));assert.ok(search.includes('<CommandFooter'));assert.ok(grid.includes('fallbackStories'));assert.ok(grid.includes('topList.length>=5'));});

test('command panel has a pinned footer and no redundant browse or bottom results link',()=>{const s=read('components/navigation/search-mega-menu.tsx');assert.ok(!s.includes('BROWSE_LINKS'));assert.ok(!s.includes('View all search results'));assert.ok(s.includes('View all'));assert.ok(s.includes('min-h-0 flex-1 overflow-y-auto'));assert.ok(s.includes('shrink-0 bg-white border-t'));assert.ok(s.includes('window.location.href'));});
test('live suggestions reuse public media enrichment',()=>{const s=read('lib/services/search.ts');assert.ok(s.slice(s.indexOf('export async function searchPublishedStorySuggestions')).includes('return enrichSearchResults'));});
