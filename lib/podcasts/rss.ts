import type {DistributionMetadata} from './distribution-metadata';
// Pure RSS rendering. External distribution is deliberately opt-in per published copy.
export type FeedEpisode={episode_id:string;show_id:string;show_title:string;show_description:string;hosts:string;title:string;description:string;language:'en'|'es';artwork_url:string;recording_path:string;mime:string;published_at:string;bytes:number;article_slug?:string;guid_id?:string};
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export function validPodcastId(id:string){return uuid.test(id);}
export function distributionOrigin(value:string|undefined){try{const u=new URL(value??'');return u.protocol==='https:'&&!u.username&&!u.password&&u.pathname==='/'&&!u.search&&!u.hash?u.origin:null;}catch{return null;}}
export function approvedRecording(path:string,approval:string|undefined){return (approval??'').split(',').some(p=>p.trim()===path);}
export function xml(value:string){return value.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g,'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[c]!));}
export function renderPodcastFeed(origin:string,showId:string,episodes:FeedEpisode[],metadata?:DistributionMetadata){
 const sorted=episodes.filter(p=>p.show_id===showId&&validPodcastId(p.episode_id)&&Number.isSafeInteger(p.bytes)&&p.bytes>0&&Number.isFinite(Date.parse(p.published_at))).sort((a,b)=>Date.parse(b.published_at)-Date.parse(a.published_at)||a.episode_id.localeCompare(b.episode_id));
 if(!sorted.length)return null;
 const guids=sorted.map(p=>p.guid_id??p.episode_id);
 if(guids.some(id=>!validPodcastId(id))||new Set(guids).size!==guids.length)throw Error('Invalid or duplicate podcast feed identity');
 const s=sorted[0],base=origin+'/en/podcasts',show=base+'/show/'+showId;
 const items=sorted.map(p=>{const page=origin+'/'+p.language+(p.article_slug?'/article/'+encodeURIComponent(p.article_slug):'/podcasts/episode/'+p.episode_id);return '<item><title>'+xml(p.title)+'</title><description>'+xml(p.description)+'</description><link>'+xml(page)+'</link><guid isPermaLink="false">'+xml('urn:uuid:'+(p.guid_id??p.episode_id))+'</guid><pubDate>'+new Date(p.published_at).toUTCString()+'</pubDate><enclosure url="'+xml(base+'/episode/'+p.episode_id+'/media')+'" length="'+p.bytes+'" type="'+xml(p.mime)+'"/><itunes:image href="'+xml(p.artwork_url)+'"/></item>';}).join('');
 return '<?xml version="1.0" encoding="UTF-8"?><rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom" xmlns:itunes="http://www.itunes.com/dtds/podcast-1.0.dtd"><channel><title>'+xml(s.show_title)+'</title><link>'+xml(show)+'</link><description>'+xml(s.show_description||s.show_title)+'</description><language>'+(metadata?.language??s.language)+'</language><atom:link href="'+xml(show+'/feed.xml')+'" rel="self" type="application/rss+xml"/><itunes:author>'+xml(metadata?.publisher||s.hosts||'Clear Talks')+'</itunes:author>'+(metadata?'<itunes:category text="'+xml(metadata.category)+'"/><itunes:explicit>'+String(metadata.explicit)+'</itunes:explicit>':'')+'<itunes:image href="'+xml(s.artwork_url)+'"/>'+items+'</channel></rss>';
}
