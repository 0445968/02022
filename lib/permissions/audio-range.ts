/** Bounded single HTTP byte-range parser. Multi-range is rejected. */
export function audioRange(header:string|null,size:number):{start:number;end:number}|null{
 if(!Number.isSafeInteger(size)||size<1)return null;
 if(header===null)return {start:0,end:size-1};
 const m=/^bytes=(\d{0,12})-(\d{0,12})$/.exec(header);if(!m||(!m[1]&&!m[2]))return null;
 if(!m[1]){const count=Number(m[2]);if(count<=0)return null;return {start:Math.max(0,size-count),end:size-1};}
 const start=Number(m[1]),end=m[2]?Math.min(size-1,Number(m[2])):size-1;
 return start<size&&end>=start?{start,end}:null;
}
