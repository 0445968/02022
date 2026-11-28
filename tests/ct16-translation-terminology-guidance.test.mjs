import test from 'node:test';import assert from 'node:assert/strict';
import {parseTerminologyGuidance} from '../lib/permissions/translation-terminology-guidance.ts';
const sourceFingerprint='a'.repeat(64),entry={term:'parking lot',preferred:'parqueadero',kind:'preferred',note:'Colombian editorial usage'},state={revision:2,sourceFingerprint,entries:[entry],truncated:false};
test('scoped glossary rejects stale source and unexpected private metadata',()=>{
 assert.deepEqual(parseTerminologyGuidance(state,sourceFingerprint),state);
 for(const raw of [{...state,actor:'unknown'},{...state,sourceFingerprint:'b'.repeat(64)},{...state,entries:[entry,entry]},{...state,truncated:true},{...state,revision:-1},{...state,entries:[{...entry,kind:'protected'}]}])assert.throws(()=>parseTerminologyGuidance(raw,sourceFingerprint));
});
