import test from 'node:test';import assert from 'node:assert/strict';
import {parseWorkerConnection,checkedWorkerParameters} from '../lib/permissions/translation-worker-connection.ts';
import {translationWorkerStatements} from '../lib/permissions/translation-worker-contract.ts';
const ref='abcdefghijklmnopqrst',project='https://'+ref+'.supabase.co',ca='-----BEGIN CERTIFICATE-----\nsynthetic\n-----END CERTIFICATE-----',password='synthetic_only_password_123456789';
const direct='postgresql://ct_translation_worker_login:'+password+'@db.'+ref+'.supabase.co:5432/postgres';
test('only isolated login, matching Supabase project and verified TLS are accepted',()=>{
 const c=parseWorkerConnection(direct,project,ca);assert.equal(c.ssl.rejectUnauthorized,true);assert.equal(c.ssl.servername,'db.'+ref+'.supabase.co');assert.equal(c.user,'ct_translation_worker_login');
 const pool='postgresql://ct_translation_worker_login.'+ref+':'+password+'@aws-0-us-east-1.pooler.supabase.com:6543/postgres';
 assert.equal(parseWorkerConnection(pool,project,ca).port,6543);
 for(const raw of [direct.replace('ct_translation_worker_login','postgres'),direct+'?sslmode=disable',direct.replace(ref,'zzzzzzzzzzzzzzzzzzzz'),direct.replace(':5432',':1234'),direct.replace('db.'+ref+'.supabase.co','localhost'),pool.replace(ref,'zzzzzzzzzzzzzzzzzzzz')])assert.throws(()=>parseWorkerConnection(raw,project,ca));
 assert.throws(()=>parseWorkerConnection(direct,project,''));assert.throws(()=>parseWorkerConnection(direct,'http://'+ref+'.supabase.co',ca));
});
test('fixed parameterized statements only',()=>{assert.deepEqual(checkedWorkerParameters(translationWorkerStatements[0],['a','draft','b','c']),['a','draft','b','c']);assert.throws(()=>checkedWorkerParameters('select * from auth.users',[]));assert.throws(()=>checkedWorkerParameters(translationWorkerStatements[0],['a','draft','b',{}]));});
