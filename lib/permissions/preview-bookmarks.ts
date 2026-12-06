import {parseQuickLinks,parseQuickLinkCommand,type QuickLinks,type QuickLinkCommand} from './quick-links.ts';
export const EMPTY_PREVIEW_BOOKMARKS:QuickLinks={canManageShared:false,items:[]};
export function readPreviewBookmarks(raw:string|null):QuickLinks{
 if(!raw)return EMPTY_PREVIEW_BOOKMARKS;
 const data=parseQuickLinks(JSON.parse(raw));
 if(data.canManageShared||data.items.some(i=>i.scope!=='personal'))throw Error('Invalid preview bookmarks');
 return data;
}
export function changePreviewBookmark(data:QuickLinks,raw:QuickLinkCommand):QuickLinks{
 const current=readPreviewBookmarks(JSON.stringify(data)),command=parseQuickLinkCommand(raw);
 if(command.scope!=='personal')throw Error('Only personal preview bookmarks are supported');
 const {action,...item}=command;
 const existing=current.items.find(i=>i.id===item.id);
 if(action==='create'){
  if(existing||current.items.length>=12)throw Error('Link limit reached');
  return parseQuickLinks({canManageShared:false,items:[...current.items,{...item,revision:1}]});
 }
 if(!existing||existing.revision!==item.revision)throw Error('Refresh before retrying');
 return parseQuickLinks({canManageShared:false,items:action==='delete'?current.items.filter(i=>i.id!==item.id):current.items.map(i=>i.id===item.id?{...item,revision:item.revision+1}:i)});
}
