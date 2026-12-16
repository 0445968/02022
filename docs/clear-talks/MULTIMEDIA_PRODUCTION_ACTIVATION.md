# Multimedia production activation

2026-12-15: production migrations applied after isolated review rehearsal. Preserved 23 stories, 25 media assets, 8 Shorts, 41 storage records and 4 Auth accounts; story, media and Shorts row fingerprints matched before and after. All 12 multimedia private tables have RLS and no direct anon/authenticated select grants. Existing public Shorts remain readable.

Enable CT_MEDIA_PRIVATE_DRAFTS_ENABLED only on the authorized production release build. External podcast distribution, playback analytics and the retention cron remain disabled. No production domain promotion is part of this activation. No extended homepage arrangement should be saved until the new client is ready; older clients may not interpret its shape. Actual media transfer and browser playback remain release acceptance tasks. No fresh full backup was created in this activation; the preflight used record counts and fingerprints, which are not a restore point.
