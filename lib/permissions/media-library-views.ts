import type {MediaAssetType} from '@/types/editorial';
export const MEDIA_GROUPS=['all','images','videos','audio','files'] as const;
export type MediaGroup=typeof MEDIA_GROUPS[number];
export function isMediaGroup(value:unknown):value is MediaGroup{return typeof value==='string'&&(MEDIA_GROUPS as readonly string[]).includes(value);}
export function mediaGroupTypes(group:MediaGroup):MediaAssetType[]|null{switch(group){case 'images':return ['image','graphic','logo','social'];case 'videos':return ['video','broadcast'];case 'audio':return ['audio'];case 'files':return ['document','other'];default:return null;}}
export const MEDIA_SMART_VIEWS=['all','missing_metadata','license_attention'] as const;
export type MediaSmartView=typeof MEDIA_SMART_VIEWS[number];
export function isMediaSmartView(value:unknown):value is MediaSmartView{return typeof value==='string'&&(MEDIA_SMART_VIEWS as readonly string[]).includes(value);}
