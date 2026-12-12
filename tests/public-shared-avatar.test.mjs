import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const f=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
test('shared pictures use existing safe public projections; never mutate account linkage',()=>{
 const service=f('lib/services/public-editorial-media.ts');
 assert.match(service,/reader_public_profiles/);
 assert.match(service,/safeAvatar\(row.avatar_url\)/);
  assert.match(service,/sharedAvatar\(readerAvatars.get\(id\),fallbackHeadshot\)/);
 assert.doesNotMatch(service,/\.update\(|\.insert\(|SERVICE_ROLE/);
 assert.match(f('lib/permissions/shared-avatar.ts'),/safeAvatar\(readerChoice\)\?\?publicAuthorHeadshot\?\?DEFAULT_READER_AVATAR/);
 assert.match(f('app/account/profile/page.tsx'),/avatarV2 fallbackAvatar/);
 assert.match(f('components/account/ReaderProfileForm.tsx'),/state.image\?\?fallbackAvatar/);
 assert.match(f('components/navigation/account-button.tsx'),/user.publicAvatarUrl\?\?ownAvatar/);
 assert.match(f('lib/services/comments.ts'),/shared.get\(profile.id\)/);
 assert.match(f('components/editorial/authors/AuthorManager.tsx'),/author.readerAvatarUrl\?\?author.headshot/);
 assert.match(f('app/account/profile/page.tsx'),/customAvatar=\{process.env.CT_READER_AVATAR_V2_ENABLED==='true'&&process.env.CT_READER_AVATAR_UPLOAD_ENABLED==='true'\}/);
});
test('display association uses owner choice for both account keys, without transferring ownership',()=>{
 const service=f('lib/services/public-editorial-media.ts');
 assert.match(service,/author_display_links/);
 assert.match(service,/associations.get\(id\)\?\.display_account_id\?\?id/);
 assert.match(service,/links.get\(id\)\?\.legacy_account_id\?\?id/);
 const sql=f('supabase/staged/pcr08i_owner_author_display_link.sql');
 assert.match(sql,/enable row level security/);
 assert.match(sql,/grant select on public.author_display_links to anon,authenticated/);
 assert.doesNotMatch(sql,/update public\.(stories|editorial_profiles|profiles)|update auth.users|insert into public.staff_memberships/i);
 assert.match(sql,/Historical record changed/);
});
