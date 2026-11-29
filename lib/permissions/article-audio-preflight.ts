/** Local preflight only. Upload/publication is deliberately not enabled by this module. */
export const AUDIO_MIME_TYPES=['audio/mpeg','audio/mp4','audio/wav','audio/x-wav','audio/ogg','audio/webm'] as const;
export const MAX_AUDIO_BYTES=10*1024*1024;
export type AudioPreflight={file:File;durationSeconds:number;caption:string;credit:string;transcript:string};
export function audioFileProblem(file:{size:number;type:string}):'format'|'size'|null{
 if(!AUDIO_MIME_TYPES.some(m=>m===file.type))return 'format';
 if(!Number.isSafeInteger(file.size)||file.size<=0||file.size>MAX_AUDIO_BYTES)return 'size';
 return null;
}
export function validAudioDuration(value:unknown):value is number{return typeof value==='number'&&Number.isFinite(value)&&value>0&&value<=7200;}
export function audioDurationLabel(value:number){const n=Math.floor(value),s=String(n%60).padStart(2,'0');return Math.floor(n/60)+':'+s;}
