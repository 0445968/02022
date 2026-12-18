import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {initialOriginalPublicationDate,originalPublicationDateInput,changeOriginalPublicationDate} from '../lib/permissions/original-publication-date.ts';
const exact='2001-02-03T12:34:56.789-05:00';
test('loading an archive preserves its exact original timestamp including time and offset',()=>{
 assert.equal(initialOriginalPublicationDate(exact),exact);
 assert.equal(initialOriginalPublicationDate(null),'');
 assert.equal(originalPublicationDateInput(exact),'2001-02-03');
});
test('date-only input is display only; choosing the existing date retains exact source provenance',()=>{
 assert.equal(changeOriginalPublicationDate(exact,'2001-02-03'),exact);
 assert.equal(changeOriginalPublicationDate(exact,'2001-02-04'),'2001-02-04');
 assert.equal(changeOriginalPublicationDate(exact,''),'');
 assert.equal(changeOriginalPublicationDate('','2001-02-03'),'2001-02-03');
});
test('story and revision hydration use provenance-preserving value instead of date truncation',()=>{
 const file=name=>readFileSync(new URL('../components/editorial/story-editor/'+name,import.meta.url),'utf8');
 assert.match(file('useStoryEditorState.ts'),/initialOriginalPublicationDate\(story.originallyPublishedAt\)/);
 assert.match(file('useStoryRevision.ts'),/initialOriginalPublicationDate\(nextRevision.originallyPublishedAt\)/);
 assert.match(file('StorySettingsPanel.tsx'),/changeOriginalPublicationDate\(originallyPublishedAt,value\)/);
 assert.match(file('StorySettingsPanel.tsx'),/originalPublicationDateInput\(originallyPublishedAt\)/);
});
