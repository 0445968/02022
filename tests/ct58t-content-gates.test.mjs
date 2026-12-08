import test from 'node:test';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';
const f=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
test('independent render access reads overlap while data remains gated',()=>{
 const s=f('app/newsroom/(shell)/stories/page.tsx');assert.match(s,/Promise.all\(\[\s*getCurrentUser\(\),scoped\?readWorkspaceOnboarding\(\):Promise.resolve\(null\),requireWorkspacePage\('viewStories'\)/);
 assert.ok(s.indexOf("requireWorkspacePage('viewStories')")<s.indexOf('listStories({'));
 const d=f('app/newsroom/(shell)/page.tsx');assert.match(d,/getCurrentUser\(\),scopedNewsroomEnabled\(\)\?getWorkspaceAccess\(\)/);assert.ok(d.indexOf('if(access&&!access.allowed)redirect')<d.indexOf('const ownerDataRequest='));
 const l=f('app/newsroom/(shell)/layout.tsx');assert.ok(l.indexOf('if (!user)')<l.indexOf('return (\n    <NewsroomShell'));
 assert.match(l,/if\(scoped\?!scoped.allowed:/);
});
test('review timing clocks do not determine UI output and cache remains preview gated',()=>{
 for(const p of ['app/newsroom/(shell)/layout.tsx','app/newsroom/(shell)/page.tsx','app/newsroom/(shell)/stories/page.tsx'])assert.doesNotMatch(f(p),/performance\.now\(\)/);
 assert.match(f('next.config.js'),/VERCEL_ENV === 'preview'/);
 assert.match(f('next.config.js'),/staleTimes:\{dynamic:0,static:120\}/);
});