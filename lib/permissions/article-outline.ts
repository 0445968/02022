/** Article sections come from the existing versioned top-level H2/H3 nodes.
 * Anchor IDs are deterministic for a given article version, unique even for
 * repeated headings, and never accept arbitrary stored HTML or IDs. */
export type ArticleOutlineItem={index:number;id:string;title:string;level:2|3;depth:0|1};
function record(value:unknown):value is Record<string,unknown>{return !!value&&typeof value==='object'&&!Array.isArray(value);}
function headingText(value:unknown):string{
 if(!record(value))return '';
 if(value.type==='text')return typeof value.text==='string'?value.text:'';
 if(value.type==='hardBreak')return ' ';
 return Array.isArray(value.content)?value.content.map(headingText).join(''):'';
}
export function articleOutline(body:unknown):ArticleOutlineItem[]{
 if(!record(body)||body.type!=='doc'||!Array.isArray(body.content))return [];
 const result:ArticleOutlineItem[]=[];
 let section=false;
 body.content.forEach((node,index)=>{
  if(!record(node)||node.type!=='heading'||!record(node.attrs)||(node.attrs.level!==2&&node.attrs.level!==3))return;
  const level=node.attrs.level;
  const title=headingText(node).replace(/\s+/g,' ').trim();
  if(!title)return;
  if(level===2)section=true;
  const slug=title.normalize('NFKD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'').slice(0,72).replace(/-$/,'');
  result.push({index,id:'article-section-'+(result.length+1)+(slug?'-'+slug:''),title,level,depth:level===3&&section?1:0});
 });
 return result;
}
