import test from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
const config=fileURLToPath(new URL('../next.config.js',import.meta.url));
const env=Object.fromEntries(Object.entries(process.env).filter(([k])=>!/^(VERCEL|CT_|PCR_|DEV_AUTH_BYPASS|NEXT_PUBLIC_SUPABASE_URL)/.test(k)));
const approved={VERCEL:'1',VERCEL_ENV:'production',PCR_PRODUCTION_BUILD_APPROVED:'true',NEXT_PUBLIC_SUPABASE_URL:'https://yqqzohrlhiitctwacdad.supabase.co',DEV_AUTH_BYPASS:'false',CT_OWNER_LAUNCH_MODE:'true'};
function load(overrides){return spawnSync(process.execPath,['-e','require(process.argv[1])',config],{env:{...env,...overrides},encoding:'utf8'});}
test('PCR local synthetic build remains available',()=>assert.equal(load({}).status,0));
test('PCR approved production build configuration is accepted',()=>assert.equal(load(approved).status,0));
for(const [label,override] of [
 ['preview',{VERCEL_ENV:'preview'}],
 ['unknown target',{VERCEL_ENV:''}],
 ['missing approval',{PCR_PRODUCTION_BUILD_APPROVED:''}],
 ['wrong database',{NEXT_PUBLIC_SUPABASE_URL:'https://mfyxyyclygeeklvbhawi.supabase.co'}],
 ['auth bypass',{DEV_AUTH_BYPASS:'true'}],
 ['missing owner mode',{CT_OWNER_LAUNCH_MODE:''}],
 ['advanced flags',{CT_STAFF_ACCESS_V2_ENABLED:'true'}],
]){
 test('PCR rejects '+label,()=>{const result=load({...approved,...override});assert.notEqual(result.status,0);assert.match(result.stderr,/PCR release:/);});
}
