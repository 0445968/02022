/** Structured, ordered, versioned editorial fields. No HTML, private paths,
 * storage tokens or arbitrary component names. Gallery images remain ordinary
 * approved inline image nodes and use the existing publication media checks. */
import {editorialSpec,validEditorialBody,type EditorTool,type EditorialSpec} from './editorial-formats.ts';
import {originalId} from './multimedia-originals.ts';
type Field={key:string;en:string;es:string;max:number;multiline?:boolean};
const f=(key:string,en:string,es:string,max=300,multiline=false):Field=>({key,en,es,max,multiline});
export const BLOCK_SCHEMAS={
 qa:{en:'Question & answer',es:'Pregunta y respuesta',fields:[f('question','Question','Pregunta',500),f('speaker','Speaker','Persona',180),f('answer','Answer','Respuesta',8000,true)]},
 speaker:{en:'Interview guest',es:'Invitado',fields:[f('name','Name','Nombre',180),f('role','Role / affiliation','Cargo / afiliación',300),f('bio','Introduction','Introducción',2000,true)]},
 timeline:{en:'Timeline event',es:'Evento cronológico',fields:[f('date','Date / time label','Fecha / hora',120),f('title','Event','Evento',300),f('detail','Details','Detalles',4000,true)]},
 live_update:{en:'Live update',es:'Actualización',fields:[f('date','Time (include zone)','Hora (incluye zona)',120),f('title','Update headline','Título',300),f('detail','Update','Actualización',8000,true)]},
 claim:{en:'Claim',es:'Afirmación',fields:[f('claim','Claim being checked','Afirmación a verificar',2000,true),f('attribution','Attribution','Atribución',500)]},
 evidence:{en:'Evidence',es:'Evidencia',fields:[f('title','Evidence','Evidencia',300),f('detail','Explanation','Explicación',4000,true),f('source','Source / citation','Fuente / cita',1000)]},
 verdict:{en:'Verdict',es:'Veredicto',fields:[f('verdict','Finding','Conclusión',180),f('reason','Rationale','Justificación',4000,true)]},
 list:{en:'List item',es:'Elemento de lista',fields:[f('title','Item','Elemento',300),f('detail','Description','Descripción',4000,true)]},
 source:{en:'Source',es:'Fuente',fields:[f('name','Source name','Nombre de la fuente',300),f('citation','Citation / reference','Cita / referencia',1000)]},
 correction:{en:'Correction',es:'Corrección',fields:[f('date','Date','Fecha',120),f('detail','What changed and why','Qué cambió y por qué',4000,true)]},
 transcript:{en:'Transcript segment',es:'Segmento de transcripción',fields:[f('speaker','Speaker','Persona',180),f('time','Timecode','Marca de tiempo',30),f('text','Transcript','Transcripción',8000,true)]},
 table:{en:'Data row',es:'Fila de datos',fields:[f('label','Label','Etiqueta',180),f('value','Value','Valor',180),f('unit','Unit / context','Unidad / contexto',180)]},
 chart:{en:'Chart data point',es:'Dato de gráfico',fields:[f('label','Label','Etiqueta',180),f('value','Number','Número',40),f('unit','Unit','Unidad',80)]},
} as const satisfies Record<string,{en:string;es:string;fields:readonly Field[]}>;
export type BlockKind=keyof typeof BLOCK_SCHEMAS;
export type EditorialBlock={id:string;kind:BlockKind;fields:Record<string,string>};
const obj=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==='object'&&!Array.isArray(v);
export function isBlockKind(v:unknown):v is BlockKind{return typeof v==='string'&&Object.prototype.hasOwnProperty.call(BLOCK_SCHEMAS,v);}
export function blockKindsFor(tools:readonly EditorTool[],spec:EditorialSpec):BlockKind[]{
 const kinds=(Object.keys(BLOCK_SCHEMAS) as BlockKind[]).filter(k=>tools.includes(k));
 const implied:Partial<Record<EditorialSpec['treatment'],BlockKind[]>>={qa:['speaker','qa'],timeline:['timeline'],fact_check:['claim','evidence','verdict'],live_updates:['live_update']};
 return [...new Set([...implied[spec.treatment]??[],...kinds])];
}
export function isEditorialBlock(v:unknown):v is EditorialBlock{
 if(!obj(v)||Object.keys(v).length!==3||!originalId(v.id)||v.id!==v.id.toLowerCase()||!isBlockKind(v.kind)||!obj(v.fields))return false;
 const schema=BLOCK_SCHEMAS[v.kind].fields,fields=v.fields;
 return Object.keys(fields).length===schema.length&&schema.every(f=>typeof fields[f.key]==='string'&&(fields[f.key] as string).length<=f.max);
}
export function hasEditorialBlocks(body:unknown){return obj(body)&&obj(body.attrs)&&Object.prototype.hasOwnProperty.call(body.attrs,'editorialBlocks');}
export function validEditorialBlocks(body:unknown):boolean{
 if(!hasEditorialBlocks(body))return true;
 if(!obj(body)||body.type!=='doc'||!obj(body.attrs))return false;
 const r=body.attrs.editorialBlocks;
 return obj(r)&&Object.keys(r).length===2&&r.version===1&&Array.isArray(r.items)&&r.items.length>0&&r.items.length<=80&&r.items.every(isEditorialBlock)&&new Set(r.items.map(x=>x.id)).size===r.items.length&&JSON.stringify(r).length<=160000;
}
export function editorialBlocks(body:unknown):EditorialBlock[]{
 if(!hasEditorialBlocks(body))return [];
 if(!validEditorialBlocks(body)||!obj(body)||!obj(body.attrs)||!obj(body.attrs.editorialBlocks))throw Error('Invalid editorial blocks');
 return body.attrs.editorialBlocks.items as EditorialBlock[];
}
export function stripEditorialBlocks(body:Record<string,unknown>){
 if(!obj(body.attrs)||!('editorialBlocks'in body.attrs))return body;
 const attrs={...body.attrs};delete attrs.editorialBlocks;const next={...body};if(Object.keys(attrs).length)next.attrs=attrs;else delete next.attrs;return next;
}
export function withEditorialBlocks(body:Record<string,unknown>,items:EditorialBlock[]):Record<string,unknown>{
 const clean=stripEditorialBlocks(body);if(items.length===0)return clean;
 const next={...clean,attrs:{...(obj(clean.attrs)?clean.attrs:{}),editorialBlocks:{version:1,items}}};
 if(!validEditorialBlocks(next))throw Error('Invalid or oversized editorial blocks');return next;
}
export function preserveEditorialBlocks(previous:unknown,next:Record<string,unknown>){return withEditorialBlocks(next,editorialBlocks(previous));}
export function newEditorialBlock(kind:BlockKind,id:string):EditorialBlock{
 const result={id,kind,fields:Object.fromEntries(BLOCK_SCHEMAS[kind].fields.map(f=>[f.key,'']))};
 if(!isEditorialBlock(result))throw Error('Invalid block');return result;
}
export function moveEditorialBlock(items:EditorialBlock[],id:string,delta:-1|1){
 const index=items.findIndex(b=>b.id===id),target=index+delta;
 if(index<0||target<0||target>=items.length)return items;
 const next=[...items];[next[index],next[target]]=[next[target],next[index]];return next;
}
export function chartNumber(value:string):number|null{
 if(!/^-?(?:\d+(?:\.\d+)?|\.\d+)$/.test(value.trim()))return null;
 const v=Number(value);return Number.isFinite(v)&&Math.abs(v)<=1e15?v:null;
}

/** Drafts may contain empty placeholders; a published structured block may not.
 * Gallery and ongoing live coverage stay draft-only until their lifecycle is ready. */
export const REQUIRED_BLOCK_FIELDS:Record<BlockKind,readonly string[]>={qa:['question','answer'],speaker:['name'],timeline:['date','title','detail'],live_update:['date','title','detail'],claim:['claim'],evidence:['title','detail','source'],verdict:['verdict','reason'],list:['title','detail'],source:['name','citation'],correction:['date','detail'],transcript:['text'],table:['label','value'],chart:['label','value']};
export function structuredContentReady(body:unknown):boolean{
 if(!validEditorialBody(body)||!validEditorialBlocks(body))return false;
 const spec=editorialSpec(body),items=editorialBlocks(body);
 if(spec.format==='photo'||spec.format==='live'||items.some(b=>b.kind==='live_update'))return false;
 if(items.some(b=>REQUIRED_BLOCK_FIELDS[b.kind].some(k=>!b.fields[k].trim())||(b.kind==='chart'&&chartNumber(b.fields.value)===null)))return false;
 const kinds=new Set(items.map(b=>b.kind));
 if(spec.treatment==='qa')return kinds.has('qa');
 if(spec.treatment==='timeline')return kinds.has('timeline');
 if(spec.treatment==='fact_check')return kinds.has('claim')&&kinds.has('evidence')&&kinds.has('verdict')&&items.filter(b=>b.kind==='verdict').length===1;
 return true;
}
export function needsStructuredPublication(body:unknown):boolean{
 return validEditorialBody(body)&&(hasEditorialBlocks(body)||(editorialSpec(body).format==='written'&&editorialSpec(body).treatment!=='article'));
}
