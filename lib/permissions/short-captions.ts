import type {VideoLanguage} from './editorial-video';
export const SHORT_CAPTION_BUCKET='short-caption-delivery';
export type ShortCaptionTrack={language:VideoLanguage;path:string};
export function validShortCaption(shortId:string,language:unknown,path:unknown):path is string{return (language==='en'||language==='es')&&typeof path==='string'&&path.startsWith(shortId+'/'+language+'-')&&/^[0-9a-f-]{36}\/(en|es)-[0-9a-f-]{36}\.vtt$/i.test(path);}
export function parseShortCaptionMap(id:string,raw:unknown):ShortCaptionTrack[]{if(!raw||typeof raw!=='object'||Array.isArray(raw))throw Error('Invalid captions');const r=raw as Record<string,unknown>;return (['en','es'] as const).flatMap(language=>validShortCaption(id,language,r[language])?[{language,path:r[language] as string}]:[]);}
