import test from 'node:test';import assert from 'node:assert/strict';
import {createWorkerQuery,bindVerifiedWorkerQuery} from '../lib/permissions/translation-worker-query.ts';
import {translationWorkerStatements} from '../lib/permissions/translation-worker-contract.ts';
const [load,revision,reserve,store]=translationWorkerStatements;
test('storage parameter is sent as text with a single server-side JSON parse',async()=>{
 const calls=[],copy=JSON.stringify({question:'¿Cuál opción?',options:['A','B']});
 const tx=Object.assign(async(strings)=>{calls.push(strings.join(''));return [];},{unsafe:async(sql,args)=>{calls.push([sql,args]);return sql===store?[{result:true}]:[{allowed:true}];}});
 const query=createWorkerQuery({begin:fn=>fn(tx)});
 assert.equal(await query(store,['request','actor','poll',copy]),true);
 assert.match(store,/\$4::text::jsonb/);
 assert.deepEqual(calls.at(-1),[store,['request','actor','poll',copy]]);
 await assert.rejects(query('select * from auth.users',[]));
});
test('fresh identity is checked before each database operation and rejects switched/revoked actors',async()=>{
 let current='actor',reads=0,queries=0;
 const query=bindVerifiedWorkerQuery(async()=>{queries++;return true;},'actor',async()=>{reads++;return current;});
 await query(load,['actor','poll','id','hash']);
 await query(revision,['actor','id','hash']);
 await query(reserve,['request','actor','poll','id','hash','version',10]);
 await query(store,['request','actor','poll','{}']);
 assert.equal(queries,4);assert.equal(reads,4);
 await assert.rejects(query(load,['other','poll','id','hash']));
 current=null;await assert.rejects(query(store,['request','actor','poll','{}']));
 assert.equal(queries,4);
});
