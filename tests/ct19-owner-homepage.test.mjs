import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const f=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
test('owner mode omits unavailable homepage controls without disabling versioned authorization',()=>{
 const page=f('app/newsroom/(shell)/page-editor/page.tsx'),client=f('components/editorial/page-editor/PageEditorClient.tsx'),editor=f('components/editorial/page-editor/PageEditor.tsx'),top=f('components/editorial/page-editor/PageEditorTopBar.tsx');
 assert.match(page,/!ownerLaunch&&pollPlacementsEnabled\(\)\?canEnterPolls\(\):Promise.resolve\(false\)/);assert.match(page,/pollPlacementHref=\{canPlacePoll\?/);
 assert.match(page,/await Promise.all\(\[getCurrentUser\(\),requireWorkspacePage\('fullHomepage'\)\]\)/);
 assert.match(client,/historyAvailable=\{!ownerLaunch\|\|!!versioned\}/);
 assert.match(editor,/historyAvailable=\{historyAvailable\}/);
 assert.match(top,/\{historyAvailable&&<button/);
});
test('legacy publication validates current public stories and keeps separate draft/publish permission',()=>{
 const service=f('lib/services/front-page.ts'),draft=f('app/api/front-page/layout-draft/route.ts'),publish=f('app/api/front-page/layout-publish/route.ts');
 const block=service.slice(service.indexOf('export async function publishHomepageLayout('),service.indexOf('export interface BreakingNewsItem'));
 assert.match(block,/CT_OWNER_LAUNCH_MODE==='true'/);
 assert.match(block,/\.eq\('status','published'\)\.eq\('access_level','public'\)\.lte\('published_at'/);
 assert.ok(block.indexOf('data?.length!==ids.length')<block.indexOf("rpc('publish_homepage_layout'"));
 assert.match(draft,/mayEditHomepage\(user\)/);
 assert.match(publish,/mayPublishHomepage\(user\)/);
 assert.match(publish,/homepageHistoryEnabled\(\)/);
});
