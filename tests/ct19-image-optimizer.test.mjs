import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import exifr from 'exifr';
const {parse}=exifr;
import {mapImageMetadata,fitImage,OPTIMIZED_MAX_BYTES,MAX_SOURCE_BYTES} from '../lib/services/image-optimizer.ts';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
test('image metadata precedence and distinct title/caption/photographer',()=>{
 const m=mapImageMetadata({iptc:{Headline:'News headline',Caption:'Agency caption',Credit:'Agency','By-line':'Photographer','Copyright Notice':'Rights holder'},xmp:{description:'Fallback'},ifd0:{Artist:'EXIF name',Copyright:'EXIF rights'}});
 assert.deepEqual(m,{headline:'News headline',caption:'Agency caption',credit:'Agency',copyrightHolder:'Rights holder',photographer:'Photographer',sourceName:''});
 assert.equal(mapImageMetadata({xmp:{description:{'x-default':'Default caption'},creator:['A','B']}}).caption,'Default caption');
 assert.equal(mapImageMetadata({ifd0:{ImageDescription:'Fallback',Artist:'Author',Copyright:'Owner'}}).copyrightHolder,'Owner');
 assert.equal(mapImageMetadata({gps:{latitude:4,longitude:-81}}).caption,'');
});
test('raw EXIF fixture maps actual parser results before image transformation',async()=>{
 const entries=[[0x010e,'Test embedded caption'],[0x013b,'Test photographer'],[0x8298,'Test copyright']];
 const start=8+2+entries.length*12+4;
 const strings=entries.map(([,v])=>Buffer.from(v+'\0','ascii'));
 const tiff=Buffer.alloc(start+strings.reduce((n,s)=>n+s.length,0));
 tiff.write('II');tiff.writeUInt16LE(42,2);tiff.writeUInt32LE(8,4);tiff.writeUInt16LE(entries.length,8);
 let offset=start;entries.forEach(([tag],i)=>{const p=10+i*12;const value=strings[i];tiff.writeUInt16LE(tag,p);tiff.writeUInt16LE(2,p+2);tiff.writeUInt32LE(value.length,p+4);tiff.writeUInt32LE(offset,p+8);value.copy(tiff,offset);offset+=value.length;});
 const m=mapImageMetadata(await parse(tiff,{tiff:true,ifd0:{},exif:true,gps:false,iptc:true,xmp:true,mergeOutput:false}));
 assert.equal(m.caption,'Test embedded caption');
 assert.equal(m.photographer,'Test photographer');
 assert.equal(m.copyrightHolder,'Test copyright');
});
test('dimensions and safe size targets',()=>{
 assert.deepEqual(fitImage(6000,4000),{width:2400,height:1600});
 assert.deepEqual(fitImage(800,1600),{width:800,height:1600});
 assert.deepEqual(fitImage(3000,6000),{width:1200,height:2400});
 assert.throws(()=>fitImage(12000,12000));assert.throws(()=>fitImage(0,10));
 assert.ok(OPTIMIZED_MAX_BYTES<4500000&&MAX_SOURCE_BYTES>10*1024*1024);
});
test('confirmed optimized images alone enter existing public Library upload queue',()=>{
 const drawer=read('components/editorial/media-library/MediaUploadDrawer.tsx'),ui=read('components/editorial/media-library/BatchImageOptimizer.tsx'),core=read('lib/services/image-optimizer.ts'),route=read('app/api/media/upload/route.ts');
 assert.match(drawer,/files\.filter\(isOptimizableImage\)/);assert.match(drawer,/!isOptimizableImage\(file\)/);
 assert.match(drawer,/onUploadReady=\{acceptOptimized\}/);
 assert.match(drawer,/item\.optimized\?\.metadata\.headline/);assert.match(drawer,/formData\.append\('caption',m\.caption\)/);
 assert.match(ui,/await optimizeImage\(row\.source,c\.signal\)/);assert.doesNotMatch(ui,/\bfetch\(|XMLHttpRequest/);
 assert.match(core,/parse\(source,/);assert.match(core,/finally\{bitmap\.close\(\)/);
 assert.match(route,/privateDraftMediaEnabled\(\)/);assert.match(route,/mayUploadMedia\(user\)/);
 assert.match(route,/originalFileName,/);
});
