import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {parseDailyUsage} from '../lib/permissions/dashboard-history-contract.ts';
const f=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
test('daily history distinguishes missing and genuine zero and rejects malformed samples',()=>{
 const points=[{day:'2026-11-28',value:null},{day:'2026-11-29',value:0}];
 assert.deepEqual(parseDailyUsage(points),points);
 for(const value of [null,[{day:'2026-02-30',value:5}],[{day:'2026-11-29',value:-1}],[{day:'2026-11-29',value:1.5}],[{day:'2026-11-29',value:'1'}],[{day:'2026-11-29',value:0},{day:'2026-11-28',value:2}],[{day:'2026-11-29',value:0,actor:'private'}]])assert.equal(parseDailyUsage(value),null);
});
test('staged acquisition and daily reservations have verified owner-only gates and no writes',()=>{
 const sql=f('supabase/staged/ct21_dashboard_history.sql');
 assert.match(sql,/staff_invite_verified_identity\(actor\)/);
 assert.match(sql,/m\.expires_at is null and mr\.expires_at is null and p\.role_key='owner'/);
 assert.match(sql,/perform newsroom_private\.read_translation_budget\(\)/);
 assert.match(sql,/count\(distinct n\.account_id\) filter\(where n\.confirmed_at/);
 assert.match(sql,/revoke all on function newsroom_private\.read_translation_daily_usage\(\),public\.staff_read_translation_daily_usage\(\) from public,anon,authenticated,service_role/);
 assert.doesNotMatch(sql,/\b(insert into|delete from|update newsroom_private)\b/i);
});
test('viewport layout does not depend on unsupported Tailwind dvh and utility rail cannot scroll',()=>{
 const css=f('app/globals.css'),shell=f('components/editorial/newsroom-shell.tsx'),sidebar=f('components/editorial/newsroom-sidebar.tsx');
 assert.match(css,/\.ct-newsroom-shell \{ position: fixed; inset: 0; width: 100%; height: 100vh; height: 100dvh;/);
 assert.match(css,/\.ct-newsroom-utility \{[^}]*overflow: hidden/);
 assert.match(shell,/ct-newsroom-main.*overflow-auto/);
 assert.doesNotMatch(shell,/\bh-dvh\b/);
 assert.match(sidebar,/quickLinks\.items\.slice\(0,3\)/);
});
