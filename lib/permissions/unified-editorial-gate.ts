import {hasEditorialRelationships,validEditorialRelationships} from './editorial-relationships.ts';
import {hasEditorialBlocks,validEditorialBlocks,structuredContentReady,needsStructuredPublication} from './editorial-blocks.ts';
import {editorialMedia,hasEditorialMedia,isMediaFormat,validEditorialMedia} from './editorial-media.ts';
import {hasEditorialSpec,validEditorialBody,editorialPublicationReady,editorialSpec} from './editorial-formats.ts';
/** Production draft access requires the approved owner release and private media. */
export function unifiedEditorialDraftsEnabled(env:Record<string,string|undefined>=process.env):boolean{
 return env.CT_UNIFIED_EDITORIAL_DRAFTS_ENABLED==='true'&&env.CT_STORY_TYPES_ENABLED==='true'&&env.CT_STAFF_ACCESS_V2_ENABLED==='true'&&(
  (env.VERCEL_ENV!=='production'&&env.VERCEL_TARGET_ENV!=='production'&&env.PCR_MODERN_PRODUCTION_APPROVED!=='true')||
  (env.VERCEL_ENV==='production'&&(!env.VERCEL_TARGET_ENV||env.VERCEL_TARGET_ENV==='production')&&
   env.PCR_MODERN_PRODUCTION_APPROVED==='true'&&env.CT_PCR_OWNER_EDITORIAL_PUBLICATION_ENABLED==='true'&&
   env.CT_PRIVATE_PUBLIC_MEDIA_DELIVERY_ENABLED==='true'&&env.CT_PRIVATE_MEDIA_BUCKET==='media-origin'&&
   env.CT_MEDIA_PRIVATE_DRAFTS_ENABLED==='true'&&env.DEV_AUTH_BYPASS==='false'&&env.CT_OWNER_LAUNCH_MODE==='false')
 );
}
export function editorialWriteProblem(body:unknown,status?:string,enabled=unifiedEditorialDraftsEnabled()):string|null{
 if(!validEditorialBody(body)||!validEditorialMedia(body)||!validEditorialBlocks(body)||!validEditorialRelationships(body))return 'Invalid editorial format.';
 if((hasEditorialSpec(body)||hasEditorialMedia(body)||hasEditorialBlocks(body)||hasEditorialRelationships(body))&&!enabled)return 'Unified editorial drafts are not enabled.';
 if((status==='published'||status==='scheduled')&&(!editorialPublicationReady(body)||hasEditorialMedia(body)||hasEditorialBlocks(body)||hasEditorialRelationships(body)))return 'This format is draft-only until its publication integration is ready.';
 return null;
}

/** Production also requires a publication-specific release approval.
 * Database readiness and owner permissions remain independently enforced. */
function publicationRelease(env:Record<string,string|undefined>){
 return env.VERCEL_ENV!=='production'||env.CT_UNIFIED_OWNER_RELEASE_ENABLED==='true';
}
export function unifiedRecordingPublicationEnabled(env:Record<string,string|undefined>=process.env):boolean{
 return publicationRelease(env)&&unifiedEditorialDraftsEnabled(env)&&env.CT_UNIFIED_RECORDING_PUBLICATION_ENABLED==='true'&&env.CT_PCR_OWNER_EDITORIAL_PUBLICATION_ENABLED==='true';
}
/** UI entry to the existing owner review page only. This is not authorization. */
export function canOpenInitialRecordingReview(body:unknown,enabled:boolean,ownerMode:boolean,status:string,structuredEnabled=false):boolean{
 if(!enabled||!ownerMode||status!=='draft'||!validEditorialBody(body)||!validEditorialMedia(body)||!validEditorialRelationships(body)||(hasEditorialBlocks(body)&&(!structuredEnabled||!structuredContentReady(body))))return false;
 const refs=editorialMedia(body);return isMediaFormat(editorialSpec(body).format)&&!!refs.primary&&!!refs.cover;
}

/** Same-format owner revisions have a separate switch. No legacy direct publish. */
export function unifiedRecordingRevisionEnabled(env:Record<string,string|undefined>=process.env):boolean{
 return unifiedRecordingPublicationEnabled(env)&&env.CT_UNIFIED_RECORDING_REVISION_ENABLED==='true';
}
export function canOpenRecordingRevisionReview(body:unknown,liveBody:unknown,enabled:boolean,ownerMode:boolean,status:string,structuredEnabled=false):boolean{
 return status==='published'&&validEditorialBody(liveBody)&&canOpenInitialRecordingReview(body,enabled,ownerMode,'draft',structuredEnabled)&&editorialSpec(body).format===editorialSpec(liveBody).format;
}

export function unifiedStructuredPublicationEnabled(env:Record<string,string|undefined>=process.env):boolean{
 return publicationRelease(env)&&unifiedEditorialDraftsEnabled(env)&&env.CT_PCR_OWNER_EDITORIAL_PUBLICATION_ENABLED==='true'&&env.CT_UNIFIED_STRUCTURED_PUBLICATION_ENABLED==='true';
}
export function canOpenStructuredReview(body:unknown,liveBody:unknown,enabled:boolean,ownerMode:boolean,status:string):boolean{
 return enabled&&ownerMode&&(status==='draft'||status==='published')&&validEditorialBody(body)&&validEditorialBody(liveBody)
 &&editorialSpec(body).format==='written'&&(status==='draft'||editorialSpec(liveBody).format==='written')
 &&needsStructuredPublication(body)&&structuredContentReady(body)&&!hasEditorialMedia(body)&&!hasEditorialRelationships(body);
}
