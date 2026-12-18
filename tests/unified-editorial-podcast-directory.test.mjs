import test from 'node:test';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';
import {parseUnifiedEpisodes,parseUnifiedFeedEpisodes,episodeArticlePath,episodeDeliveryPath} from '../lib/permissions/unified-podcast-directory.ts';
import {renderPodcastFeed} from '../lib/podcasts/rss.ts';
const story_id='00000000-0000-4000-8000-000000000001',release_id='00000000-0000-4000-8000-000000000002',show_id='00000000-0000-4000-8000-000000000003',path=story_id+'/'+release_id+'/';
const row={story_id,release_id,show_id,show_title:'Show',slug:'episode-one',title:'Episode one',description:'Description',language:'es',published_at:'2026-12-15T12:00:00Z',recording_path:path+'audio.mp3',mime:'audio/mpeg',bytes:123,cover_path:path+'cover.jpg',season_number:1,episode_number:1,distributed:true};
test('directory projects canonical story routes and exact active release paths',()=>{const p=parseUnifiedEpisodes([{...row,private:'secret'}])[0];assert.deepEqual(p,row);assert.equal(episodeArticlePath(p),'/es/article/episode-one');assert.equal(episodeDeliveryPath(p,'artwork'),'/en/podcasts/episode/'+story_id+'/artwork');assert.throws(()=>parseUnifiedEpisodes([row,row]));assert.throws(()=>parseUnifiedEpisodes([{...row,recording_path:'originals/secret'}]));assert.throws(()=>parseUnifiedEpisodes([{...row,slug:'../draft'}]));});
test('feed keeps stable story GUID and enclosure but links to canonical article',()=>{const xml=renderPodcastFeed('https://example.test',show_id,[{...row,episode_id:story_id,show_description:'',hosts:'',artwork_url:'https://example.test'+episodeDeliveryPath(row,'artwork'),article_slug:row.slug}]);assert.ok(xml.includes('/es/article/episode-one'));assert.ok(xml.includes('urn:uuid:'+story_id));assert.ok(xml.includes(episodeDeliveryPath(row,'media')));assert.ok(!xml.includes(row.recording_path));});
test('candidate keeps publication and release-specific distribution separate',()=>{const s=readFileSync(new URL('../supabase/staged/unified_podcast_distribution.sql',import.meta.url),'utf8');assert.match(s,/r.state='active'/);assert.match(s,/s.access_level::text='public'/);assert.match(s,/a.release_id=r.id order by a.id desc/);assert.match(s,/story_video_owner_scope\(p_story\)/);assert.match(s,/f.mime like 'audio\/%'/);});

const feed_id='00000000-0000-4000-8000-000000000004';
test('verified bilingual feed identity is separate from the independently approved delivery route',()=>{
 const selected=parseUnifiedFeedEpisodes([{...row,feed_id}],show_id)[0];
 assert.equal(selected.feed_id,feed_id);assert.equal(selected.story_id,story_id);
 const xml=renderPodcastFeed('https://example.test',show_id,[{...selected,episode_id:story_id,guid_id:selected.feed_id,show_description:'',hosts:'',artwork_url:'https://example.test'+episodeDeliveryPath(selected,'artwork'),article_slug:row.slug}]);
 assert.ok(xml.includes('urn:uuid:'+feed_id));assert.ok(xml.includes(episodeDeliveryPath(row,'media')));
 assert.ok(!xml.includes('/episode/'+feed_id+'/'));assert.ok(!xml.includes(row.recording_path));
 for(const invalid of [{...row,feed_id:'bad'},{...row,feed_id,distributed:false},{...row,feed_id,show_id:release_id}])assert.throws(()=>parseUnifiedFeedEpisodes([invalid],show_id));
 const second={...row,story_id:release_id,release_id:story_id,recording_path:release_id+'/'+story_id+'/audio.mp3',cover_path:release_id+'/'+story_id+'/cover.jpg',feed_id};
 assert.throws(()=>parseUnifiedFeedEpisodes([{...row,feed_id},second],show_id),/Invalid feed identity/);
 assert.throws(()=>renderPodcastFeed('https://example.test',show_id,[{...row,episode_id:story_id,guid_id:feed_id},{...row,episode_id:release_id,guid_id:feed_id}]),/duplicate podcast feed identity/);
});
test('feed SQL filters exact release approvals before grouping and limiting, with explicit non-retired current pairs',()=>{
 const s=readFileSync(new URL('../supabase/staged/unified_podcast_feed_identity.sql',import.meta.url),'utf8');
 assert.ok(s.includes('unified_current_recording_pairs()'));assert.ok(s.includes('l.retired_at is null'));
 assert.ok(s.includes('coalesce(p.source_story,s.id) feed_id,s.id story_id'));
 assert.ok(s.includes('a.release_id=r.id order by a.id desc limit 1'));
 assert.ok(s.indexOf('a.release_id=r.id order by a.id desc limit 1')<s.indexOf('row_number() over(partition by feed_id'));
 assert.ok(s.indexOf('row_number() over(partition by feed_id')<s.indexOf('limit 100'));
 assert.ok(s.includes('jsonb_array_length(newsroom_private.unified_podcast_feed(p_show))>0'));
});
