/** Server-only future adapter boundary; never wired to environment, browser or live route.
 * Caller must enforce authorized durable reservation before invoking.
 * Microsoft Translator REST v3, custom Azure resource endpoint, explicit locales.
 * Injected fetch makes tests entirely offline. No default fetch, retries or redirects.
 */
import type {TranslationLocale} from './story-translation-contract.ts';
type Batch={body:{Text:string}[]};
type Config={approved:boolean;resourceName:string;region:string;key:string;timeoutMs:number};
type FetchPort=(url:string,init:RequestInit)=>Promise<Response>;
const MAX_RESPONSE=1024*1024;
const safe=(x:unknown):x is string=>typeof x==='string'&&x.trim().length>0&&x.length<=5000&&!/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(x);
export function createAzureTranslationTransport(config:Config,fetchPort:FetchPort){
 if(!config||config.approved!==true||typeof fetchPort!=='function'||!/^[a-z0-9](?:[a-z0-9-]{1,62})[a-z0-9]$/.test(config.resourceName)||!/^[a-z0-9]{2,40}$/.test(config.region)||typeof config.key!=='string'||!/^[A-Za-z0-9_-]{20,256}$/.test(config.key)||!Number.isInteger(config.timeoutMs)||config.timeoutMs<100||config.timeoutMs>15000)throw Error('Translation transport unavailable');
 const endpoint='https://'+config.resourceName+'.cognitiveservices.azure.com/translator/text/v3.0/translate';
 const {key,region,timeoutMs}=config;
 return async(batch:Batch,from:TranslationLocale,to:TranslationLocale):Promise<unknown>=>{
  if((from!=='en'&&from!=='es')||(to!=='en'&&to!=='es')||from===to||!batch||!Array.isArray(batch.body)||batch.body.length<1||batch.body.length>25||!batch.body.every(v=>v&&typeof v==='object'&&Object.keys(v).length===1&&safe(v.Text))||batch.body.reduce((n,v)=>n+v.Text.length,0)>5000)throw Error('Invalid translation batch');
  const url=new URL(endpoint);url.searchParams.set('api-version','3.0');url.searchParams.set('from',from);url.searchParams.set('to',to);url.searchParams.set('textType','plain');
  const abort=new AbortController();const timer=setTimeout(()=>abort.abort(),timeoutMs);
  try{
   const response=await fetchPort(url.toString(),{method:'POST',redirect:'error',cache:'no-store',signal:abort.signal,headers:{'Content-Type':'application/json; charset=UTF-8','Accept':'application/json','Ocp-Apim-Subscription-Key':key,'Ocp-Apim-Subscription-Region':region},body:JSON.stringify(batch.body)});
   if(!response.ok||response.redirected||!response.body||!/^application\/json(?:\s*;|$)/i.test(response.headers.get('content-type')??''))throw Error();
   const length=response.headers.get('content-length');if(length!==null&&(!/^\d+$/.test(length)||Number(length)>MAX_RESPONSE))throw Error();
   const reader=response.body.getReader();const chunks:Uint8Array[]=[];let count=0;
   try{while(true){const {value,done}=await reader.read();if(done)break;count+=value.byteLength;if(count>MAX_RESPONSE){abort.abort();await reader.cancel();throw Error();}chunks.push(value);}}finally{reader.releaseLock();}
   const bytes=new Uint8Array(count);let offset=0;for(const c of chunks){bytes.set(c,offset);offset+=c.byteLength;}
   return JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes)) as unknown;
  }catch{throw Error('Translation provider unavailable');}finally{clearTimeout(timer);}
 };
}
