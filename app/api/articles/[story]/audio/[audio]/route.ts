import {NextResponse} from 'next/server';
import {publicAudioBytes,publicAudioMetadata} from '@/lib/services/article-audio-playback';
import {audioRange} from '@/lib/permissions/audio-range';
export const dynamic='force-dynamic';
export const runtime='nodejs';
const base={'Cache-Control':'private, no-store, max-age=0','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer'};
export async function GET(request:Request,{params}:{params:Promise<{story:string;audio:string}>}){
 try{
  const {story,audio}=await params;
  if(new URL(request.url).searchParams.get('metadata')==='1'){const data=await publicAudioMetadata(story,audio);return data?NextResponse.json(data,{headers:base}):new Response(null,{status:404,headers:base});}
  const r=await publicAudioBytes(story,audio);if(!r)return new Response(null,{status:404,headers:base});
  const header=request.headers.get('range'),part=audioRange(header,r.bytes.length);
  if(!part)return new Response(null,{status:416,headers:{...base,'Content-Range':'bytes */'+r.bytes.length,'Accept-Ranges':'bytes'}});
  const slice=r.bytes.slice(part.start,part.end+1);
  const stream=new ReadableStream<Uint8Array>({start(c){for(let i=0;i<slice.length;i+=65536)c.enqueue(slice.subarray(i,i+65536));c.close();}});
  return new Response(stream,{status:header===null?200:206,headers:{...base,'Content-Type':r.mime,'Content-Length':String(slice.length),'Accept-Ranges':'bytes',...(header===null?{}:{'Content-Range':'bytes '+part.start+'-'+part.end+'/'+r.bytes.length})}});
 }catch{return new Response(null,{status:404,headers:base});}
}
