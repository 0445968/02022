import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {usagePeriod} from '../lib/permissions/azure-history-period.ts';
import {dashboardDemoHistory} from '../lib/permissions/dashboard-review-demo.ts';
const f=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
test('weekly and monthly history cross calendar boundaries correctly',()=>{
 assert.deepEqual(usagePeriod('2026-12-05','weekly',0),['2026-11-29','2026-11-30','2026-12-01','2026-12-02','2026-12-03','2026-12-04','2026-12-05']);
 assert.equal(usagePeriod('2026-12-05','weekly',1).at(-1),'2026-11-28');
 assert.equal(usagePeriod('2026-12-05','monthly',1).length,30);
 assert.equal(usagePeriod('2026-03-01','monthly',1).length,28);
 assert.equal(usagePeriod('2026-12-05','monthly',3)[0],'2026-09-01');
 assert.throws(()=>usagePeriod('2026-12-05','monthly',4));
 assert.equal(dashboardDemoHistory(new Date('2026-12-05T12:00:00Z')).filter(p=>p.day.startsWith('2026-12')).reduce((n,p)=>n+p.value,0),310000);
});
test('actions respect existing full editor and published status gates',()=>{
 const s=f('components/editorial/dashboard/MyStories.tsx'),m=f('components/editorial/dashboard/MyStoryActions.tsx');
 assert.match(s,/access.allowed&&access.fullEditor&&editorKeys.every\(key=>grants.get\(story.id\)\?\.has\(key\)\)/);assert.match(s,/story.status==='published'&&story.publishedAt/);assert.match(m,/editHref&&/);assert.match(m,/liveHref&&/);assert.match(m,/createPortal/);
});
test('historical projection is staged, owner-authorized and read only',()=>{
 const sql=f('supabase/staged/ct33_translation_dashboard_history.sql'),c=f('components/editorial/dashboard/AzureUsageChart.tsx');
 assert.match(sql,/perform newsroom_private\.read_translation_budget\(\)/);assert.match(sql,/revoke all on function/);assert.doesNotMatch(sql,/\b(insert into|delete from|update newsroom_private)\b/i);
 assert.match(c,/h-\[78px\]/);assert.doesNotMatch(c,/Recorded characters|Recorded total/);assert.match(c,/Previous week/);assert.match(c,/Previous month/);
});
