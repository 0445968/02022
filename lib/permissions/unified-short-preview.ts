import {parsePublicStoryVideo} from './story-video-release.ts';
import type {UnifiedVideo} from './unified-video-directory.ts';

/** Refresh an exact active release before signing any moving pixels. */
export function unifiedShortPreviewManifest(row:Pick<UnifiedVideo,'storyId'|'releaseId'>,raw:unknown){
 const release=parsePublicStoryVideo(raw);
 if(release.storyId!==row.storyId||release.releaseId!==row.releaseId||release.format!=='short')throw Error('Short release changed');
 const primary=release.files.find(f=>f.role==='primary');
 if(!primary||!['video/mp4','video/webm'].includes(primary.mime))throw Error('Short video unavailable');
 const tracks=release.files.flatMap(f=>f.role==='captionEn'||f.role==='captionEs'?[{language:(f.role==='captionEn'?'en':'es') as 'en'|'es',path:f.path}]:[]);
 return {primaryPath:primary.path,language:release.language,recordingLanguage:release.recordingLanguage??release.language,tracks};
}
