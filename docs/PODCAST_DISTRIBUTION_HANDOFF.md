# Podcast distribution — staged owner controls

The staged SQL candidate must be rehearsed after the podcast publication migration and promoted using the approved release manifest. No hosted database changes have been applied. The owner can approve or withdraw a published audio recording from its publication panel, with a reason recorded in private append-only decision history. Every newly published recording requires a new approval. No automatic import of previous environment-based approvals.

Server configuration: CT_PODCAST_FEED_ORIGIN (canonical HTTPS origin), CT_PODCAST_DISTRIBUTION_ENABLED=true (explicit activation, defaults off). The old CT_PODCAST_DISTRIBUTION_APPROVALS allowlist is no longer used. The feed reads only anonymous public data and the current approved snapshot. Before migration activation, the feed fails closed and the newsroom panel indicates unavailable.

Feed: /en/podcasts/show/{showId}/feed.xml
Enclosure: /en/podcasts/episode/{episodeId}/media

External copies cannot be recalled; signed redirects expire after five minutes. Audio only, latest 100 approved episodes per show. Platform submission, show-level directory metadata, real HEAD/range checks, scheduled publishing, storage reconciliation and full staging validation remain outstanding.

Playback metrics helper counts time played instead of seeks and paused intervals. It is not yet connected to telemetry, persistence or a dashboard. Do not interpret it as measured listener counts or external platform analytics. Next: implement abuse-resistant, opt-in aggregate telemetry and owner reports, with bounded storage and retention, and test the migration and build before release.

## Playback analytics candidate

The optional website player now sends cumulative measurements only after an explicit, unchecked-by-default per-player consent checkbox. No account identifiers, IPs, cookies or browser fingerprints are stored in the receipt table. Random playback receipts are scoped to a session; reports aggregate a rolling 30 days, with 500 new receipts per episode and 3,000 globally per rolling day. Limits protect storage, not accuracy against a determined attacker. Client telemetry is approximate; seeking, missed final flushes, blocked requests and non-consenting readers can affect totals. External platform data is not measured.

Activation requires applying ct_podcast_playback_analytics.sql after ct_podcast_distribution_controls.sql in isolated staging, review of consent copy and privacy policy, explicit DBA enabling of podcast_analytics_settings, and NEXT_PUBLIC_CT_PODCAST_ANALYTICS_ENABLED=true. Both gates default off. Retention pruning is on new receipt admission; a scheduled cleanup job is required to enforce deletion during idle periods before production activation. Test permissions, receipt abuse, media event behavior, opt-out, report bounds and build. No hosted SQL applied.

## Initial publication scheduling

Apply ct_podcast_initial_scheduling.sql after publication and distribution controls. The saved planned date (UTC) becomes an immutable snapshot visibility timestamp, using the existing database publication checks in one transaction. No cron is needed: future snapshots remain outside the public projection and become eligible at their timestamp, subject to rights and artwork checks. Existing published episodes cannot be scheduled as replacements; cancel a future schedule before scheduling a different snapshot. Publish now remains explicit. Automatic external distribution approval is not granted. Test anonymous and authenticated storage access, rights expiry, concurrent updates and cancellation in isolated staging.

## Show-level distribution settings

Apply ct_podcast_show_distribution_metadata.sql after distribution controls. An owner can save public publisher name, supported category, primary feed language and an explicit content rating for each show. The feed requires valid metadata as well as approved live audio. No personal contact details are collected or disclosed. This is RSS metadata support, not verified Apple/Spotify directory acceptance. Any platform-required public contact, artwork specifications, or platform submission must be reviewed separately. Test permissions, concurrent revisions, missing metadata and XML output before activation.
