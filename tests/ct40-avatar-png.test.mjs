import test from 'node:test';
import assert from 'node:assert/strict';
import {deflateSync,inflateSync} from 'node:zlib';
import {canonicalReaderAvatarPng} from '../lib/permissions/reader-avatar-png.ts';
function crc32(bytes){let c=0xffffffff;for(const b of bytes){c^=b;for(let j=0;j<8;j++)c=(c&1)?0xedb88320^(c>>>1):c>>>1;}return(c^0xffffffff)>>>0;}
function chunk(type,payload){const b=Buffer.alloc(12+payload.length);b.writeUInt32BE(payload.length,0);b.write(type,4,'ascii');payload.copy(b,8);b.writeUInt32BE(crc32(b.subarray(4,-4)),b.length-4);return b;}
const sig=Buffer.from('89504e470d0a1a0a','hex');
function fixture({channels=4,extra=0,filter=0,width=256}={}){const h=Buffer.alloc(13);h.writeUInt32BE(width);h.writeUInt32BE(256,4);h[8]=8;h[9]=channels===4?6:2;const stride=1+256*channels;const raw=Buffer.alloc(stride*256+extra);raw[0]=filter;raw[1]=124;return {raw,png:Buffer.concat([sig,chunk('IHDR',h),chunk('tEXt',Buffer.from('Description\0private metadata')),chunk('IDAT',deflateSync(raw)),chunk('IEND',Buffer.alloc(0))])};}
test('canonicalizes RGB and RGBA PNGs, strips metadata, preserves scanlines and is idempotent',()=>{for(const channels of [3,4]){const {raw,png}=fixture({channels});const result=canonicalReaderAvatarPng(png);assert.ok(!result.includes(Buffer.from('private metadata')));assert.equal(result.toString('ascii',37,41),'IDAT');assert.deepEqual(inflateSync(result.subarray(41,result.length-16)),raw);assert.deepEqual(canonicalReaderAvatarPng(result),result);}});
test('rejects invalid CRC, trailing bytes, raster overflow, invalid filter and wrong dimensions',()=>{const {png}=fixture();const bad=Buffer.from(png);bad[bad.length-1]^=1;for(const candidate of [bad,Buffer.concat([png,Buffer.from('tail')]),fixture({extra:1}).png,fixture({filter:5}).png,fixture({width:257}).png])assert.throws(()=>canonicalReaderAvatarPng(candidate));});
