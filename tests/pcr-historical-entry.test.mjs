import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const route=readFileSync(new URL('../app/api/stories/[id]/route.ts',import.meta.url),'utf8');
const settings=readFileSync(new URL('../components/editorial/story-editor/StorySettingsPanel.tsx',import.meta.url),'utf8');
test('historical initial publishing guard is limited to owner launch and precedes mutations',()=>{
 const gate=route.indexOf("if(process.env.CT_OWNER_LAUNCH_MODE==='true')");
 const guard=route.indexOf("Historical articles can be saved as drafts.");
 assert.ok(gate>=0&&guard>gate);
 assert.match(route,/\(body\.status==='published'\|\|body\.status==='scheduled'\)/);
 assert.match(route,/story\.originallyPublishedAt!=null\|\|body\.originallyPublishedAt!=null/);
 assert.ok(guard<route.indexOf('await updateStory('));
 assert.ok(guard<route.indexOf('await findOrCreateTag('));
});
test('editor exposes original date and describes temporary draft-only limitation',()=>{
 assert.match(settings,/setOriginallyPublishedAt/);
 assert.match(settings,/ownerLaunch && !reviewedPublication && hasOriginalPublication/);
 assert.match(settings,/You can save historical articles as drafts with their original date/);
 assert.match(settings,/Puedes guardar el artículo histórico como borrador/);
});
