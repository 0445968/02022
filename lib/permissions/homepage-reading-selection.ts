export type ReadingCandidate={id:string;slug:string;headline:string;primaryCategory:{id:string}|null};
/** Use only the eligible, locale-filtered published candidates supplied by the caller. */
export function diverseReadingSelection<T extends ReadingCandidate>(candidates:T[],limit=5):T[]{
 const chosen:T[]=[],ids=new Set<string>(),categories=new Set<string>();
 for(const row of candidates){if(chosen.length>=limit)break;const key=row.primaryCategory?.id;if(!key||categories.has(key)||ids.has(row.id))continue;categories.add(key);ids.add(row.id);chosen.push(row);}
 for(const row of candidates){if(chosen.length>=limit)break;if(ids.has(row.id))continue;ids.add(row.id);chosen.push(row);}
 return chosen;
}
