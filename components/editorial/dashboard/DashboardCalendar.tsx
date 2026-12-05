import {canEnterEditorialCalendar,readEditorialCalendar} from '@/lib/services/editorial-calendar';
import {calendarMonth,localDay,monthRange} from '@/lib/permissions/calendar-view';
import {DashboardCalendarView,type DashboardCalendarEvent} from './DashboardCalendarView';
import type {Locale} from '@/types';

export async function DashboardCalendar({locale,requestedMonth,personal=false,demo=false}:{locale:Locale;requestedMonth?:string;personal?:boolean;demo?:boolean}){
 const today=localDay(new Date(),'America/Bogota'),month=calendarMonth(requestedMonth)?requestedMonth!:today.slice(0,7);
 const allowed=await canEnterEditorialCalendar();
 const data=allowed?await readEditorialCalendar({...monthRange(month,'America/Bogota'),mode:'range',filter:'all',page:0}).catch(()=>null):null;
 const events:DashboardCalendarEvent[]=(data?.items??[]).filter(i=>i.dueAt&&(!personal||i.mine)).map(i=>({id:i.kind+':'+i.id,day:localDay(i.dueAt!,'America/Bogota'),time:i.dueAt!,headline:i.headline,href:'/newsroom/stories/'+i.storyId+'/preview',kind:i.kind}));
 if(demo&&events.length===0){
  const days=[3,8,13,18,24],titles=locale==='es'?['Entrevista comunitaria','Entrega de fotografías','Revisión editorial','Publicación del reportaje','Resumen de eventos']:['Community interview','Photo deadline','Editorial review','Feature publication','Events roundup'];
  days.forEach((d,i)=>{const day=month+'-'+String(d).padStart(2,'0');events.push({id:'fixture-'+i,day,time:day+'T'+(i%2?'16:30':'15:00')+':00Z',headline:titles[i],href:null,kind:i%2?'publication':'assignment'});});
 }
 return <DashboardCalendarView key={month} locale={locale} month={month} today={today} events={events} personal={personal} allowed={allowed} unavailable={!data&&!demo} partial={!!data?.hasMore}/>;
}
