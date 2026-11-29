import {DRAFT_UUID} from './assigned-draft-contract';
export type DirectConversation={id:string;name:string;pinned:boolean;activity:string;unread:number;canSend:boolean};
export type DirectMessage={id:string;body:string;mine:boolean;sentAt:string};
export type DirectInbox={conversations:DirectConversation[];peers:{id:string;name:string}[];messages:DirectMessage[];selected:string|null;canSend:boolean};
export type DirectCommand={action:'start'|'send'|'pin'|'read';id:string|null;peer:string|null;message:string|null;body:string|null;pinned:boolean|null;readMessage:string|null};
const uuid=(v:unknown):v is string=>typeof v==='string'&&DRAFT_UUID.test(v);
const date=(v:unknown):v is string=>typeof v==='string'&&Number.isFinite(Date.parse(v));
const name=(v:unknown):v is string=>typeof v==='string'&&v.length>0&&v.length<=120;
const body=(v:unknown):v is string=>typeof v==='string'&&v.trim().length>0&&v.length<=4000&&!v.includes('\u0000');
function obj(v:unknown,keys:string[]){if(!v||typeof v!=='object'||Array.isArray(v)||Object.keys(v).length!==keys.length||!keys.every(k=>Object.prototype.hasOwnProperty.call(v,k)))throw Error('Invalid fields');return v as Record<string,unknown>;}
export function parseDirectCommand(raw:unknown):DirectCommand{
 const r=obj(raw,['action','id','peer','message','body','pinned','readMessage']);
 const base={id:null,peer:null,message:null,body:null,pinned:null,readMessage:null};
 if(r.action==='start'&&uuid(r.peer)&&r.id===null&&r.message===null&&r.body===null&&r.pinned===null&&r.readMessage===null)return {...base,action:'start',peer:r.peer};
 if(r.peer===null&&uuid(r.id)){
  if(r.action==='send'&&uuid(r.message)&&body(r.body)&&r.pinned===null&&r.readMessage===null)return {...base,action:'send',id:r.id,message:r.message,body:r.body.trim()};
  if(r.action==='pin'&&typeof r.pinned==='boolean'&&r.message===null&&r.body===null&&r.readMessage===null)return {...base,action:'pin',id:r.id,pinned:r.pinned};
  if(r.action==='read'&&uuid(r.readMessage)&&r.message===null&&r.body===null&&r.pinned===null)return {...base,action:'read',id:r.id,readMessage:r.readMessage};
 }
 throw Error('Invalid command');
}
export function parseDirectInbox(raw:unknown):DirectInbox{
 const r=obj(raw,['conversations','peers','messages','selected','canSend']);
 if(!Array.isArray(r.conversations)||r.conversations.length>100||!Array.isArray(r.peers)||r.peers.length>200||!Array.isArray(r.messages)||r.messages.length>51||(r.selected!==null&&!uuid(r.selected))||typeof r.canSend!=='boolean')throw Error('Invalid inbox');
 const conversations=r.conversations.map(v=>{const x=obj(v,['id','name','pinned','activity','unread','canSend']);if(!uuid(x.id)||!name(x.name)||typeof x.pinned!=='boolean'||!date(x.activity)||typeof x.unread!=='number'||!Number.isSafeInteger(x.unread)||x.unread<0||typeof x.canSend!=='boolean')throw Error('Invalid conversation');return x as DirectConversation;});
 const peers=r.peers.map(v=>{const x=obj(v,['id','name']);if(!uuid(x.id)||!name(x.name))throw Error('Invalid peer');return x as {id:string;name:string};});
 const messages=r.messages.map(v=>{const x=obj(v,['id','body','mine','sentAt']);if(!uuid(x.id)||!body(x.body)||typeof x.mine!=='boolean'||!date(x.sentAt))throw Error('Invalid message');return x as DirectMessage;});
 return {conversations,peers,messages,selected:r.selected,canSend:r.canSend};
}
