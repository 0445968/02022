import {editorialSpec,validEditorialBody} from './editorial-formats.ts';
import {editorialMedia,hasEditorialMedia,isMediaFormat,stripEditorialMedia,validEditorialMedia,withEditorialMedia} from './editorial-media.ts';
import {editorialRelationships,stripEditorialRelationships,validEditorialRelationships,withEditorialRelationships} from './editorial-relationships.ts';
const obj=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==='object'&&!Array.isArray(v);
export function isRecordingDocument(body:unknown){return validEditorialBody(body)&&isMediaFormat(editorialSpec(body).format);}
function canonical(v:unknown):unknown{if(Array.isArray(v))return v.map(canonical);if(obj(v))return Object.fromEntries(Object.keys(v).sort().map(k=>[k,canonical(v[k])]));return v;}
/** Private response must match the exact public snapshot after stripping refs. */
export function parseRecordingRestoreBody(raw:unknown,expected:unknown):Record<string,unknown>{
 if(!obj(raw)||!obj(expected)||!isRecordingDocument(raw)||!isRecordingDocument(expected)||!validEditorialMedia(raw)||!validEditorialRelationships(raw))throw Error('Invalid recording history');
 const refs=editorialMedia(raw);
 if(!refs.primary||!refs.cover||hasEditorialMedia(expected)||JSON.stringify(canonical(stripEditorialRelationships(stripEditorialMedia(raw))))!==JSON.stringify(canonical(expected)))throw Error('Recording history does not match saved version');
 return raw;
}
/** Replace selections only, never overwrite working prose or format. */
export function applyRecordingSelections(working:Record<string,unknown>,source:Record<string,unknown>):Record<string,unknown>{
 if(!isRecordingDocument(working)||!isRecordingDocument(source)||editorialSpec(working).format!==editorialSpec(source).format)return working;
 const media=editorialMedia(source),relationships=editorialRelationships(source);
 if(!media.primary||!media.cover)return working;
 // Series metadata is legal only for an episode; preserve the current treatment.
 return withEditorialRelationships(withEditorialMedia(working,media),{...relationships,series:editorialSpec(working).treatment==='episode'?relationships.series:undefined});
}
