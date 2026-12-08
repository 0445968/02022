import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {READER_AVATAR_PRESETS,isReaderAvatarPreset,readerAvatarPresetPath,safeReaderAvatarPresetPath} from '../lib/permissions/reader-avatar-presets.ts';
const f=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
test('fourteen exact allowlisted local assets with valid PNG signature',()=>{
 assert.equal(READER_AVATAR_PRESETS.length,14);
 assert.equal(new Set(READER_AVATAR_PRESETS.map(p=>p.id)).size,14);
 for(const preset of READER_AVATAR_PRESETS){const path=readerAvatarPresetPath(preset.id);assert.equal(safeReaderAvatarPresetPath(path),path);const bytes=readFileSync(new URL('../public'+path,import.meta.url));assert.equal(bytes.subarray(0,8).toString('hex'),'89504e470d0a1a0a');assert.equal(bytes.readUInt32BE(16),48);assert.equal(bytes.readUInt32BE(20),48);}
 for(const v of ['https://example.com/avatar.png','../mango','/avatars/reader-mango.png?x=1','constructor']){assert.equal(isReaderAvatarPreset(v),false);assert.equal(safeReaderAvatarPresetPath(v),null);}
});
test('staged moderation SQL keeps pending and rejected image data out of the public route',()=>{
 const sql=f('supabase/migrations/20261206063000_ct40_reader_avatars.sql');
 assert.match(sql,/status='approved' and p.image='\/api\/reader-avatar\/'/);
 assert.match(sql,/account=actor/);assert.match(sql,/has_staff_permission\('comment.moderate'\)/);assert.match(sql,/enable row level security/);
 assert.match(sql,/status='rejected',payload=null/);assert.match(sql,/status='superseded',payload=null/);
 assert.match(sql,/revoke all on newsroom_private.reader_avatar_requests/);
 for(const p of READER_AVATAR_PRESETS)assert.ok(sql.includes("'"+p.id+"'"));
 assert.match(f('app/api/reader-avatar/[id]/route.ts'),/nosniff/);
 assert.match(f('components/forms/sign-up-form.tsx'),/reader_avatar_preset:avatar/);
});
