import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const f=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
test('owner direct publication remounts into unpublished revision autosave',()=>{
 const editor=f('components/editorial/story-editor.tsx'),page=f('app/newsroom/(shell)/stories/[id]/edit/page.tsx'),workflow=f('components/editorial/story-editor/useStoryWorkflow.ts');
 assert.match(page,/key=\{story.id\+':'\+story.status\}/);
 assert.match(workflow,/const published=await changeStatus\('published',true\)/);
 assert.match(workflow,/if\(published\)window.location.reload\(\)/);
 assert.match(editor,/isPublishedStory\s*\? `\/api\/stories\/\$\{story.id\}\/revision`/);
});
test('launch scope rejects live copy writes and restricted access without weakening reviewed gates',()=>{
 const route=f('app/api/stories/[id]/route.ts'),revision=f('app/api/stories/[id]/revision/route.ts'),page=f('app/newsroom/(shell)/stories/[id]/edit/page.tsx');
 assert.match(route,/CT_OWNER_LAUNCH_MODE==='true'/);
 assert.match(route,/story.status==='published'&&!?\(body.workflowOnly===true/);
 assert.match(route,/body.status==='published'\)body.scheduledAt=null/);
 assert.match(route,/reviewedPublicationEnabled\(\)/);
 assert.match(revision,/body.accessLevel!=='public'/);
 assert.match(page,/reviewedPublication=\{reviewedPublicationEnabled\(\)\}/);
 assert.match(page,/assignmentHref=\{!ownerLaunch&&/);
});

test('revision load failure blocks editor before exposing live-copy state',()=>{
 const revision=f('components/editorial/story-editor/useStoryRevision.ts'),editor=f('components/editorial/story-editor.tsx'),header=f('components/editorial/story-editor/StoryEditorHeader.tsx');
 assert.match(revision,/setRevisionLoadError\(message\)/);
 assert.match(editor,/if\(revision.revisionLoadError\)/);
 assert.ok(editor.indexOf('if(revision.revisionLoadError)')<editor.indexOf('<StoryEditorHeader'));
 assert.match(header,/aria-label=\{publishUpdateLabel\}/);
});
