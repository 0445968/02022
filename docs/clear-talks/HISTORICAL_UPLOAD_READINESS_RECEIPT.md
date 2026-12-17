# Historical uploads — preliminary read-only receipt
2026-12-16 Central / 2026-12-17 UTC. Candidate branch base dd6c466580255a2717925570ad3d5c77b9e0f21c; latest feature CI 49941607034 success.
## Verified
- Production project yqqzohrlhiitctwacdad and review mfyxyyclygeeklvbhawi healthy and distinct. Review 13 stories, 8 published, zero storage objects. Production 24 stories, 18 published, 43 versions, 5 revisions, 25 approved/media inventory rows, 46 storage object metadata rows, 4 auth accounts. No unified story_video_releases table in either database.
- Existing production archive setting singleton archive_enabled=true; four original-date rows, zero protected archive markers; zero feed chronology mismatches. This does not prove the live client can perform an authorized historical publication.
- Live alias clear-talks.vercel.app resolves to READY production dpl_y2kRCvDEs8YrgT6n1o69Tn29zfSY, SHA f5c0140fb2db165e43303a064f7bc15b765d4505 (also current main). Latest production-target READY deployment dpl_4Cwvutc5xeHfGhC8MGqLKSkY2hkA SHA 6d2cee9365f048a6299873f3876f764165b2ac66 has only branch alias; not the public domain. Must verify correct current live application and project pairing; do not promote as part of inspection.
- Executed read-only count/hash snapshot using historical-content-fingerprint.sql SELECT. No content text returned. Counts/hashes below are preliminary, not an export or recoverable backup.
| Relation | Count | SHA-256 |
| --- | ---: | --- |
| media_assets | 25 | 235aba2f1ba4478fd332531eab5c35ebb12bffab63979e6c46afe3993da44058 |
| storage.objects | 46 | b44e7002043ede41f11e2f34843e0beacd42a58dbf01065ebbb37da5d5c562d6 |
| stories | 24 | 7db05a2fcd0d1a47503b7b0d783039e9110647bd85e4c2e25b336da927744dae |
| story_categories | 46 | 8d0b42a1b86609677ad87d4c169e9f7623af8a31d00c7d82b8c0ee1db8f318f7 |
| story_revisions | 5 | d09c95a898421988962972d878f956b0f2a623c0dd2e0155c403407c9de3aa25 |
| story_tags | 25 | b93fe06d44c96008f5ef6be18c4d3044178e8302dc0ace4d7ccd07a3a818a6ee |
| story_versions | 43 | 327819e629deb3a0116437dff0ea685e7488ec84578c7f355d091932a5410c9e |

## BLOCKED
Fresh complete DB/Auth/Storage backup including all 46 objects (metadata count does not establish file integrity); isolated restore and exact staged migration replay; actual owner authenticated browser and anonymous story/image verification; current deployment environment pairing. Existing Dec 12 backup cannot be used as current inventory. No credential-bearing restore or protected browser session available in this chat. Operator should use existing local backup workflow and provide sanitized receipt, not passwords/keys or full private export in chat. Confirm script covers all current buckets and objects. No changes made to either database, settings, aliases or deployments. Keep uploads on hold. Production approval not granted.

## Backup v4 operator receipt — 2026-12-17T01:52:53.108154Z
Operator supplied successful counts-only receipt for production project yqqzohrlhiitctwacdad, recovery baseline bf9e7d79462c95e188f29d96f7fc2051fbc64614 (not a claim of current deployed SHA). Three DB exports; 46 files across seven buckets, 21 private and 25 public; 264727670 bytes. Counts: media 25, stories 24, versions 43, published 18, revisions 5, auth accounts 4, homepage slots 19, homepage drafts 1, editorial accounts 3. inventory_unchanged=true, content_fingerprints_unchanged=true, restore_tested=false. Backup collection checkpoint passed on operator evidence; no private bytes or keys inspected. Isolated actual-data restore, migration replay and owner/anonymous publication acceptance remain pending; operator away from computer. No production write or promotion; upload hold remains.
