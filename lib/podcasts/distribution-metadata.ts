export const podcastCategories=['News','Society & Culture','History','Education','Arts','Business','Science','Sports','Technology','Health & Fitness','Comedy','Music','Government'] as const;
export type DistributionMetadata={publisher:string;category:typeof podcastCategories[number];language:'en'|'es';explicit:boolean};
export function parseDistributionMetadata(raw:unknown):DistributionMetadata|null{
 if(!raw||typeof raw!=='object'||Array.isArray(raw))return null;
 const r=raw as Record<string,unknown>;
 if(typeof r.publisher!=='string'||!r.publisher.trim()||r.publisher.length>120||/[\x00-\x1f\x7f]/.test(r.publisher)||!podcastCategories.some(c=>c===r.category)||(r.language!=='en'&&r.language!=='es')||typeof r.explicit!=='boolean')return null;
 return {publisher:r.publisher,category:r.category as DistributionMetadata['category'],language:r.language,explicit:r.explicit};
}
