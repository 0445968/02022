# Podcast distribution — staged foundation

Distribution is off by default. No production configuration or migration is changed by this commit. The public RSS route uses only the anonymous published projection; audio must also be approved for external distribution per exact immutable recording copy. Website publication is not external distribution approval.

Temporary operator configuration (server-side, do not prefix NEXT_PUBLIC):
- CT_PODCAST_FEED_ORIGIN: canonical HTTPS site origin, no path.
- CT_PODCAST_DISTRIBUTION_APPROVALS: comma-separated exact recording paths of individually rights-approved published copies. Republish creates a new copy and requires a fresh approval. Do not use wildcard approvals.

Feed: /en/podcasts/show/{showId}/feed.xml
Enclosure: /en/podcasts/episode/{episodeId}/media
Enclosures are stable URLs that issue short-lived signed redirects only after the live projection and approval checks. Existing signed URLs may work for up to five minutes after withdrawal. Third-party downloads cannot be recalled. Video is excluded pending video distribution decisions. Feed is limited to the latest 100 approved audio episodes per show. The English URL is canonical; episode pages use the recording language.

Before release: move approval to owner-only newsroom controls with audit trail, add show-level distribution metadata (category, explicit flag, publisher/contact, language policy), validate external directory compatibility and HTTP HEAD/range behavior, test unpublish/expiry and reapproval, add privacy-conscious site playback analytics (not external platform listening claims), reconcile existing delivery copies, rehearse migrations and build in isolated staging. No platform submission is authorized by this work.
