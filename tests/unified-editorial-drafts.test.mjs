import test from 'node:test';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';
import {unifiedRecordingPublicationEnabled,unifiedStructuredPublicationEnabled,unifiedEditorialDraftsEnabled,editorialWriteProblem} from '../lib/permissions/unified-editorial-gate.ts';
import {presetFor,withEditorialSpec,editorialPublicationReady,bodyHasEditorialContent,changeEditorialFormat} from '../lib/permissions/editorial-formats.ts';
const doc={type:'doc',content:[{type:'paragraph'}]},video=withEditorialSpec(doc,presetFor('video_story')),written=withEditorialSpec(doc,presetFor('news_report'));
const env={CT_UNIFIED_EDITORIAL_DRAFTS_ENABLED:'true',CT_STORY_TYPES_ENABLED:'true',CT_STAFF_ACCESS_V2_ENABLED:'true'};
test('draft access rejects incomplete production configuration',()=>{assert.equal(unifiedEditorialDraftsEnabled(env),true);for(const extra of [{VERCEL_ENV:'production'},{VERCEL_TARGET_ENV:'production'},{PCR_MODERN_PRODUCTION_APPROVED:'true'},{CT_STAFF_ACCESS_V2_ENABLED:'false'}])assert.equal(unifiedEditorialDraftsEnabled({...env,...extra}),false);assert.equal(unifiedEditorialDraftsEnabled({}),false);});
test('new metadata is draft gated, invalid combinations rejected, compact media cannot publish',()=>{assert.equal(editorialWriteProblem(doc,'published',false),null);assert.equal(editorialWriteProblem(video,'draft',true),null);assert.ok(editorialWriteProblem(video,'draft',false));for(const status of ['published','scheduled'])assert.ok(editorialWriteProblem(video,status,true));assert.ok(editorialWriteProblem({type:'doc',attrs:{editorial:{version:1,format:'video',treatment:'vertical'}}},'draft',true));assert.equal(editorialWriteProblem(written,'published',true),null);assert.equal(editorialPublicationReady(video),false);});
test('format change preserves valid choices and compact body is not destructive',()=>{const spec=presetFor('interview','video');assert.equal(changeEditorialFormat(spec,'interview','video'),spec);assert.equal(changeEditorialFormat(spec,'interview','short').treatment,'vertical');assert.equal(bodyHasEditorialContent(doc),false);assert.equal(bodyHasEditorialContent({type:'doc',content:[{type:'paragraph',content:[{type:'text',text:'Draft'}]}]}),true);});
test('staged database guard independently blocks unfinished publication',()=>{const sql=readFileSync(new URL('../supabase/staged/unified_editorial_spec.sql',import.meta.url),'utf8');assert.match(sql,/unified_editorial_draft_only_check/);assert.match(sql,/status::text not in \('published','scheduled'\)/);});

test('production draft opt-in never opens recording or structured publishing',()=>{
 const prod={...env,VERCEL_ENV:'production',PCR_MODERN_PRODUCTION_APPROVED:'true',CT_PCR_OWNER_EDITORIAL_PUBLICATION_ENABLED:'true',CT_PRIVATE_PUBLIC_MEDIA_DELIVERY_ENABLED:'true',CT_PRIVATE_MEDIA_BUCKET:'media-origin',CT_MEDIA_PRIVATE_DRAFTS_ENABLED:'true',DEV_AUTH_BYPASS:'false',CT_OWNER_LAUNCH_MODE:'false'};
 assert.equal(unifiedEditorialDraftsEnabled(prod),true);
 for(const key of Object.keys(prod))assert.equal(unifiedEditorialDraftsEnabled({...prod,[key]:undefined}),false,key);
 assert.equal(unifiedEditorialDraftsEnabled({...prod,VERCEL_TARGET_ENV:'preview'}),false);
 assert.equal(unifiedRecordingPublicationEnabled({...prod,CT_UNIFIED_RECORDING_PUBLICATION_ENABLED:'true'}),false);
 assert.equal(unifiedStructuredPublicationEnabled({...prod,CT_UNIFIED_STRUCTURED_PUBLICATION_ENABLED:'true'}),false);
 const approved={...prod,CT_UNIFIED_OWNER_RELEASE_ENABLED:'true',CT_UNIFIED_RECORDING_PUBLICATION_ENABLED:'true'};
 assert.equal(unifiedRecordingPublicationEnabled(approved),true);
 assert.equal(unifiedStructuredPublicationEnabled(approved),false);
 assert.equal(unifiedStructuredPublicationEnabled({...approved,CT_UNIFIED_STRUCTURED_PUBLICATION_ENABLED:'true'}),true);
 assert.equal(unifiedRecordingPublicationEnabled({...approved,DEV_AUTH_BYPASS:'true'}),false);
});
