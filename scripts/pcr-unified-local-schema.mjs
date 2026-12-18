/** Exact additive synthetic acceptance schema. No production repair SQL or scheduled jobs. */
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';

export const POST_CUTOVER = Object.freeze([
 '20261214000234_ct_video_shorts_management.sql',
 '20261214012123_ct_shorts_remove_confirmation_gate.sql',
 '20261214014927_ct_homepage_section_arrangement.sql',
 '20261215032427_ct_public_homepage_arrangement_reader.sql',
 '20261215034706_ct_shorts_display_position.sql',
 '20261215040244_ct_media_usage_and_short_provenance.sql',
 '20261215040506_ct_private_multimedia_intake.sql',
 '20261215040733_ct_editorial_video_drafts.sql',
 '20261215045109_ct_editorial_video_publication.sql',
 '20261215045133_ct_video_publication_lifecycle_guard.sql',
 '20261215045441_ct_homepage_videos_and_short_captions.sql',
 '20261215045729_ct_podcast_editorial_drafts.sql',
 '20261215180000_ct_podcast_publication.sql'
].map(name=>'supabase/migrations/'+name));
const STAGED = Object.freeze([
 'ct_podcast_distribution_controls',
 'ct_podcast_initial_scheduling',
 'ct_podcast_playback_analytics',
 'ct_multimedia_maintenance',
 'ct_podcast_show_distribution_metadata'
].map(name=>'supabase/staged/'+name+'.sql'));
export const CANDIDATE = Object.freeze([
 ['unified_editorial_spec','f1cdec7e53cf02e022a551e34357281fc8ed1df209b99e7c532aa40237063262'],
 ['unified_multimedia_library','1aeaff57b9d39f79e23d21fb72b9bc7cd9394982524d66e9ceb60efd5df0ab4d'],
 ['unified_editorial_blocks','7e90a4a0dd8e55dd5f9b556516ad426c7ca7a456928f916de9bd974d01e8bc32'],
 ['unified_editorial_relationships','dd1c1eb84ffe7a26bbee4f0fa0a88340ab5e073fbc9447f62f314607aaef025c'],
 ['unified_story_video_release','2f43c9241329e0985ecd8a63f33459bb4cd6645ddcdd5451d872d520f5efeddd'],
 ['unified_recording_owner_publication','0163393ee24db729afe6504843ff5ad2ff8f8e82d84877934e2d7a2ca8ba53f4'],
 ['unified_bilingual_recording_sources','e1486e0e52e295e6775a5ac81ad2368a6e8c47e79ec887773ccb010ef22785b1'],
 ['unified_podcast_distribution','71606dcadc717759ee1d19bc2d1f65fb4d807c86fdcbc5423dc9f4357a099c46'],
 ['unified_public_video_directory','d0a37903234cba5a06f9dca44fdec4ec12e98fe33c90e7f1ca351cc59a5ec1c0'],
 ['unified_homepage_video_playlist','c49bb6eff248d59394d2550e85620b58245f28a728ce7f4f338ae02f9f9215b0']
].map(([name,digest])=>Object.freeze(['supabase/staged/'+name+'.sql',digest])));

// Separate from the ten actual-backup-rehearsed files; synthetic acceptance only until a new operator receipt.
export const EXTENSION=Object.freeze(['supabase/staged/unified_homepage_shorts_playlist.sql','a755b5f2c85d5a7bd4ac5418d96b8c1040a41bf7992abab19bde0072de18fea9']);
export function verifyExtension(read=readFileSync){assert.equal(createHash('sha256').update(read(EXTENSION[0])).digest('hex'),EXTENSION[1],'Unrehearsed extension digest drift');}
export const FEED_EXTENSION=Object.freeze(['supabase/staged/unified_podcast_feed_identity.sql','4ed53d2ee5780c15a30bc5a96548d8c4fd2014f5eb32bd7d8d80cacb804107d0']);
export function verifyFeedExtension(read=readFileSync){assert.equal(createHash('sha256').update(read(FEED_EXTENSION[0])).digest('hex'),FEED_EXTENSION[1],'Unrehearsed feed extension digest drift');}
export const RPC_EXTENSION=Object.freeze(['supabase/staged/unified_recording_rpc_boundaries.sql','effbef9cd5635e0948754ff2b729eebe270b99be12df0bd8561cd60ccb18ccea']);
export function verifyRpcExtension(read=readFileSync){assert.equal(createHash('sha256').update(read(RPC_EXTENSION[0])).digest('hex'),RPC_EXTENSION[1],'Unrehearsed recording RPC extension digest drift');}
export const PREPARATION_EXTENSION=Object.freeze(['supabase/staged/unified_recording_preparation_consistency.sql','8d364e42fcabba336d49a7156377feac17eece05e5f3e1de76d68ac48cb6ffa2']);
export function verifyPreparationExtension(read=readFileSync){assert.equal(createHash('sha256').update(read(PREPARATION_EXTENSION[0])).digest('hex'),PREPARATION_EXTENSION[1],'Unrehearsed recording preparation extension digest drift');}
export function verifyCandidate(read=readFileSync){
 for(const [path,digest] of CANDIDATE){
  assert.equal(createHash('sha256').update(read(path)).digest('hex'),digest,'Rehearsed candidate digest drift: '+path);
 }
}
export function assertForwardCatalog(forward,actual,unified){
 assert.equal(forward.length,60);
 assert.deepEqual(actual,unified?[...forward,...POST_CUTOVER]:forward,'Unexpected timestamped migration inventory; do not replay unknown SQL');
}
export function applyUnifiedSyntheticSchema({apply,check,fingerprint,read=readFileSync}){
 assert.equal(process.env.CI,'true');
 assert.equal(process.env.PCR_MODERN_OWNER_ACCEPTANCE,'yes');
 assert.equal(process.env.PCR_UNIFIED_HISTORICAL_ACCEPTANCE,'yes');
 verifyCandidate(read); verifyExtension(read); verifyFeedExtension(read); verifyRpcExtension(read); verifyPreparationExtension(read); // Validate the entire candidate and separately pinned extension before first apply.
 const before=fingerprint();
 for(const path of [...POST_CUTOVER,...STAGED,...CANDIDATE.map(([path])=>path),EXTENSION[0],FEED_EXTENSION[0],RPC_EXTENSION[0],PREPARATION_EXTENSION[0]]){
  apply(path);
  check('Synthetic story projection preserved after '+path,fingerprint()===before);
 }
}
