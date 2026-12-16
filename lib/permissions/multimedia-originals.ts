export const ORIGINALS_BUCKET='multimedia-originals';
export const ORIGINALS_MIME={'video/mp4':'mp4','video/webm':'webm','audio/mpeg':'mp3','audio/wav':'wav','audio/x-wav':'wav','audio/mp4':'m4a','application/pdf':'pdf','text/vtt':'vtt','image/jpeg':'jpg','image/png':'png','image/webp':'webp'} as const;
export type OriginalMime=keyof typeof ORIGINALS_MIME;
export const originalMime=(v:unknown):v is OriginalMime=>typeof v==='string'&&Object.prototype.hasOwnProperty.call(ORIGINALS_MIME,v);
export const originalLimit=(mime:OriginalMime)=>mime==='text/vtt'?1048576:(mime==='application/pdf'||mime.startsWith('image/'))?10485760:52428800;
export const originalId=(v:unknown):v is string=>typeof v==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
export type Original={id:string;owner_id:string;name:string;mime:OriginalMime;bytes:number;path:string;state:'reserved'|'stored';created_at:string;stored_at:string|null};
export function parseOriginal(v:unknown):Original{if(!v||typeof v!=='object'||Array.isArray(v))throw Error('Invalid inventory');const r=v as Record<string,unknown>;if(!originalId(r.id)||!originalId(r.owner_id)||!originalMime(r.mime)||typeof r.name!=='string'||r.name.length>255||!r.name.trim()||typeof r.bytes!=='number'||!Number.isSafeInteger(r.bytes)||r.bytes<1||r.bytes>originalLimit(r.mime)||r.path!=='originals/'+r.owner_id+'/'+r.id+'.'+ORIGINALS_MIME[r.mime]||(r.state!=='reserved'&&r.state!=='stored')||typeof r.created_at!=='string'||(r.stored_at!==null&&typeof r.stored_at!=='string'))throw Error('Invalid inventory');return r as Original;}
export function originalFileMime(name:string,mime:string):OriginalMime|null{if(originalMime(mime))return mime;if(/\.vtt$/i.test(name)&&(!mime||mime==='text/plain'||mime==='application/octet-stream'))return 'text/vtt';return null;}

export type OriginalGroup='all'|'images'|'videos'|'audio'|'files'|'captions';
export type OriginalPage={items:Original[];hasMore:boolean;usedSlots:number;maxSlots:number|null};
export function parseOriginalPage(raw:unknown):OriginalPage{
 if(!raw||typeof raw!=='object'||Array.isArray(raw))throw Error('Invalid media page');
 const r=raw as Record<string,unknown>;
 if(!Array.isArray(r.items)||r.items.length>31||typeof r.usedSlots!=='number'||!Number.isSafeInteger(r.usedSlots)||r.usedSlots<0||(r.maxSlots!==null&&r.maxSlots!==10))throw Error('Invalid media page');
 return {items:r.items.slice(0,30).map(parseOriginal),hasMore:r.items.length>30,usedSlots:r.usedSlots,maxSlots:r.maxSlots};
}
