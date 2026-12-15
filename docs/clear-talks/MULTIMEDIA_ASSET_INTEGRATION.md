# Multimedia asset integration

- The Library is the asset catalog, not a public publication surface. Images retain the existing private image intake and promotion; article audio retains its private workflow. Shorts use private video storage and explicit publication state.
- Imported Shorts currently copy an approved Library video into the existing Shorts bucket. The new private source registry binds the copy to its source in the same transaction as attaching the uploaded video to its draft. Source and destination metadata, ownership, rights eligibility, and expected revision are checked. This is provenance, not a byte-level hash or physical deduplication. Replacing a video clears its source link.
- Usage summaries scan current stories, revisions, versions, author portraits, registered usage and linked Shorts; old copies cannot be inferred reliably. Permanent deletion remains disabled; zero matches do not certify that an asset is unused.
- Next: private general video/audio/document intake with direct-to-storage reservations, verified MIME/size and safe previews; define publishable renditions and links for regular videos and podcasts. Do not expand the public upload MIME allowlist or make original source documents public. Future public renditions must respect publication state and rights. Implement usage/rights reconciliation before enabling unused-file cleanup, and define quotas before supporting long recordings.

## Private originals intake

Private originals are reserved and stored directly in a dedicated private bucket. Initial limit ten shared reservations, 50 MiB recordings, 10 MiB PDFs, 1 MiB WebVTT. Only verified full-media staff may access them. Stored is a storage metadata check, not content safety, rights approval or publication approval. No original deletion, replacement, public URLs, or implicit publication. Interrupted uploads can be verified or retried using their reservation. Next: verify actual content signatures and rights, add controlled video/podcast publication renditions and connect these originals to the Library usage system. Existing image and article-audio workflows stay separate.

## Video editorial drafts

Stories → Videos creates private editorial records linked to stored originals. English and Spanish WebVTT references are independent and preview defaults choose a matching track only when reader language differs from source language. Preview checks the VTT header and size, not complete cue validity. Video positions are reserved for future homepage placement. Publishing remains disabled until content validation, rights approval, cover assets, and a safe public rendition pipeline are implemented. No public storage permission is added in this phase.
