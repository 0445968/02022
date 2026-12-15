export type VideoShortStatus='draft'|'published'|'archived';
export type VideoShort={id:string;title:string;caption:string;language:'en'|'es';status:VideoShortStatus;video_path:string|null;cover_path:string|null;cover_time:number|null;rights_confirmed:boolean;display_position:number|null;revision:number;created_at:string;updated_at:string;published_at:string|null};
export const SHORTS_BUCKET='video-shorts';
export const SHORTS_FIELDS='id,title,caption,language,status,video_path,cover_path,cover_time,rights_confirmed,display_position,revision,created_at,updated_at,published_at';
export const SHORT_VIDEO_LIMIT=50*1024*1024,SHORT_COVER_LIMIT=5*1024*1024;
const videoTypes:Record<string,string>={'video/mp4':'mp4','video/webm':'webm'};
const coverTypes:Record<string,string>={'image/jpeg':'jpg','image/png':'png','image/webp':'webp'};
export function shortExtension(type:string,kind:'video'|'cover',size:number){const extension=(kind==='video'?videoTypes:coverTypes)[type];if(!extension||!Number.isFinite(size)||size<=0||size>(kind==='video'?SHORT_VIDEO_LIMIT:SHORT_COVER_LIMIT))return null;return extension;}
export function shortAssetPath(id:string,kind:'video'|'cover',nonce:string,ext:string){const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;if(!uuid.test(id)||!uuid.test(nonce)||!(kind==='video'?['mp4','webm']:['jpg','png','webp']).includes(ext))throw Error('Invalid asset path');return id+'/'+kind+'-'+nonce+'.'+ext;}
export function shortPublicationIssues(row:Pick<VideoShort,'title'|'video_path'|'cover_path'>){return {title:!row.title.trim(),video:!row.video_path,cover:!row.cover_path};}
export function canPublishShort(row:Pick<VideoShort,'title'|'video_path'|'cover_path'>){return !Object.values(shortPublicationIssues(row)).some(Boolean);}

export function parseShortDisplayPosition(value:string):number|null{if(value.trim()==='')return null;if(!/^\d{1,3}$/.test(value.trim()))throw Error('Invalid display position');const n=Number(value);if(n<1||n>999)throw Error('Invalid display position');return n;}
