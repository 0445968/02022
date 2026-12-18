/**
 * Original publication provenance may contain a real timestamp, including
 * the source's time-of-day and offset. The date-only control is a display,
 * not a conversion to midnight on mount, revision load or unrelated save.
 */
export function initialOriginalPublicationDate(value:string|null|undefined):string{
 return value??'';
}
export function originalPublicationDateInput(value:string):string{
 return value.slice(0,10);
}
export function changeOriginalPublicationDate(previous:string,nextDate:string):string{
 if(!nextDate)return '';
 return originalPublicationDateInput(previous)===nextDate?previous:nextDate;
}

/** Accept the date picker or an exact ISO timestamp returned by PostgREST.
 * Validate the source calendar date and offset independently of its UTC day.
 * PostgreSQL retains up to six fractional digits; never normalize the value
 * before saving it or compare an offset date to a UTC date string. */
export function originalPublicationDateProblem(value:unknown,now=Date.now()):'invalid'|'future'|null{
 if(typeof value!=='string')return 'invalid';
 const m=/^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}):(\d{2}):(\d{2})(?:\.(\d{1,6}))?(Z|([+-])(\d{2}):(\d{2})))?$/.exec(value);
 if(!m)return 'invalid';
 const year=Number(m[1]),month=Number(m[2]),day=Number(m[3]);
 if(year===0||month<1||month>12||day<1)return 'invalid';
 const leap=year%4===0&&(year%100!==0||year%400===0);
 const days=[31,leap?29:28,31,30,31,30,31,31,30,31,30,31];
 if(day>days[month-1])return 'invalid';
 if(m[4]!==undefined&&(Number(m[4])>23||Number(m[5])>59||Number(m[6])>59))return 'invalid';
 if(m[9]!==undefined&&(Number(m[10])>14||Number(m[11])>59||(Number(m[10])===14&&Number(m[11])!==0)))return 'invalid';
 const instant=Date.parse(value);
 if(!Number.isFinite(instant)||!Number.isFinite(now))return 'invalid';
 // Date has millisecond resolution; account for remaining microseconds when
 // the requested instant falls in the exact current millisecond.
 const subMillisecond=Number((m[7]??'').padEnd(6,'0').slice(3));
 return instant>now||(instant===now&&subMillisecond>0)?'future':null;
}
