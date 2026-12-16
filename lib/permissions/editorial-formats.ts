/** Canonical presentation metadata is versioned with the story document.
 * The document must never contain private Storage paths or signed URLs.
 * Format and treatment do not grant publication or media access. */
import type {StoryType} from './story-types.ts';
export const FORMAT_OPTIONS=['written','video','short','audio','photo','live'] as const;
export type EditorialFormat=typeof FORMAT_OPTIONS[number];
export const TREATMENTS={
 written:['article','brief','qa','timeline','fact_check'],
 video:['article','watch'],
 short:['vertical'],
 audio:['article','listen','episode'],
 photo:['article','gallery'],
 live:['live_updates'],
} as const satisfies Record<EditorialFormat,readonly string[]>;
export type EditorialTreatment=typeof TREATMENTS[EditorialFormat][number];
export type EditorialSpec={version:1;format:EditorialFormat;treatment:EditorialTreatment};
export type EditorFamily='reporting'|'commentary'|'interview'|'explanatory'|'research'|'multimedia';
export type EditorTool='body'|'media'|'cover'|'captions'|'transcript'|'gallery'|'speaker'|'qa'|'timeline'|'claim'|'evidence'|'verdict'|'live_update'|'chart'|'table'|'source'|'correction'|'related'|'series'|'list'|'summary'|'credits';
type Preset={family:EditorFamily;format:EditorialFormat;treatment:EditorialTreatment;geometry:'standard'|'focused'|'wide';tools:readonly EditorTool[]};
export const STORY_PRESETS={
 news_report:{family:'reporting',format:'written',treatment:'article',geometry:'standard',tools:['body','media','summary']},
 video_story:{family:'multimedia',format:'video',treatment:'watch',geometry:'wide',tools:['cover','captions','transcript','summary']},
 press_release:{family:'reporting',format:'written',treatment:'article',geometry:'standard',tools:['body','source','credits']},
 breaking_news:{family:'reporting',format:'written',treatment:'brief',geometry:'standard',tools:['body','summary','related']},
 qa:{family:'interview',format:'written',treatment:'qa',geometry:'focused',tools:['qa','speaker','body']},
 editorial:{family:'commentary',format:'written',treatment:'article',geometry:'focused',tools:['body','credits']},
 profile:{family:'interview',format:'written',treatment:'article',geometry:'wide',tools:['body','speaker','gallery']},
 column:{family:'commentary',format:'written',treatment:'article',geometry:'focused',tools:['body','series']},
 review:{family:'explanatory',format:'written',treatment:'article',geometry:'standard',tools:['body','summary','source']},
 investigative:{family:'research',format:'written',treatment:'article',geometry:'wide',tools:['body','source','evidence','timeline']},
 service_journalism:{family:'explanatory',format:'written',treatment:'article',geometry:'standard',tools:['body','list','source']},
 listicle_roundup:{family:'explanatory',format:'written',treatment:'article',geometry:'standard',tools:['list','media']},
 case_study:{family:'research',format:'written',treatment:'article',geometry:'standard',tools:['body','evidence','summary']},
 annual_impact_report:{family:'research',format:'written',treatment:'article',geometry:'wide',tools:['body','chart','table','source']},
 correction_clarification:{family:'explanatory',format:'written',treatment:'brief',geometry:'focused',tools:['correction','related','body']},
 letter_to_editor:{family:'commentary',format:'written',treatment:'article',geometry:'focused',tools:['body','credits']},
 obituary:{family:'reporting',format:'written',treatment:'article',geometry:'focused',tools:['body','media','credits']},
 explainer:{family:'explanatory',format:'written',treatment:'article',geometry:'standard',tools:['body','summary','qa','source']},
 analysis:{family:'commentary',format:'written',treatment:'article',geometry:'standard',tools:['body','evidence','chart']},
 opinion:{family:'commentary',format:'written',treatment:'article',geometry:'focused',tools:['body','credits']},
 interview:{family:'interview',format:'written',treatment:'qa',geometry:'focused',tools:['speaker','qa','transcript','body']},
 photo_essay:{family:'multimedia',format:'photo',treatment:'gallery',geometry:'wide',tools:['gallery','credits','summary']},
 live_blog:{family:'multimedia',format:'live',treatment:'live_updates',geometry:'standard',tools:['live_update','media','summary']},
 data_journalism:{family:'research',format:'written',treatment:'article',geometry:'wide',tools:['body','chart','table','source']},
 fact_check:{family:'explanatory',format:'written',treatment:'fact_check',geometry:'standard',tools:['claim','evidence','verdict','source']},
 podcast_audio:{family:'multimedia',format:'audio',treatment:'episode',geometry:'standard',tools:['series','cover','transcript','summary']},
 timeline:{family:'explanatory',format:'written',treatment:'timeline',geometry:'standard',tools:['timeline','media','source']},
 announcement:{family:'reporting',format:'written',treatment:'brief',geometry:'standard',tools:['summary','body','source']},
} as const satisfies Record<StoryType,Preset>;
const object=(v:unknown):v is Record<string,unknown>=>v!==null&&typeof v==='object'&&!Array.isArray(v);
export function isEditorialFormat(v:unknown):v is EditorialFormat{return typeof v==='string'&&(FORMAT_OPTIONS as readonly string[]).includes(v);}
export function isEditorialSpec(v:unknown):v is EditorialSpec{
 return object(v)&&Object.keys(v).length===3&&v.version===1&&isEditorialFormat(v.format)&&typeof v.treatment==='string'&&(TREATMENTS[v.format] as readonly string[]).includes(v.treatment);
}
export function editorialSpec(body:unknown):EditorialSpec{
 if(object(body)&&body.type==='doc'&&object(body.attrs)&&Object.prototype.hasOwnProperty.call(body.attrs,'editorial')){
  if(!isEditorialSpec(body.attrs.editorial))throw Error('Unsupported editorial metadata');
  return body.attrs.editorial;
 }
 return {version:1,format:'written',treatment:'article'};
}
export function withEditorialSpec(body:Record<string,unknown>,spec:EditorialSpec):Record<string,unknown>{
 if(body.type!=='doc'||!isEditorialSpec(spec))throw Error('Invalid editorial document');
 return {...body,attrs:{...(object(body.attrs)?body.attrs:{}),editorial:{...spec}}};
}
export function stripEditorialSpec(body:Record<string,unknown>):Record<string,unknown>{
 if(!object(body.attrs)||!('editorial'in body.attrs))return body;
 const attrs={...body.attrs};delete attrs.editorial;const next={...body};if(Object.keys(attrs).length)next.attrs=attrs;else delete next.attrs;return next;
}
export function preserveEditorialSpec(previous:unknown,next:Record<string,unknown>):Record<string,unknown>{
 const clean=stripEditorialSpec(next);
 return object(previous)&&object(previous.attrs)&&Object.prototype.hasOwnProperty.call(previous.attrs,'editorial')?withEditorialSpec(clean,editorialSpec(previous)):clean;
}
export function presetFor(type:StoryType,format?:EditorialFormat):EditorialSpec{
 const p=STORY_PRESETS[type],f=format??p.format;
 const treatments=TREATMENTS[f] as readonly EditorialTreatment[];
 return {version:1,format:f,treatment:f===p.format&&treatments.includes(p.treatment)?p.treatment:treatments[0]};
}
const baseTools:Record<EditorialFormat,readonly EditorTool[]>={
 written:['body'],video:['media','cover','captions','transcript'],short:['media','cover','captions','related','summary'],audio:['media','cover','transcript'],photo:['gallery','credits'],live:['live_update','media']
};
export function toolsFor(type:StoryType,spec:EditorialSpec):EditorTool[]{
 if(!isEditorialSpec(spec))throw Error('Invalid editorial format');
 const p=STORY_PRESETS[type];
 const tools=new Set<EditorTool>([...baseTools[spec.format],'summary','credits','related']);
 if(spec.treatment==='article')tools.add('body');
 // Context tools may augment compatible formats, but not force full body or
 // unrelated media tools into a compact player.
 for(const tool of p.tools as readonly EditorTool[]){
  if(tool==='body'&&spec.treatment!=='article'&&spec.format!=='written')continue;
  if(tool==='gallery'&&spec.format!=='photo'&&spec.treatment!=='article')continue;
  if(tool==='qa'&&spec.treatment!=='qa'&&spec.treatment!=='article')continue;
  if(tool==='series'&&spec.format!=='audio'&&type!=='column')continue;
  if(['cover','captions','transcript'].includes(tool)&&!['video','short','audio'].includes(spec.format)&&!(tool==='transcript'&&type==='interview'))continue;
  if(tool==='captions'&&spec.format==='audio')continue;
  if(tool==='live_update'&&spec.format!=='live')continue;
  tools.add(tool);
 }
 return [...tools];
}

export const FORMAT_LABELS:Record<EditorialFormat,readonly [string,string]>={written:['Written','Texto'],video:['Video','Video'],short:['Short','Video corto'],audio:['Audio','Audio'],photo:['Photography','Fotografía'],live:['Live coverage','En directo']};
export const TREATMENT_LABELS:Record<EditorialTreatment,readonly [string,string]>={article:['Full article','Artículo completo'],brief:['Brief','Breve'],qa:['Q&A','Preguntas y respuestas'],timeline:['Timeline','Cronología'],fact_check:['Fact check','Verificación'],watch:['Video + caption','Video y descripción'],vertical:['Vertical watch','Video vertical'],listen:['Audio + description','Audio y descripción'],episode:['Podcast episode','Episodio de pódcast'],gallery:['Gallery','Galería'],live_updates:['Live updates','Actualizaciones en directo']};
export function hasEditorialSpec(body:unknown):boolean{return object(body)&&object(body.attrs)&&Object.prototype.hasOwnProperty.call(body.attrs,'editorial');}
export function validEditorialBody(body:unknown):boolean{return !hasEditorialSpec(body)||(object(body)&&body.type==='doc'&&object(body.attrs)&&isEditorialSpec(body.attrs.editorial));}
/** Until corresponding renderers and publication transactions are ready, only
 * the original written article treatment may be published. */
export function editorialPublicationReady(body:unknown):boolean{
 if(!validEditorialBody(body))return false;
 const spec=editorialSpec(body);return spec.format==='written'&&spec.treatment==='article';
}
export function changeEditorialFormat(spec:EditorialSpec,type:StoryType,format:EditorialFormat):EditorialSpec{
 return spec.format===format?spec:presetFor(type,format);
}
export function bodyHasEditorialContent(body:unknown):boolean{
 if(!object(body)||!Array.isArray(body.content))return false;
 return body.content.some(n=>!object(n)||n.type!=='paragraph'||(Array.isArray(n.content)&&n.content.length>0));
}
