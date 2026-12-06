import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const f=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
test('Solar defaults to a continuous two-unit outline with a stronger compact navigation weight',()=>{
 const source=f('components/icons/solar-icons.tsx');
 assert.match(source,/strokeWidth=2,/);
 assert.match(source,/strokeLinecap="round" strokeLinejoin="round" strokeDasharray="none"/);
 assert.match(source,/body\.replace\(\/stroke-width=/);
 assert.match(f('components/editorial/newsroom-sidebar.tsx'),/<Icon className="h-4 w-4 shrink-0" strokeWidth=\{2\.25\}/);
 const glyphs=source.split('\n').filter(line=>line.startsWith('export const ')&&line.includes('=solar(')).map(line=>JSON.parse(line.slice(line.indexOf('solar(')+6,-2)));
 assert.equal(glyphs.length,82);
 for(const glyph of glyphs){assert.match(glyph.name,/-linear$/);assert.match(glyph.body,/stroke-width="1\.5"/);assert.doesNotMatch(glyph.body,/stroke-dasharray/);}
});
