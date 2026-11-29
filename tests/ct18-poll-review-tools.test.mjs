import test from 'node:test';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';import ts from 'typescript';
const file=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const compile=s=>ts.transpileModule(s,{compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022}}).outputText;
const url=s=>'data:text/javascript;base64,'+Buffer.from(s).toString('base64');
const base=url(compile(file('lib/permissions/assigned-draft-contract.ts')));
const polls=url(compile(file('lib/permissions/polls-contract.ts')).replace("'./assigned-draft-contract'","'"+base+"'"));
const {parsePollBypass}=await import(url(compile(file('lib/permissions/poll-review-tools.ts')).replace("'./assigned-draft-contract'","'"+base+"'").replace("'./polls-contract'","'"+polls+"'")));
test('explicit bypass rejects forged reviewer, missing reason and stale-format versions',()=>{const cmd={action:'publish_without_review',id:'c1800000-0000-4000-8000-000000000001',version:1,reason:'Explicit audited exception'};assert.deepEqual(parsePollBypass(cmd),cmd);for(const patch of [{actor:cmd.id},{reviewer:cmd.id},{reason:'short'},{version:0},{version:1.5}])assert.throws(()=>parsePollBypass({...cmd,...patch}));});
