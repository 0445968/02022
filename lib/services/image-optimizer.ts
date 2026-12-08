/** Client-only image preflight; no upload or rights inference. */
import exifr from 'exifr';
const {parse}=exifr;
import {MAX_FILE_SIZE} from './media-config.ts';

export const OPTIMIZABLE_IMAGE_TYPES=['image/jpeg','image/png','image/webp','image/avif'] as const;
export const MAX_SOURCE_BYTES=50*1024*1024;
export const MAX_PIXELS=40_000_000;
// Multipart requests use the existing Vercel function; leave headroom below
// its standard 4.5 MB limit without requiring a beta/paid configuration.
export const OPTIMIZED_MAX_BYTES=Math.min(MAX_FILE_SIZE-1,4*1024*1024);
export type ImageMetadata={headline:string;caption:string;credit:string;copyrightHolder:string;photographer:string;sourceName:string};
export type OptimizedImage={file:File;originalName:string;originalBytes:number;width:number;height:number;metadata:ImageMetadata;metadataStatus:'extracted'|'missing'|'partial';warnings:string[]};
export const emptyImageMetadata=():ImageMetadata=>({headline:'',caption:'',credit:'',copyrightHolder:'',photographer:'',sourceName:''});
export function isOptimizableImage(file:File){return (OPTIMIZABLE_IMAGE_TYPES as readonly string[]).includes(file.type);}
function stringValue(value:unknown,depth=0):string{
 if(depth>5)return '';
 if(typeof value==='string')return value.split(String.fromCharCode(0)).join('').trim().slice(0,4000);
 if(Array.isArray(value))return value.map(v=>stringValue(v,depth+1)).filter(Boolean).join('; ').slice(0,4000);
 if(value&&typeof value==='object'){const v=value as Record<string,unknown>;return stringValue(v['x-default']??v['en']??v['es']??v['value']??v['#text']??v['_'],depth+1);}
 return '';
}
export function mapImageMetadata(raw:unknown):ImageMetadata{
 const data=raw&&typeof raw==='object'?raw as Record<string,unknown>:{};
 const section=(k:string)=>data[k]&&typeof data[k]==='object'?data[k] as Record<string,unknown>:{};
 const iptc=section('iptc'),xmp=section('xmp'),exif={...section('ifd0'),...section('exif')};
 const first=(...values:unknown[])=>values.map(v=>stringValue(v)).find(Boolean)??'';
 const photographer=first(iptc['By-line'],iptc.Byline,iptc.ByLine,xmp['dc:creator'],xmp.creator,exif.Artist);
 const sourceName=first(iptc.Source,xmp['photoshop:Source'],xmp.Source);
 return {headline:first(iptc.Headline,xmp['photoshop:Headline'],xmp.Headline,xmp['dc:title'],xmp.title),
 caption:first(iptc['Caption/Abstract'],iptc.Caption,iptc.CaptionAbstract,xmp['dc:description'],xmp.description,exif.ImageDescription),
 credit:first(iptc.Credit,xmp['photoshop:Credit'],xmp.Credit,photographer,sourceName),
 copyrightHolder:first(iptc['Copyright Notice'],iptc.CopyrightNotice,iptc.Copyright,xmp['dc:rights'],xmp.rights,exif.Copyright),
 photographer,sourceName};
}
export function fitImage(width:number,height:number,max=2400){
 if(!Number.isSafeInteger(width)||!Number.isSafeInteger(height)||width<1||height<1||width*height>MAX_PIXELS)throw Error('Image dimensions exceed the safe processing limit.');
 const scale=Math.min(1,max/Math.max(width,height));
 return {width:Math.max(1,Math.round(width*scale)),height:Math.max(1,Math.round(height*scale))};
}
const ascii=(v:Uint8Array,i:number,n:number)=>String.fromCharCode(...v.subarray(i,i+n));
/** Reject known animation and oversized headers before bitmap decode. */
function inspectContainer(v:Uint8Array,type:string){
 const d=new DataView(v.buffer,v.byteOffset,v.byteLength);
 const dims=(w:number,h:number)=>{fitImage(w,h);};
 if(type==='image/png'){
  if(v.length<33||ascii(v,1,3)!=='PNG')throw Error('Invalid PNG.');
  dims(d.getUint32(16),d.getUint32(20));
  for(let i=8;i+12<=v.length;){const n=d.getUint32(i),kind=ascii(v,i+4,4);if(n>v.length-i-12)throw Error('Invalid PNG chunk.');if(kind==='acTL')throw Error('Animated PNG is not converted.');i+=12+n;if(kind==='IEND')break;}
 }else if(type==='image/webp'){
  if(v.length<20||ascii(v,0,4)!=='RIFF'||ascii(v,8,4)!=='WEBP')throw Error('Invalid WebP.');
  for(let i=12;i+8<=v.length;){const kind=ascii(v,i,4),n=d.getUint32(i+4,true),p=i+8;if(n>v.length-p)throw Error('Invalid WebP chunk.');
   if(kind==='ANIM'||kind==='ANMF'||(kind==='VP8X'&&n>=10&&(v[p]&2)))throw Error('Animated WebP is not converted.');
   if(kind==='VP8X'&&n>=10)dims(1+v[p+4]+(v[p+5]<<8)+(v[p+6]<<16),1+v[p+7]+(v[p+8]<<8)+(v[p+9]<<16));
   else if(kind==='VP8 '&&n>=10)dims(d.getUint16(p+6,true)&16383,d.getUint16(p+8,true)&16383);
   else if(kind==='VP8L'&&n>=5){const b=d.getUint32(p+1,true);dims(1+(b&16383),1+((b>>>14)&16383));}
   i=p+n+(n%2);
  }
 }else if(type==='image/jpeg'){
  if(v.length<4||v[0]!==255||v[1]!==216)throw Error('Invalid JPEG.');
  let found=false;for(let i=2;i+4<=v.length;){if(v[i++]!==255)throw Error('Invalid JPEG marker.');while(v[i]===255)i++;const m=v[i++];if(m===218||m===217)break;if(m===1||(m>=208&&m<=215))continue;const n=d.getUint16(i);if(n<2||i+n>v.length)throw Error('Invalid JPEG segment.');if([192,193,194,195,197,198,199,201,202,203,205,206,207].includes(m)){if(n<8)throw Error('Invalid JPEG dimensions.');dims(d.getUint16(i+5),d.getUint16(i+3));found=true;break;}i+=n;}if(!found)throw Error('JPEG dimensions unavailable.');
 }else if(type==='image/avif'){
  if(v.length<16||ascii(v,4,4)!=='ftyp')throw Error('Invalid AVIF.');
  const n=d.getUint32(0);if(n<16||n>v.length)throw Error('Invalid AVIF brands.');
  for(let i=8;i+4<=n;i+=4)if(i!==12&&ascii(v,i,4)==='avis')throw Error('Animated AVIF is not converted.');
  // Image spatial extents occur in AVIF item properties. Reject unknown
  // dimensions rather than decoding an unbounded source.
  let found=false;for(let i=4;i+16<=v.length;i++){if(v[i]===105&&ascii(v,i,4)==='ispe'&&d.getUint32(i-4)>=20){dims(d.getUint32(i+8),d.getUint32(i+12));found=true;}}if(!found)throw Error('AVIF dimensions unavailable.');
 }
}
export async function optimizeImage(source:File,signal?:AbortSignal):Promise<OptimizedImage>{
 if(!isOptimizableImage(source)||source.size<=0||source.size>MAX_SOURCE_BYTES)throw Error('Unsupported image or source exceeds 50 MiB.');
 const abort=()=>{if(signal?.aborted)throw new DOMException('Cancelled','AbortError');};
 abort();const bytes=new Uint8Array(await source.arrayBuffer());inspectContainer(bytes,source.type);abort();
 let metadata=emptyImageMetadata(),metadataStatus:OptimizedImage['metadataStatus']='missing';const warnings:string[]=[];
 try{
  // exifr has no native RIFF parser. Read its original EXIF and XMP
  // chunks separately. WebP has no standalone standardized IPTC block.
  if(source.type==='image/webp'){
   const d=new DataView(bytes.buffer);let exif:unknown,xmp:Record<string,unknown>|undefined,partial=false;
   for(let i=12;i+8<=bytes.length;){const n=d.getUint32(i+4,true),p=i+8,kind=ascii(bytes,i,4);
    if(kind==='EXIF'){
     try{const skip=ascii(bytes,p,4)==='Exif'?6:0;exif=await parse(bytes.slice(p+skip,p+n),{tiff:true,ifd0:{},exif:true,gps:false,iptc:true,xmp:true,mergeOutput:false});}catch{partial=true;}
    }else if(kind==='XMP '){
     try{
      if(n>1024*1024)throw Error('XMP too large');
      const xml=new TextDecoder().decode(bytes.subarray(p,p+n));
      if(/<!DOCTYPE|<!ENTITY/i.test(xml))throw Error('Unsafe XML');
      const doc=new DOMParser().parseFromString(xml,'application/xml');
      if(doc.getElementsByTagName('parsererror').length)throw Error('Invalid XML');
      const dc='http://purl.org/dc/elements/1.1/',ps='http://ns.adobe.com/photoshop/1.0/',rdf='http://www.w3.org/1999/02/22-rdf-syntax-ns#';
      const value=(ns:string,key:string)=>{
       const node=doc.getElementsByTagNameNS(ns,key)[0];
       if(node){const list=Array.from(node.getElementsByTagNameNS(rdf,'li'));const preferred=list.find(item=>item.getAttributeNS('http://www.w3.org/XML/1998/namespace','lang')==='x-default');return preferred?.textContent??(list.length?list.map(item=>item.textContent??'').filter(Boolean).join('; '):node.textContent);}
       for(const item of Array.from(doc.getElementsByTagNameNS(rdf,'Description'))){const attr=item.getAttributeNS(ns,key);if(attr)return attr;}return '';
      };
      xmp={description:value(dc,'description'),title:value(dc,'title'),creator:value(dc,'creator'),rights:value(dc,'rights'),Credit:value(ps,'Credit'),Headline:value(ps,'Headline'),Source:value(ps,'Source')};
     }catch{partial=true;}
    }
    i=p+n+(n%2);
   }
   metadata=mapImageMetadata({...((exif&&typeof exif==='object')?exif:{}),...(xmp?{xmp}:{})});
   metadataStatus=partial?'partial':Object.values(metadata).some(Boolean)?'extracted':'missing';
   if(partial)warnings.push('Some WebP metadata could not be read; check attribution manually.');
  }else{
   metadata=mapImageMetadata(await parse(source,{tiff:true,ifd0:{},exif:true,gps:false,iptc:true,xmp:true,mergeOutput:false}));
   metadataStatus=Object.values(metadata).some(Boolean)?'extracted':'missing';
  }
 }catch{metadataStatus='partial';warnings.push('Embedded metadata could not be read completely. Review manually.');}
 abort();const bitmap=await createImageBitmap(source,{imageOrientation:'from-image'});const canvas=document.createElement('canvas');
 try{
  abort();let {width,height}=fitImage(bitmap.width,bitmap.height);
  const graphic=source.type==='image/png';const initial=graphic?0.92:0.82;
  const ctx=canvas.getContext('2d',{willReadFrequently:true});if(!ctx)throw Error('Canvas unavailable.');
  const encode=(mime:string,q:number)=>new Promise<Blob|null>(resolve=>canvas.toBlob(resolve,mime,q));
  for(let sizeStep=0;sizeStep<5;sizeStep++){
   abort();canvas.width=width;canvas.height=height;ctx.drawImage(bitmap,0,0,width,height);
   let mime='image/webp';let blob=await encode(mime,initial);abort();
   if(blob?.type!==mime){
    // Preserve transparency; never silently flatten an image.
    const rgba=ctx.getImageData(0,0,width,height).data;let transparent=false;for(let i=3;i<rgba.length;i+=4){if(rgba[i]!==255){transparent=true;break;}}
    if(transparent){mime='image/png';blob=await encode(mime,initial);}else{mime='image/jpeg';blob=await encode(mime,initial);}
   }
   for(let q=initial-0.10;blob&&blob.size>=OPTIMIZED_MAX_BYTES&&mime!=='image/png'&&q>=0.45;q-=0.10){abort();blob=await encode(mime,q);}
   if(blob&&blob.type===mime&&blob.size>0&&blob.size<OPTIMIZED_MAX_BYTES){
    if(sizeStep>0)warnings.push('Additional downscaling was required to fit the upload limit.');
    if(mime!=='image/webp')warnings.push('WebP unavailable; used '+mime+' instead.');
    const ext=mime==='image/webp'?'webp':mime==='image/jpeg'?'jpg':'png';
    const file=new File([blob],source.name.replace(/\.[^.]+$/,'')+'.'+ext,{type:mime,lastModified:source.lastModified});
    return {file,originalName:source.name,originalBytes:source.size,width,height,metadata,metadataStatus,warnings};
   }
   width=Math.max(1,Math.floor(width*0.8));height=Math.max(1,Math.floor(height*0.8));
  }
  throw Error('Could not encode a valid image below the upload limit.');
 }finally{bitmap.close();canvas.width=0;canvas.height=0;}
}
