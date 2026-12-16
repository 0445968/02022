/** Captures a decoded local video frame, not a remote cross-origin canvas. */
export function coverDimensions(width:number,height:number,max=1600){
 if(!Number.isFinite(width)||!Number.isFinite(height)||width<1||height<1||!Number.isFinite(max)||max<1)throw Error('Video frame unavailable');
 const scale=Math.min(1,max/Math.max(width,height));
 return {width:Math.max(1,Math.round(width*scale)),height:Math.max(1,Math.round(height*scale))};
}
export async function captureVideoCover(video:HTMLVideoElement):Promise<File>{
 if(video.seeking||video.readyState<2)throw Error('Wait for the video frame to load.');
 const size=coverDimensions(video.videoWidth,video.videoHeight);
 const canvas=document.createElement('canvas');canvas.width=size.width;canvas.height=size.height;
 const ctx=canvas.getContext('2d');if(!ctx)throw Error('Frame capture is unavailable.');
 ctx.drawImage(video,0,0,size.width,size.height);
 const blob=await new Promise<Blob>((resolve,reject)=>canvas.toBlob(b=>b?resolve(b):reject(Error('Could not capture frame')),'image/jpeg',0.9));
 return new File([blob],'video-cover-'+Math.round(video.currentTime*1000)+'.jpg',{type:'image/jpeg'});
}
