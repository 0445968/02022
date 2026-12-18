import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {initialOriginalPublicationDate,originalPublicationDateInput,changeOriginalPublicationDate,originalPublicationDateProblem} from '../lib/permissions/original-publication-date.ts';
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

const now=Date.parse('2026-12-17T23:00:00Z');
test('draft and revision accept stored PostgREST timestamps and offsets without conversion',()=>{
 for(const value of ['2001-02-03','2001-02-03T12:00:00Z','2001-02-03T12:00:00+00:00','2001-02-03T12:34:56.789123-05:00','2001-02-03T23:30:00-05:00','2000-02-29T00:00:00.123456+14:00'])assert.equal(originalPublicationDateProblem(value,now),null,value);
});
test('strict date validation rejects invalid calendar dates, offsets, times and ambiguous timestamps',()=>{
 for(const value of ['2025-02-29','1900-02-29','2001-02-30T12:00:00+00:00','2001-13-01','0000-01-01','2001-02-03T24:00:00Z','2001-02-03T23:60:00Z','2001-02-03T00:00:60Z','2001-02-03T12:00:00+14:01','2001-02-03T12:00:00-15:00','2001-02-03T12:00:00+00:60','2001-02-03T12:00:00','2001-02-03T12:00:00.1234567Z','2001-02-03 12:00:00','',1,{},null])assert.equal(originalPublicationDateProblem(value,now),'invalid',String(value));
});
test('future check uses the exact instant across offsets and submillisecond precision',()=>{
 assert.equal(originalPublicationDateProblem('2026-12-18T01:00:00+02:00',now),null);
 assert.equal(originalPublicationDateProblem('2026-12-17T20:00:00-04:00',now),'future');
 assert.equal(originalPublicationDateProblem('2026-12-17T23:00:00.000001Z',now),'future');
 assert.equal(originalPublicationDateProblem('2026-12-17T23:00:00.000000Z',now),null);
 assert.equal(originalPublicationDateProblem('2026-12-18',now),'future');
});
test('both modern owner APIs share strict original publication validation',()=>{
 for(const name of ['route.ts','revision/route.ts']){const s=readFileSync(new URL('../app/api/stories/[id]/'+name,import.meta.url),'utf8');assert.match(s,/originalPublicationDateProblem\(body.originallyPublishedAt\)/);}
});
