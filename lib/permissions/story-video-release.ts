import {originalId,originalMime,originalLimit,ORIGINALS_MIME,type OriginalMime} from './multimedia-originals.ts';
export const STORY_VIDEO_BUCKET='story-video-delivery';
export type VideoRole='primary'|'cover'|'captionEn'|'captionEs';
type Delivery={role:VideoRole;path:string;mime:OriginalMime};
export type PreparedVideo={storyId:string;releaseId:string;files:(Delivery&{sourcePath:string;bytes:number;copied:boolean})[]};
export type PublicStoryVideo={storyId:string;releaseId:string;format:'video'|'short'|'audio';language:'en'|'es';recordingLanguage?:'en'|'es';files:Delivery[]};
const obj=(x:unknown):x is Record<string,unknown>=>!!x&&typeof x==='object'&&!Array.isArray(x);
function delivery(raw:unknown,story:string,release:string):Delivery{
 if(!obj(raw)||!originalMime(raw.mime))throw Error('Invalid release file');
 const role=raw.role,mime=raw.mime;
 const name=role==='primary'?(mime==='video/mp4'?'video.mp4':mime==='video/webm'?'video.webm':mime==='audio/mpeg'?'audio.mp3':mime==='audio/wav'||mime==='audio/x-wav'?'audio.wav':mime==='audio/mp4'?'audio.m4a':null):role==='cover'?(mime==='image/jpeg'?'cover.jpg':mime==='image/png'?'cover.png':mime==='image/webp'?'cover.webp':null):mime==='text/vtt'?(role==='captionEn'?'en.vtt':role==='captionEs'?'es.vtt':null):null;
 if(!name||raw.path!==story+'/'+release+'/'+name)throw Error('Invalid delivery path');
 return {role:role as VideoRole,mime,path:raw.path};
}
function header(raw:unknown){
 if(!obj(raw)||!originalId(raw.storyId)||!originalId(raw.releaseId)||!Array.isArray(raw.files)||raw.files.length<2||raw.files.length>4)throw Error('Invalid video release');
 const files=raw.files.map(f=>delivery(f,raw.storyId as string,raw.releaseId as string));
 const roles=files.map(f=>f.role);if(new Set(roles).size!==roles.length||!roles.includes('primary')||!roles.includes('cover'))throw Error('Invalid release roles');
 if(files.some(f=>f.role==='primary'&&f.mime.startsWith('audio/'))&&files.some(f=>f.role==='captionEn'||f.role==='captionEs'))throw Error('Audio cannot carry video captions');
 return {raw,storyId:raw.storyId,releaseId:raw.releaseId,files};
}
export function parsePreparedVideo(raw:unknown):PreparedVideo{
 const h=header(raw);
 const files=h.files.map((f,i)=>{const r=(h.raw.files as Record<string,unknown>[])[i];const p=typeof r.sourcePath==='string'?r.sourcePath.split('/'):[];const extension=ORIGINALS_MIME[f.mime];if(p.length!==3||p[0]!=='originals'||!originalId(p[1])||!p[2].endsWith('.'+extension)||!originalId(p[2].slice(0,-extension.length-1))||typeof r.bytes!=='number'||!Number.isSafeInteger(r.bytes)||r.bytes<1||r.bytes>originalLimit(f.mime)||typeof r.copied!=='boolean')throw Error('Invalid source');return {...f,sourcePath:r.sourcePath as string,bytes:r.bytes,copied:r.copied};});
 return {storyId:h.storyId,releaseId:h.releaseId,files};
}
export function parsePublicStoryVideo(raw:unknown):PublicStoryVideo{
 const h=header(raw);if((h.raw.format!=='video'&&h.raw.format!=='short'&&h.raw.format!=='audio')||(h.raw.language!=='en'&&h.raw.language!=='es'))throw Error('Invalid video release');
 if(h.files.some(f=>f.role==='primary'&&(h.raw.format==='audio')!==f.mime.startsWith('audio/')))throw Error('Invalid recording format');
 if(h.raw.recordingLanguage!==undefined&&h.raw.recordingLanguage!=='en'&&h.raw.recordingLanguage!=='es')throw Error('Invalid recording language');
 return {storyId:h.storyId,releaseId:h.releaseId,files:h.files,format:h.raw.format,language:h.raw.language,...(h.raw.recordingLanguage===undefined?{}:{recordingLanguage:h.raw.recordingLanguage as 'en'|'es'})};
}
export function mediaSignature(mime:OriginalMime,b:Uint8Array){
 const ascii=(a:number,z:number)=>String.fromCharCode(...b.slice(a,z));
 if(mime==='video/mp4'||mime==='audio/mp4')return b.length>=12&&ascii(4,8)==='ftyp';
 if(mime==='audio/wav'||mime==='audio/x-wav')return b.length>=12&&ascii(0,4)==='RIFF'&&ascii(8,12)==='WAVE';
 if(mime==='audio/mpeg')return b.length>=3&&(ascii(0,3)==='ID3'||(b[0]===255&&(b[1]&224)===224));
 if(mime==='video/webm')return b.length>=4&&b[0]===26&&b[1]===69&&b[2]===223&&b[3]===163;
 if(mime==='image/jpeg')return b.length>=3&&b[0]===255&&b[1]===216&&b[2]===255;
 if(mime==='image/png')return b.length>=8&&[137,80,78,71,13,10,26,10].every((v,i)=>b[i]===v);
 if(mime==='image/webp')return b.length>=12&&ascii(0,4)==='RIFF'&&ascii(8,12)==='WEBP';
 if(mime==='text/vtt')return /^\uFEFF?WEBVTT(?:[\t \r\n]|$)/.test(new TextDecoder().decode(b));
 return false;
}

export type RecordingContext={series:{title:string;season:number|null;episode:number|null}|null;related:{slug:string;title:string;language:'en'|'es';kind:'related'|'coverage'}[]};
export function parseRecordingContext(raw:unknown):RecordingContext{
 if(!obj(raw)||!Array.isArray(raw.related)||raw.related.length>12)throw Error('Invalid recording context');
 let series:RecordingContext['series']=null;
 const number=(v:unknown,max:number):v is number|null=>v===null||typeof v==='number'&&Number.isInteger(v)&&v>=1&&v<=max;
 if(raw.series!==null){const s=raw.series;if(!obj(s)||typeof s.title!=='string'||!s.title.trim()||s.title.length>180||!number(s.season,999)||!number(s.episode,9999))throw Error('Invalid series');series={title:s.title,season:s.season,episode:s.episode};}
 const related:RecordingContext['related']=raw.related.map(r=>{if(!obj(r)||typeof r.slug!=='string'||r.slug.length>300||!r.slug.trim()||/[/?#\\\u0000-\u0020]/.test(r.slug)||r.slug==='.'||r.slug==='..'||typeof r.title!=='string'||!r.title.trim()||r.title.length>500||(r.language!=='en'&&r.language!=='es')||(r.kind!=='related'&&r.kind!=='coverage'))throw Error('Invalid related content');return {slug:r.slug,title:r.title,language:r.language,kind:r.kind};});
 return {series,related};
}

/** Older manifests fall back to article language. Captions are opt-in for the
 * recording's own language and automatically selected for the reader's other
 * language, only when a corresponding caption track exists. */
export function defaultRecordingCaption(release:PublicStoryVideo,locale:'en'|'es'): 'en'|'es'|null{
 if((release.recordingLanguage??release.language)===locale)return null;
 return release.files.some(f=>f.role===(locale==='en'?'captionEn':'captionEs'))?locale:null;
}
