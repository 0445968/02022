import test from 'node:test';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';
const f=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
test('notifications are built from current authorized workflow reads, not unrestricted tables',()=>{
 const p=f('app/newsroom/(shell)/notifications/page.tsx');assert.ok(p.indexOf('if(!access.allowed)notFound()')<p.indexOf('await readReviewInbox(mode,0)'));
 for(const token of ["readWorkOverview('personal',null,true)","readPollWorkspace(0,true)","readCommentQueue('pending',null,'',0)","access.nav.includes('polls')","access.nav.includes('comments')","Partial preview"])assert.ok(p.includes(token),token);
 assert.doesNotMatch(p,/SERVICE_ROLE|\.from\(|\.insert\(|\.update\(/);
 assert.match(f('components/editorial/newsroom-top-bar.tsx'),/href="\/newsroom\/notifications"/);
 assert.match(f('components/editorial/polls/PollManager.tsx'),/p\.canApprove\?act\(p,'approve'/);
});
