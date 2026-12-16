import {hasEditorialRelationships,validEditorialRelationships} from './editorial-relationships.ts';
import {hasEditorialBlocks,validEditorialBlocks} from './editorial-blocks.ts';
import {hasEditorialMedia,validEditorialMedia} from './editorial-media.ts';
import {hasEditorialSpec,validEditorialBody,editorialPublicationReady} from './editorial-formats.ts';
/** Development/rehearsal only. The production release gate rejects this flag.
 * The staged SQL publication guard must be installed before enabling in review. */
export function unifiedEditorialDraftsEnabled(env:Record<string,string|undefined>=process.env):boolean{
 return env.CT_UNIFIED_EDITORIAL_DRAFTS_ENABLED==='true'&&env.CT_STORY_TYPES_ENABLED==='true'&&env.CT_STAFF_ACCESS_V2_ENABLED==='true'&&env.VERCEL_ENV!=='production'&&env.VERCEL_TARGET_ENV!=='production'&&env.PCR_MODERN_PRODUCTION_APPROVED!=='true';
}
export function editorialWriteProblem(body:unknown,status?:string,enabled=unifiedEditorialDraftsEnabled()):string|null{
 if(!validEditorialBody(body)||!validEditorialMedia(body)||!validEditorialBlocks(body)||!validEditorialRelationships(body))return 'Invalid editorial format.';
 if((hasEditorialSpec(body)||hasEditorialMedia(body)||hasEditorialBlocks(body)||hasEditorialRelationships(body))&&!enabled)return 'Unified editorial drafts are not enabled.';
 if((status==='published'||status==='scheduled')&&(!editorialPublicationReady(body)||hasEditorialMedia(body)||hasEditorialBlocks(body)||hasEditorialRelationships(body)))return 'This format is draft-only until its publication integration is ready.';
 return null;
}
