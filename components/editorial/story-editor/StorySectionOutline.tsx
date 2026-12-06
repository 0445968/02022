'use client';
import type {Editor} from '@tiptap/react';
import {TextSelection} from '@tiptap/pm/state';
import {Heading2,Heading3} from 'lucide-react';
import {articleOutline} from '@/lib/permissions/article-outline';

export function StorySectionOutline({editor,editable,locale}:{editor:Editor;editable:boolean;locale:'en'|'es'}){
 const es=locale==='es',t=(en:string,sp:string)=>es?sp:en;
 const items=articleOutline(editor.getJSON());
 const positions:number[]=[];
 editor.state.doc.forEach((_node,offset)=>positions.push(offset+1));
 const cursor=editor.state.selection.from;
 function jump(index:number){
  if(editor.isDestroyed)return;
  let target:number|undefined;editor.state.doc.forEach((node,offset,i)=>{if(i===index&&node.type.name==='heading'&&[2,3].includes(node.attrs.level))target=offset+1;});
  if(target===undefined)return;
  const view=editor.view;
  view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc,target)).scrollIntoView());
  view.focus();
 }
 const active=items.filter(item=>(positions[item.index]??Infinity)<=cursor).at(-1)?.id;
 return <aside data-editor-outline className="min-w-0 self-start rounded-lg border border-border bg-white p-3 font-interface">
  <details open>
   <summary className="cursor-pointer text-sm font-semibold text-deep">{t('On this page','En esta página')}</summary>
   {editable&&<div className="mt-3 flex flex-wrap gap-1.5">
    <button type="button" aria-label={t('Section heading','Título de sección')} aria-pressed={editor.isActive('heading',{level:2})} onClick={()=>editor.chain().focus().setHeading({level:2}).run()} className="inline-flex items-center gap-1 rounded-md border border-border px-2 py-1.5 text-xs font-medium hover:bg-surface-muted focus-visible:ring-2 focus-visible:ring-ring"><Heading2 size={14} aria-hidden/>{t('Section','Sección')}</button>
    <button type="button" aria-label={t('Subsection heading','Título de subsección')} aria-pressed={editor.isActive('heading',{level:3})} onClick={()=>editor.chain().focus().setHeading({level:3}).run()} className="inline-flex items-center gap-1 rounded-md border border-border px-2 py-1.5 text-xs font-medium hover:bg-surface-muted focus-visible:ring-2 focus-visible:ring-ring"><Heading3 size={14} aria-hidden/>{t('Subsection','Subsección')}</button>
   </div>}
   <p className="mt-2 text-xs text-muted-foreground">{t('Place the cursor in a headline and choose Section or Subsection. The outline updates automatically.','Coloca el cursor en un título y elige Sección o Subsección. El índice se actualiza automáticamente.')}</p>
   {items.length?<ol className="mt-3 max-h-64 space-y-1 overflow-y-auto overscroll-contain">{items.map(item=><li key={item.id} className={item.depth?'pl-3':''}><button type="button" aria-current={active===item.id?'location':undefined} onMouseDown={event=>event.preventDefault()} onClick={()=>jump(item.index)} className={'block w-full break-words rounded-md px-2 py-1.5 text-left text-xs leading-snug focus-visible:ring-2 focus-visible:ring-ring '+(active===item.id?'bg-surface-muted font-semibold text-deep':'text-muted-foreground hover:bg-surface-muted hover:text-deep')}>{item.title}</button></li>)}</ol>:<p className="mt-3 text-xs text-muted-foreground">{t('No sections yet.','Aún no hay secciones.')}</p>}
  </details>
 </aside>;
}
