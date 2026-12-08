import {NextResponse} from 'next/server';
import {readDraftRequest,DraftHttpError} from '@/lib/permissions/assigned-draft-http';
import {audioId,AUDIO_RIGHTS,parseAudioReserve} from '@/lib/permissions/article-audio';
import {readAudioInventory,reserveAudio,finishAudio,reviewAudio,previewAudio} from '@/lib/services/article-audio';
export const dynamic='force-dynamic';
const reply=(data:unknown,status=200)=>NextResponse.json(data,{status,headers:{'Cache-Control':'private, no-store','Referrer-Policy':'no-referrer'}});
const failure=(e:unknown)=>reply({error:'Audio unavailable or result uncertain'},e instanceof DraftHttpError?e.status:503);
export async function GET(request:Request){try{const id=new URL(request.url).searchParams.get('preview');return reply(id?await previewAudio(id):await readAudioInventory());}catch(e){return failure(e);}}
export async function POST(request:Request){
 try{
  const raw=await readDraftRequest(request);if(!raw||typeof raw!=='object'||Array.isArray(raw))return reply({error:'Invalid request'},422);
  const r=raw as Record<string,unknown>;
  if(r.action==='reserve'){let input;try{input=parseAudioReserve(r);}catch{return reply({error:'Invalid audio'},422);}return reply(await reserveAudio(input),201);}
  if(!audioId(r.id))return reply({error:'Invalid id'},422);
  if(r.action==='finish'){await finishAudio(r.id);return reply({ok:true});}
  if(r.action==='approve'||r.action==='reject'){
   const nullable=(v:unknown,max:number)=>v===null||typeof v==='string'&&v.length<=max;
   const date=(v:unknown)=>v===null||typeof v==='string'&&v.length<=64&&Number.isFinite(Date.parse(v));
   if(typeof r.note!=='string'||r.note.trim().length<10||r.note.length>4000||!nullable(r.license,250)||!date(r.expires)||!date(r.embargo)||(r.action==='approve'&&!AUDIO_RIGHTS.some(x=>x===r.rights)))return reply({error:'Invalid rights decision'},422);
   await reviewAudio(r.id,{action:r.action,rights:r.action==='approve'?r.rights as string:null,note:r.note.trim(),license:r.license as string|null,expires:r.expires as string|null,embargo:r.embargo as string|null});return reply({ok:true});
  }
  return reply({error:'Invalid action'},422);
 }catch(e){return failure(e);}
}
