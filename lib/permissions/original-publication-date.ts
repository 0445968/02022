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
