import test from 'node:test';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';
import {parseOwnerEditorialCommand,parseOwnerEditorialControls} from '../lib/permissions/owner-editorial-controls.ts';
test('owner controls only accept two workflow settings and current revision, no provider or role mutations',()=>{
 const c={expectedRevision:0,editorialEnabled:true,pollBypassEnabled:false,reason:'Enable audited own workflow'};
 assert.deepEqual(parseOwnerEditorialCommand(c),c);for(const patch of [{actor:'forged'},{publicEnabled:true},{role:'owner'},{expectedRevision:-1},{reason:'short'}])assert.throws(()=>parseOwnerEditorialCommand({...c,...patch}));
 assert.deepEqual(parseOwnerEditorialControls({revision:0,editorialEnabled:false,pollBypassEnabled:false}),{revision:0,editorialEnabled:false,pollBypassEnabled:false});
 const s=readFileSync(new URL('../supabase/staged/ct18_poll_review_tools.sql',import.meta.url),'utf8');assert.match(s,/owner_editorial_controls_allowed/);assert.match(s,/p\.role_key='owner'/);assert.match(s,/owner_editorial_control_events enable row level security/);assert.doesNotMatch(s,/update newsroom_private\.poll_settings set public_enabled/);
});
