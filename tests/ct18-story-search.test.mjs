import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {normalizeStorySearch,storySearchParts,storySearchSnippet} from '../lib/permissions/story-search.ts';
test('search uses safe literal query and highlights actual substrings in bilingual text',()=>{
 assert.equal(normalizeStorySearch("  Bogotá%,(foo)  "),"Bogotá foo");
 assert.deepEqual(storySearchParts("Bogotá, BOGOTÁ y Cartagena","bogotá"),[{text:"Bogotá",match:true},{text:", ",match:false},{text:"BOGOTÁ",match:true},{text:" y Cartagena",match:false}]);
 assert.deepEqual(storySearchParts("<script>","script"),[{text:"<",match:false},{text:"script",match:true},{text:">",match:false}]);
 assert.equal(storySearchSnippet("a".repeat(80)+" community news "+"b".repeat(90),"community")?.includes("community"),true);
 assert.equal(storySearchSnippet("private text","other"),undefined);
});
test('story creation validates server-side classification and preserves flag-off compatibility',()=>{
 const file=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
 assert.match(file('app/api/stories/create/route.ts'),/body\.storyType!==undefined&&\(!storyTypesEnabled\(\)\|\|!isStoryType\(body\.storyType\)\)/);
 assert.match(file('lib/services/stories.ts'),/input\.storyType!==undefined\?\{story_type:input\.storyType\}:\{\}/);
 assert.match(file('components/forms/new-story-form.tsx'),/STORY_TYPES\.map/);
 assert.match(file('components/editorial/media-library/PrivateDraftMediaPanel.tsx'),/onDrop=/);
});
