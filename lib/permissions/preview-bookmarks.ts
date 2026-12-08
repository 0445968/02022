import {parseQuickLinks,parseQuickLinkMutation,type QuickLinks,type QuickLinkMutation} from './quick-links.ts';
export const EMPTY_PREVIEW_BOOKMARKS:QuickLinks={canManageShared:false,items:[]};
export function readPreviewBookmarks(raw:string|null):QuickLinks{
 if(!raw)return EMPTY_PREVIEW_BOOKMARKS;
 const data=parseQuickLinks(JSON.parse(raw));
 if(data.canManageShared||data.items.some(i=>i.scope!=='personal'))throw Error('Invalid preview bookmarks');
 return data;
}
export function changePreviewBookmark(data:QuickLinks,raw:QuickLinkMutation):QuickLinks{
 const current=readPreviewBookmarks(JSON.stringify(data)),command=parseQuickLinkMutation(raw);
 if(command.scope!=='personal')throw Error('Only personal preview bookmarks are supported');
 if(command.action==='reorder'){
  if(command.items.length!==current.items.length)throw Error('Refresh before retrying');
  const items=command.items.map(i=>{const old=current.items.find(x=>x.id===i.id&&x.revision===i.revision);if(!old)throw Error('Refresh before retrying');return {...old,revision:old.revision+1};});
  return parseQuickLinks({canManageShared:false,items});
 }
 const {action,...item}=command;
 const existing=current.items.find(i=>i.id===item.id);
 if(action==='create'){
  if(existing||current.items.length>=12)throw Error('Link limit reached');
  return parseQuickLinks({canManageShared:false,items:[...current.items,{...item,revision:1}]});
 }
 if(!existing||existing.revision!==item.revision)throw Error('Refresh before retrying');
 return parseQuickLinks({canManageShared:false,items:action==='delete'?current.items.filter(i=>i.id!==item.id):current.items.map(i=>i.id===item.id?{...item,revision:item.revision+1}:i)});
}
