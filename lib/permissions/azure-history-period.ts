export type UsagePeriodMode='weekly'|'monthly';
export const MAX_HISTORY_OFFSET=3;
const DAY=86400000;
export function usagePeriod(today:string,mode:UsagePeriodMode,offset:number){
 if(!/^\d{4}-\d{2}-\d{2}$/.test(today)||!Number.isInteger(offset)||offset<0||offset>MAX_HISTORY_OFFSET)throw Error('Invalid usage period');
 const now=new Date(today+'T00:00:00Z');
 let start:Date,end:Date;
 if(mode==='weekly'){
  end=new Date(now.getTime()-offset*7*DAY);start=new Date(end.getTime()-6*DAY);
 }else{
  start=new Date(Date.UTC(now.getUTCFullYear(),now.getUTCMonth()-offset,1));
  const monthEnd=new Date(Date.UTC(start.getUTCFullYear(),start.getUTCMonth()+1,0));
  end=monthEnd<now?monthEnd:now;
 }
 return Array.from({length:Math.floor((end.getTime()-start.getTime())/DAY)+1},(_,i)=>new Date(start.getTime()+i*DAY).toISOString().slice(0,10));
}
