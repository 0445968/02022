// Count elapsed media playback, not seek jumps or time spent paused.
export type PlaybackMetrics={seconds:number;played:boolean;completed:boolean};
export function createPlaybackMeter(){
 let last:{media:number;wall:number}|null=null,seconds=0,played=false,completed=false;
 return {
  resetClock(){last=null;},
  sample(media:number,wall:number,rate:number,active:boolean){
   if(!active||!Number.isFinite(media)||media<0||!Number.isFinite(wall)||!Number.isFinite(rate)||rate<=0||rate>4){last=null;return;}
   if(last){const elapsed=(wall-last.wall)/1000,delta=media-last.media;if(elapsed>0&&elapsed<=5&&delta>=0&&delta<=elapsed*rate+0.35)seconds+=Math.min(delta,elapsed*rate);}
   last={media,wall};if(seconds>=5)played=true;
  },
  finish(duration:number){if(Number.isFinite(duration)&&duration>0&&played&&seconds>=duration*0.9)completed=true;},
  snapshot():PlaybackMetrics{return {seconds:Math.floor(seconds),played,completed};}
 };
}
