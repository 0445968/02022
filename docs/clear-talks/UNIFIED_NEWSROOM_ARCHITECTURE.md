# Unified newsroom — implementation contract (batch 1)
## Decision
Use stories as the only editorial identity/lifecycle and canonical public URL, with revisions and history. Story type is editorial purpose, format is primary medium, treatment is reader experience, articleLayout is geometry. Keep metadata in versioned document attrs.editorial rather than introducing a parallel story table or a non-versioned setting. Existing stories without metadata read as written/article; do not infer format from historical type. All 28 presets are defined exhaustively in editorial-formats.ts. Format overrides do not change story type. This is a foundation only: no new creation control or public renderer is activated.
## Media and publishing contract
The Library owns immutable private originals and their metadata; the story owns an ordered, versioned list of selected resources. Media relations must use typed internal IDs, not paths, tokens, client-generated public URLs or embedded raw HTML. Design the next media schema around one resource identity and immutable release snapshots with role (primary, cover, captions by language, inline, transcript), source revision and usage references. Public renderers resolve only authorized delivery records through the live story release. Do not expose private identifiers or rights notes through public projections. Validate all selected references and rights server-side, prepare copies privately, then atomically activate story and media release together. A failed copy leaves the prior release intact. Unpublishing or expiry revokes new delivery requests; short-lived issued URLs may survive briefly. No independently published duplicate video/podcast episode metadata. Podcasts retain series and distribution management; episode publication is a story. Shorts are a primary format with optional linked coverage. Related stories may have independent lifecycle. Existing standalone content stays intact until a reviewed migration or deliberate retirement; user prioritizes ideal architecture rather than legacy compatibility.
## Guardrails
Staged SQL checks metadata shape only. It is not a publication authorization or full schema migration. Do not apply until create/update, autosave, history, restore, translation, assigned-editor checks, scheduling, publication, public rendering and media eligibility are audited. No new feature flags set. Production and review DB untouched in batch 1. No automatic deployments on this branch. Review checkpoints after batches 4, 7, 10; CI contract checks per commit, full integration checks at checkpoints.
## Remaining batches
2: adaptive creation/editor, authoritative persistence, feature gates and UI validation.
3: unified media library, owner cumulative quota removal, scalable inventory, cover upload/capture, caption attachment.
4: video and Shorts, unified release transactions and public watch pages.
5: reusable structured blocks and specialized presets.
6: podcast episodes, bilingual projections, relationships and transcripts.
7: public layouts, featured left / dark playlist right homepage Videos, Page Editor.
8: schedule/search/analytics/distribution and performance.
9: full integration and security rehearsal, backups and migration plan.
10: corrections and production staging; promotion separate.
