export type DailyUsagePoint={day:string;value:number|null};
export function parseDailyUsage(raw:unknown,maxDays=31):DailyUsagePoint[]|null{
 if(!Array.isArray(raw)||raw.length>maxDays||!Number.isInteger(maxDays)||maxDays<1||maxDays>124)return null;
 let last='';
 const result:DailyUsagePoint[]=[];
 for(const item of raw){
  if(!item||typeof item!=='object'||Array.isArray(item)||Object.keys(item).length!==2||typeof item.day!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(item.day)||item.day<=last||!Number.isFinite(Date.parse(item.day+'T00:00:00Z'))||new Date(item.day+'T00:00:00Z').toISOString().slice(0,10)!==item.day||!(item.value===null||Number.isSafeInteger(item.value)&&item.value>=0))return null;
  last=item.day;result.push({day:item.day,value:item.value});
 }
 return result;
}
