import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
test('private approval flow is activated only by approved origin configuration',()=>{
 const src=read('app/api/media/drafts/[id]/approve/route.ts');
 assert.match(src,/CT_PRIVATE_PUBLIC_MEDIA_DELIVERY_ENABLED/);
 assert.match(src,/CT_PRIVATE_MEDIA_BUCKET/);
 assert.match(src,/destinationBucket=privateDelivery\?'media-origin':'media'/);
 assert.match(src,/destinationBucket\}/);
 assert.match(src,/from\(destinationBucket\)\.download\(destPath\)/);
 assert.match(src,/source_sha256/);
 assert.match(src,/destination_integrity_failed/);
 assert.match(src,/publicUrl:privateDelivery\?\x60\/api\/public-media\//);
});
test('no legacy public direct upload after private cutover',()=>{
 const src=read('app/api/media/upload/route.ts');
 assert.match(src,/privateDraftMediaEnabled\(\) \|\| process\.env\.CT_PRIVATE_PUBLIC_MEDIA_DELIVERY_ENABLED==='true'/);
});
test('schema remains closed to anonymous base-media and legacy exception list is not reproduced',()=>{
 const sql=read('supabase/staged/ct_clean_slate_media_security.sql');
 assert.match(sql,/security_invoker=true/);
 assert.match(sql,/media_delivery_is_current/);
 assert.match(sql,/bucket_id='media-origin'/);
 assert.match(sql,/security_barrier=true/);
 assert.match(sql,/CREATE POLICY ct_media_origin_staff_read/);
 assert.match(sql,/CREATE POLICY ct_media_origin_staff_insert/);
 assert.doesNotMatch(sql,/GRANT\s+SELECT\s+ON\s+public\.media_assets\s+TO\s+anon/i);
 assert.doesNotMatch(sql,/2026-12-12T17:12:24/);
});
test('destructive reset is explicitly gated and preserves owner/profile tables',()=>{
 const sql=read('supabase/staged/ct_clean_slate_editorial_reset.sql');
 assert.match(sql,/ct\.clean_slate_reset_authorized/);
 assert.match(sql,/ct\.clean_slate_backup_sha256/);
 assert.match(sql,/current_user<>'postgres'/);
 assert.match(sql,/EXISTS \(SELECT 1 FROM storage\.objects/);
 assert.equal(sql.split("coalesce(current_setting('ct.clean_slate_backup_sha256',true),'') !~").length-1,2);
 const executable=sql.replace(/^\s*--.*$/gm,'');
 assert.doesNotMatch(executable,/\bTRUNCATE\b|\bDROP TABLE\b|DELETE FROM auth\.users|DELETE FROM public\.editorial_profiles/i);
 assert.match(sql,/information_schema/);
});

test('published-story taxonomy guards are suspended narrowly and restored transactionally',()=>{
 const sql=read('supabase/staged/ct_clean_slate_editorial_reset.sql');
 assert.match(sql,/ALTER TABLE public\.story_categories DISABLE TRIGGER ct06c_guard_live_category/);
 assert.match(sql,/ALTER TABLE public\.story_tags DISABLE TRIGGER ct06c_guard_live_tag/);
 assert.match(sql,/ALTER TABLE public\.story_categories ENABLE TRIGGER ct06c_guard_live_category/);
 assert.match(sql,/ALTER TABLE public\.story_tags ENABLE TRIGGER ct06c_guard_live_tag/);
 assert.match(sql,/Reset preflight denied/);
 assert.doesNotMatch(sql,/session_replication_role|DISABLE TRIGGER ALL/i);
});

test('clean slate clears story IDs from saved homepage selections while keeping arrangement',()=>{
 const sql=read('supabase/staged/ct_clean_slate_editorial_reset.sql');
 assert.match(sql,/UPDATE public\.homepage_layout_drafts SET selections='\[\]'::jsonb/);
 assert.match(sql,/UPDATE newsroom_private\.homepage_versions SET selections='\[\]'::jsonb/);
 assert.doesNotMatch(sql,/DELETE FROM newsroom_private\.homepage_arrangement|DELETE FROM newsroom_private\.homepage_visibility/i);
});
