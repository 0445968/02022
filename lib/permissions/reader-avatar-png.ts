import {deflateSync,inflateSync} from 'node:zlib';
const SIGNATURE=Buffer.from('89504e470d0a1a0a','hex');
const LIMIT=300000;
const CRC_TABLE=Array.from({length:256},(_,n)=>{let c=n;for(let i=0;i<8;i++)c=(c&1)?0xedb88320^(c>>>1):c>>>1;return c>>>0;});
function crc32(bytes:Buffer){let crc=0xffffffff;for(const b of bytes)crc=CRC_TABLE[(crc^b)&255]^(crc>>>8);return (crc^0xffffffff)>>>0;}
function chunk(kind:string,payload:Buffer){const type=Buffer.from(kind,'ascii'),result=Buffer.alloc(payload.length+12);result.writeUInt32BE(payload.length,0);type.copy(result,4);payload.copy(result,8);result.writeUInt32BE(crc32(result.subarray(4,8+payload.length)),8+payload.length);return result;}
/** Decode a bounded RGB/RGBA 256px PNG scanline stream, strip all ancillary
 * chunks, and emit only IHDR, one IDAT, and IEND. No original file metadata. */
export function canonicalReaderAvatarPng(input:Uint8Array){
 const bytes=Buffer.from(input);if(bytes.length<64||bytes.length>LIMIT||!bytes.subarray(0,8).equals(SIGNATURE))throw Error('Invalid PNG');
 let pos=8,header:Buffer|undefined,ended=false,idatClosed=false;const idat:Buffer[]=[];
 while(pos<bytes.length){
  if(bytes.length-pos<12)throw Error('Invalid chunk');const size=bytes.readUInt32BE(pos),end=pos+12+size;if(end>bytes.length)throw Error('Invalid chunk length');
  const type=bytes.toString('ascii',pos+4,pos+8),payload=bytes.subarray(pos+8,end-4);if(!/^[A-Za-z]{4}$/.test(type)||crc32(bytes.subarray(pos+4,end-4))!==bytes.readUInt32BE(end-4))throw Error('Invalid chunk CRC');
  if(type==='IHDR'){if(pos!==8||size!==13||header)throw Error('Invalid IHDR');header=payload;if(header.readUInt32BE(0)!==256||header.readUInt32BE(4)!==256||header[8]!==8||![2,6].includes(header[9])||header[10]!==0||header[11]!==0||header[12]!==0)throw Error('Unsupported PNG');}
  else if(!header)throw Error('Missing IHDR');
  else if(type==='IDAT'){if(idatClosed||!size)throw Error('Invalid IDAT');idat.push(payload);}
  else if(type==='IEND'){if(size!==0||!idat.length||end!==bytes.length)throw Error('Invalid IEND');ended=true;break;}
  else{if(type.charCodeAt(0)<97)throw Error('Unsupported critical chunk');if(idat.length)idatClosed=true;}
  pos=end;
 }
 if(!header||!ended)throw Error('Incomplete PNG');
 const stride=1+256*(header[9]===6?4:3),length=stride*256;
 const scanlines=inflateSync(Buffer.concat(idat),{maxOutputLength:length});if(scanlines.length!==length)throw Error('Invalid raster length');
 for(let i=0;i<scanlines.length;i+=stride)if(scanlines[i]>4)throw Error('Invalid scanline filter');
 const result=Buffer.concat([SIGNATURE,chunk('IHDR',header),chunk('IDAT',deflateSync(scanlines,{level:9})),chunk('IEND',Buffer.alloc(0))]);if(result.length>LIMIT)throw Error('Picture too large');return result;
}
