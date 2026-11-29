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
 if(body.type!=='doc'||!obj(body.attrs)||!Object.prototype.hasOwnProperty.call(body.attrs,'articleLayout'))return body;
 const attrs={...body.attrs};delete attrs.articleLayout;
 const next={...body};if(Object.keys(attrs).length)next.attrs=attrs;else delete next.attrs;return next;
}
export function withArticleLayout(body:Record<string,unknown>,layout:ArticleLayout):Record<string,unknown>{
 if(!isArticleLayout(layout))throw Error('Invalid layout');
 const clean=withoutArticleLayout(body);
 const doc=clean.type==='doc'?clean:{type:'doc',content:[{type:'paragraph'}]};
 if(layout==='standard')return doc;
 return {...doc,attrs:{...(obj(doc.attrs)?doc.attrs:{}),articleLayout:layout}};
}
/** Tiptap operates only on editable content. Preserve the current root layout
 * in its emitted document without altering paragraph/inline metadata. */
export function preserveArticleLayout(previous:unknown,next:Record<string,unknown>){
 return withArticleLayout(next,articleLayout(previous));
}
