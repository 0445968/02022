import {stripEditorialRelationships,preserveEditorialRelationships} from './editorial-relationships.ts';
import {stripEditorialBlocks,preserveEditorialBlocks} from './editorial-blocks.ts';
import {stripEditorialMedia,preserveEditorialMedia} from './editorial-media.ts';
import {stripEditorialSpec,preserveEditorialSpec} from './editorial-formats.ts';
/** Article presentation is stored inside the existing versioned body JSON.
 * No new unversioned column or arbitrary CSS/HTML is accepted. */
export const ARTICLE_LAYOUTS=[['standard','Standard','Estándar'],['focused','Focused reading','Lectura enfocada'],['wide','Wide feature','Reportaje amplio']] as const;
export type ArticleLayout=typeof ARTICLE_LAYOUTS[number][0];
const obj=(x:unknown):x is Record<string,unknown>=>!!x&&typeof x==='object'&&!Array.isArray(x);
export function isArticleLayout(x:unknown):x is ArticleLayout{return ARTICLE_LAYOUTS.some(([k])=>k===x);}
export function articleLayout(body:unknown):ArticleLayout{
 return obj(body)&&body.type==='doc'&&obj(body.attrs)&&isArticleLayout(body.attrs.articleLayout)?body.attrs.articleLayout:'standard';
}
export function withoutArticleLayout(body:Record<string,unknown>):Record<string,unknown>{
 body=stripEditorialRelationships(stripEditorialBlocks(stripEditorialMedia(stripEditorialSpec(body))));
 if(body.type!=='doc'||!obj(body.attrs)||!('articleLayout' in body.attrs||'articleAudioId' in body.attrs))return body;
 const attrs={...body.attrs};delete attrs.articleLayout;delete attrs.articleAudioId;
 const next={...body};if(Object.keys(attrs).length)next.attrs=attrs;else delete next.attrs;return next;
}
export function withArticleLayout(body:Record<string,unknown>,layout:ArticleLayout):Record<string,unknown>{
 if(!isArticleLayout(layout))throw Error('Invalid layout');
 const clean=preserveEditorialRelationships(body,preserveEditorialBlocks(body,preserveEditorialMedia(body,preserveEditorialSpec(body,withArticleAudio(withoutArticleLayout(body),articleAudioId(body))))));
 const doc=clean.type==='doc'?clean:{type:'doc',content:[{type:'paragraph'}]};
 if(layout==='standard')return doc;
 return {...doc,attrs:{...(obj(doc.attrs)?doc.attrs:{}),articleLayout:layout}};
}
/** Tiptap operates only on editable content. Preserve the current root layout
 * in its emitted document without altering paragraph/inline metadata. */
export function preserveArticleLayout(previous:unknown,next:Record<string,unknown>){
 return preserveEditorialRelationships(previous,preserveEditorialBlocks(previous,preserveEditorialMedia(previous,preserveEditorialSpec(previous,withArticleAudio(withArticleLayout(stripEditorialRelationships(stripEditorialBlocks(stripEditorialMedia(stripEditorialSpec(next)))),articleLayout(previous)),articleAudioId(previous))))));
}

const audioUuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export function articleAudioId(body:unknown):string|null{
 return obj(body)&&body.type==='doc'&&obj(body.attrs)&&typeof body.attrs.articleAudioId==='string'&&audioUuid.test(body.attrs.articleAudioId)?body.attrs.articleAudioId.toLowerCase():null;
}
export function withArticleAudio(body:Record<string,unknown>,id:string|null):Record<string,unknown>{
 if(id!==null&&!audioUuid.test(id))throw Error('Invalid audio ID');
 const doc=body.type==='doc'?body:{type:'doc',content:[{type:'paragraph'}]};
 const attrs=obj(doc.attrs)?{...doc.attrs}:{};
 delete attrs.articleAudioId;if(id!==null)attrs.articleAudioId=id.toLowerCase();
 const next={...doc};if(Object.keys(attrs).length)next.attrs=attrs;else delete next.attrs;
 return next;
}
