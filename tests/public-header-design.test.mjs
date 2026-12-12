import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
test('centered masthead and mutually exclusive full width header panels',()=>{
 const h=read('components/layout/header.tsx');
 assert.match(h,/grid-cols-\[minmax\(0,1fr\)_auto_minmax\(0,1fr\)\]/);
 assert.doesNotMatch(h,/CalendarDays|editionDate|Search news'}/);
 assert.match(h,/kind:'search'\|'more'/);
 assert.match(h,/searchOpen=activePanel==='search'/);
 assert.match(h,/moreOpen=activePanel==='more'/);
 assert.match(h,/SearchMegaMenu open=\{searchOpen\}/);
 assert.match(read('components/navigation/search-mega-menu.tsx'),/top-full/);
});
test('all primary categories are visible and mega-menu links are grouped',()=>{
 const d=read('components/navigation/desktop-nav.tsx');
 assert.match(d,/PRIMARY_KEYS=.*'colombia','world','opinion'/);
 assert.match(d,/flex-wrap items-center justify-center/);
 assert.match(d,/rounded-full/);
 assert.match(d,/absolute inset-x-0 top-full/);
 assert.match(d,/grid-cols-2 gap-x-5/);
 assert.match(d,/event.key==='Escape'/);
 assert.match(read('lib/navigation/nav-config.ts'),/key: 'opinion'.*\/category\/opinion/);
});
test('header avatar uses approved reader image or supplied default, not text',()=>{
 const a=read('components/navigation/account-button.tsx');
 assert.match(a,/safeAvatar\(user.profile\?\.image\)\?\?DEFAULT_READER_AVATAR/);
 assert.match(a,/<Image src=\{avatar\}/);
 assert.doesNotMatch(a,/const initials|hidden max-w-\[80px\]/);
 assert.doesNotMatch(read('components/navigation/language-switcher.tsx'),/border border-border/);
});
