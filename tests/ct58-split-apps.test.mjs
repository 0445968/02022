import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {selectedPaths,validateOwnership} from '../scripts/ct58-split-apps.mjs';
const root=new URL('../',import.meta.url);
const manifest=JSON.parse(readFileSync(new URL('apps/route-ownership.json',root),'utf8'));
const tracked=execFileSync('git',['ls-files','-z','--cached'],{cwd:root}).toString().split('\0').filter(Boolean);
test('all application files classified exactly once, new routes require explicit ownership',()=>{
 assert.equal(validateOwnership(manifest,tracked),manifest);
 assert.throws(()=>validateOwnership(manifest,[...tracked,'app/api/unreviewed/route.ts']));
 assert.throws(()=>validateOwnership({...manifest,web:[...manifest.web,manifest.shared[0]]},tracked));
 assert.throws(()=>validateOwnership({...manifest,web:[...manifest.web,'app/../.env']},tracked));
});
test('public surface excludes editorial mutation endpoints, newsroom excludes reader mutations',()=>{
 const web=selectedPaths('web',manifest,tracked),news=selectedPaths('newsroom',manifest,tracked);
 assert.ok(web.includes('app/[locale]/article/[slug]/page.tsx'));
 assert.ok(web.includes('app/account/security/page.tsx'));
 assert.ok(web.includes('app/api/stories/[id]/comments/route.ts'));
 assert.ok(!web.some(p=>p.startsWith('app/newsroom/')||p.startsWith('app/api/newsroom/')||p.startsWith('app/api/media/')||p==='app/api/stories/[id]/route.ts'));
 assert.ok(news.includes('app/newsroom/(shell)/stories/[id]/edit/page.tsx'));
 assert.ok(news.includes('app/api/newsroom/team/invitations/route.ts'));
 assert.ok(news.includes('app/[locale]/staff-invite/page.tsx'));
 assert.ok(!news.includes('app/api/stories/[id]/comments/route.ts'));
 assert.ok(!news.includes('app/account/page.tsx'));
 for(const paths of [web,news]){
  assert.ok(paths.includes('app/[locale]/(auth)/auth/sign-in/page.tsx'));
  assert.ok(paths.includes('app/api/account/auth-callback/route.ts'));
  assert.ok(!paths.some(p=>p.startsWith('.env')||p.startsWith('.github/')||p.startsWith('supabase/')));
 }
 assert.throws(()=>selectedPaths('other',manifest,tracked));
});