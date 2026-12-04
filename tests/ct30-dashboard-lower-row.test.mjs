import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const f=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
test('lower dashboard row has own authored list, half-width storage and usage, calendar',()=>{
 const w=f('components/editorial/dashboard/DashboardDesignWidgets.tsx'),s=f('components/editorial/dashboard/MyStories.tsx'),c=f('components/editorial/dashboard/DashboardCalendar.tsx');
 assert.match(w,/<MyStories/);assert.match(w,/data-dashboard-split/);assert.match(w,/<DashboardCalendar/);assert.doesNotMatch(w,/readReviewInbox/);
 assert.match(s,/personal:true,authorId:user.id/);assert.match(s,/resolveStoryStaffPermissionsOnServer/);assert.match(c,/canEnterEditorialCalendar/);assert.match(c,/!personal\|\|i.mine/);
});
test('calendar uses Bogotá civil month and accessible day selection',()=>{
 const s=f('components/editorial/dashboard/DashboardCalendarView.tsx');
 assert.match(s,/monthCells\(month\)/);assert.match(s,/aria-pressed=\{day===selected\}/);assert.match(s,/America\/Bogota/);
});
