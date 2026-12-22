'use client';
import {useEffect,useState} from 'react';
type Pin={name:string;lat:number;lon:number};
const codes='AD AE AF AG AI AL AM AO AQ AR AS AT AU AW AX AZ BA BB BD BE BF BG BH BI BJ BL BM BN BO BQ BR BS BT BV BW BY BZ CA CC CD CF CG CH CI CK CL CM CN CO CR CU CV CW CX CY CZ DE DJ DK DM DO DZ EC EE EG EH ER ES ET FI FJ FK FM FO FR GA GB GD GE GF GG GH GI GL GM GN GP GQ GR GS GT GU GW GY HK HM HN HR HT HU ID IE IL IM IN IO IQ IR IS IT JE JM JO JP KE KG KH KI KM KN KP KR KW KY KZ LA LB LC LI LK LR LS LT LU LV LY MA MC MD ME MF MG MH MK ML MM MN MO MP MQ MR MS MT MU MV MW MX MY MZ NA NC NE NF NG NI NL NO NP NR NU NZ OM PA PE PF PG PH PK PL PM PN PR PS PT PW PY QA RE RO RS RU RW SA SB SC SD SE SG SH SI SJ SK SL SM SN SO SR SS ST SV SX SY SZ TC TD TF TG TH TJ TK TL TM TN TO TR TT TV TW TZ UA UG UM US UY UZ VA VC VE VG VI VN VU WF WS XK YE YT ZA ZM ZW'.split(' ');
const field='w-full rounded-lg border border-border bg-white p-2 text-sm';
const islands:Pin[]=[{name:'San Andrés',lat:12.55,lon:-81.72},{name:'Old Providence',lat:13.35,lon:-81.37},{name:'Santa Catalina',lat:13.385,lon:-81.374}];
const cays:Pin[]=[{name:'Johnny Cay',lat:12.599,lon:-81.689},{name:'Haynes Cay',lat:12.55,lon:-81.69},{name:'Cayo Cangrejo',lat:13.36,lon:-81.35}];
function MapView({pins}:{pins:Pin[]}){
 const xy=(p:Pin)=>[(p.lon+180)/360,(1-Math.asinh(Math.tan(Math.max(-85,Math.min(85,p.lat))*Math.PI/180))/Math.PI)/2];
 const pts=pins.map(xy),[x,y]=pts[0],[u,v]=pts[1]||pts[0];
 const z=Math.max(0,Math.min(12,Math.floor(Math.log2(.60/Math.max(Math.abs(x-u),Math.abs(y-v),.0001)))));
 const n=2**z,cx=(x+u)*128*n,cy=(y+v)*128*n;
 return <div className="relative mx-auto h-48 w-full max-w-[280px] overflow-hidden rounded-lg bg-sky-100">
 {Array.from({length:9},(_,i)=>{const a=Math.floor(cx/256)+i%3-1,b=Math.floor(cy/256)+Math.floor(i/3)-1;
 if(b<0||b>=n||Math.abs(a*256+128-cx)>268||Math.abs(b*256+128-cy)>224)return null;
 return <img key={i} alt="" className="absolute max-w-none" width={256} height={256} style={{left:'calc(50% + '+(a*256-cx)+'px)',top:96+b*256-cy}} src={'https://tile.openstreetmap.org/'+z+'/'+((a+n)%n)+'/'+b+'.png'}/>})}
 {pts.map(([a,b],i)=><span key={i} title={pins[i].name} className="absolute grid h-6 w-6 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full border-2 border-white bg-primary text-white" style={{left:'calc(50% + '+(a*n*256-cx)+'px)',top:96+b*n*256-cy}}>{i+1}</span>)}
 <a className="absolute bottom-0 right-0 bg-white/90 text-xs" href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">© OpenStreetMap</a></div>
}
export function VideoLocations({story,user,es}:{story:string;user:string;es:boolean}){
 const key='ct-pins:'+user+':'+story,book='ct-places:'+user;
 const [filter,setFilter]=useState('');
 const [pins,setPins]=useState<Pin[]>([]),[saved,setSaved]=useState<Pin[]>([]),[country,setCountry]=useState(''),[q,setQ]=useState(''),[hits,setHits]=useState<Pin[]>([]),[msg,setMsg]=useState(''),[name,setName]=useState(''),[lat,setLat]=useState(''),[lon,setLon]=useState('');
 const t=(a:string,b:string)=>es?b:a;
 useEffect(()=>{try{setPins(JSON.parse(localStorage.getItem(key)||'[]'));setSaved(JSON.parse(localStorage.getItem(book)||'[]'))}catch{setMsg('Storage unavailable')}},[key,book]);
 const names=new Intl.DisplayNames([es?'es':'en'],{type:'region'});
 const countries=codes.map(code=>({code,name:names.of(code)||code})).sort((a,b)=>a.name.localeCompare(b.name,es?'es':'en'));
 const cc=countries.find(c=>c.name.toLowerCase()===country.trim().toLowerCase())?.code;
 function persist(next:Pin[],remember=false){try{localStorage.setItem(remember?book:key,JSON.stringify(next));if(remember)setSaved(next);else setPins(next);setMsg('')}catch{setMsg('Storage unavailable')}}
 function add(p:Pin){if(pins.length<2&&!pins.some(v=>v.lat===p.lat&&v.lon===p.lon))persist([...pins,p])}
 async function search(){
  setFilter('');setHits([]);setMsg('…');
  try{
   const r=await fetch('https://photon.komoot.io/api/?limit=12&layer=city&countrycode='+cc+'&q='+encodeURIComponent(q.trim()),{referrerPolicy:'no-referrer'});
   if(!r.ok)throw Error();
   const results:Pin[]=[];
   for(const f of (await r.json()).features){
    const [lon,lat]=f.geometry.coordinates;
    if(f.properties.countrycode?.toUpperCase()===cc&&Number.isFinite(lat)&&Number.isFinite(lon))results.push({lat,lon,name:[f.properties.name,f.properties.state,country].filter(Boolean).join(', ')});
   }
   setHits(results);setMsg(results.length?'':t('No matches','Sin resultados'));
  }catch{setMsg(t('Search unavailable. Enter coordinates below.','Búsqueda no disponible. Usa coordenadas.'))}
 }
 const choices=(rows:Pin[])=>rows.filter(p=>p.name.toLowerCase().includes(filter.toLowerCase())).map((p,i)=><button type="button" className="block rounded-md px-2 py-1 text-left text-primary hover:bg-surface-muted" key={i} onClick={()=>add(p)}>+ {p.name}</button>);
 const custom={name:name.trim(),lat:Number(lat),lon:Number(lon)};
 const ok=!!custom.name&&!!lat.trim()&&!!lon.trim()&&Math.abs(custom.lat)<=90&&Math.abs(custom.lon)<=180;
 return <div className="space-y-2 p-3 text-sm"><p className="text-xs">{t('Pins saved on this device only. Map tiles use OpenStreetMap.','Puntos guardados en este dispositivo. Mapa de OpenStreetMap.')}</p>
 {pins.length>0&&<MapView pins={pins}/>}
 {pins.map((p,i)=><div className="flex justify-between" key={i}>{i+1}. {p.name}<button type="button" aria-label={t('Remove ','Quitar ')+p.name} onClick={()=>persist(pins.filter(x=>x!==p))}>×</button></div>)}
 {pins.length<2&&<>
 <h3 className="font-bold">{pins.length?t('Second location (optional)','Segundo lugar (opcional)'):t('Location','Ubicación')}</h3>
 <input type="search" className={field} value={filter} onChange={e=>setFilter(e.target.value)} placeholder={t('Filter islands, cays and saved places','Filtrar islas, cayos y lugares')}/>
 <details open={!!filter||undefined}><summary className="cursor-pointer">{t('Archipelago · Approximate pins','Archipiélago · Puntos aproximados')}</summary>{choices(islands)}<details open={!!filter||undefined}><summary>{t('Island cays','Cayos')}</summary>{choices(cays)}</details></details>
<label className="block">{t('Country','País')}<select className={field} value={cc??''} onChange={e=>{setCountry(countries.find(c=>c.code===e.target.value)?.name||'');setHits([]);setQ('')}}><option value="">{t('Select country','Selecciona un país')}</option>{countries.map(c=><option key={c.code} value={c.code}>{c.name}</option>)}</select></label>
 <input className={field} placeholder={t('Search country','Buscar país')} list={'countries-'+story} value={country} onChange={e=>{setCountry(e.target.value);setHits([]);setQ('')}}/>
 <datalist id={'countries-'+story}>{countries.map(c=><option key={c.code} value={c.name}/>)}</datalist>
 {cc&&<><input className={field} placeholder={t('City','Ciudad')} value={q} onChange={e=>{setQ(e.target.value);setHits([])}}/><button type="button" disabled={q.trim().length<2} onClick={()=>void search()}>{t('Search cities','Buscar ciudades')} · Photon</button>{choices(hits)}</>}
 <details><summary>{t('Custom location','Lugar personalizado')}</summary>
 <input className={field} placeholder={t('Place name','Nombre')} value={name} onChange={e=>setName(e.target.value)}/>
 <input type="number" className={field} placeholder="Lat" value={lat} onChange={e=>setLat(e.target.value)}/><input type="number" className={field} placeholder="Lon" value={lon} onChange={e=>setLon(e.target.value)}/>
 <button type="button" className={field} onClick={()=>navigator.geolocation?.getCurrentPosition(p=>{setLat(String(p.coords.latitude));setLon(String(p.coords.longitude))},()=>setMsg(t('Enter coordinates manually','Ingresa las coordenadas')))}>{t('Use my location','Usar mi ubicación')}</button>
 <button type="button" className={field} disabled={!ok} onClick={()=>add(custom)}>{t('Add pin','Añadir punto')}</button>
 <button type="button" className={field} disabled={!ok} onClick={()=>persist([...saved,custom],true)}>{t('Save for reuse','Guardar para reutilizar')}</button></details>
 {saved.length>0&&<details open={!!filter||undefined}><summary>{t('Saved places','Lugares guardados')}</summary>{choices(saved)}</details>}</>}
 <p role="status">{msg}</p></div>
}
