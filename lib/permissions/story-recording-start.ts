import {originalMime} from './multimedia-originals.ts';
export type RecordingStart={type:'video_story'|'podcast_audio';file?:{id:string;name:string;mime:string}};
export function acceptsRecording(format:string,mime:string){
 if(!originalMime(mime))return false;
 if(format==='audio')return mime.startsWith('audio/')||mime.startsWith('video/');
 return (format==='short'||format==='video')&&mime.startsWith('video/');
}
