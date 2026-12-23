// Public, operator-reviewed schedule only. No credentials or portfolio data are fetched.
import {KR_REVIEWED_SCHEDULE_2026} from './kr-calendar-v17.mjs';
export const CALENDAR_URL='https://raw.githubusercontent.com/pdk7101/Jungho/refs/heads/development/v17-mobile-calendar-data/kr-mobile-calendar-data-v17.json';
const MAX_BYTES=256*1024,MAX_DAYS=4000,DAY=86400000,START='20260928';
const exact=(x,keys)=>x&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).length===keys.length&&keys.every(k=>Object.hasOwn(x,k));
const key=d=>d.toISOString().slice(0,10).replaceAll('-','');
function day(s){
 if(typeof s!=='string'||!/^\d{8}$/.test(s))throw Error('calendar_date');
 const d=new Date(s.slice(0,4)+'-'+s.slice(4,6)+'-'+s.slice(6)+'T00:00:00Z');
 if(!Number.isFinite(+d)||key(d)!==s)throw Error('calendar_date');
 return +d;
}
export function parseReviewedCalendar(doc,now=new Date()){
 if(!exact(doc,['schema','reviewedDate','start','end','source','sessions'])||doc.schema!=='v17-kr-reviewed-schedule-1'||doc.start!==START||typeof doc.source!=='string'||!doc.source.trim()||doc.source.length>2000||!doc.sessions||typeof doc.sessions!=='object'||Array.isArray(doc.sessions))throw Error('calendar_schema');
 const today=key(new Date(+now+9*3600000)),first=day(doc.start),last=day(doc.end),reviewed=day(doc.reviewedDate);
 if(reviewed>day(today)||reviewed<first||last<reviewed||last<first||(last-first)/DAY>=MAX_DAYS)throw Error('calendar_range');
 const size=(last-first)/DAY+1;if(Object.keys(doc.sessions).length!==size)throw Error('calendar_gap');
 const sessions={};
 for(let t=first;t<=last;t+=DAY){
  const date=key(new Date(t));if(!Object.hasOwn(doc.sessions,date))throw Error('calendar_gap');
  const s=doc.sessions[date],weekend=[0,6].includes(new Date(t).getUTCDay());
  if(s===null){sessions[date]=null;continue;}
  if(weekend||!exact(s,['open','ready'])||!Number.isInteger(s.open)||!Number.isInteger(s.ready)||s.open<0||s.open>=s.ready||s.ready>1439)throw Error('calendar_session');
  sessions[date]=Object.freeze({open:s.open,ready:s.ready});
 }
 return Object.freeze({verified:true,source:doc.source,sessions:Object.freeze(sessions),reviewedDate:doc.reviewedDate,start:doc.start,end:doc.end});
}
async function readLimited(response){
 if(response.status!==200||response.redirected||!response.body)throw Error('calendar_http');
 const declared=response.headers.get('Content-Length');
 if(declared!==null&&(!/^\d+$/.test(declared)||Number(declared)>MAX_BYTES))throw Error('calendar_size');
 const reader=response.body.getReader(),decoder=new TextDecoder('utf-8',{fatal:true});let total=0,text='';
 try{for(;;){const {done,value}=await reader.read();if(done)break;total+=value.byteLength;if(total>MAX_BYTES){await reader.cancel();throw Error('calendar_size');}text+=decoder.decode(value,{stream:true});}text+=decoder.decode();}finally{reader.releaseLock();}
 return JSON.parse(text);
}
export async function calendarForRequest(env,now=new Date(),fetcher=fetch){
 const mode=env.KR_COLLECTOR_CALENDAR_MODE;
 if(mode===undefined||mode==='embedded')return KR_REVIEWED_SCHEDULE_2026;
 if(mode!=='repo')throw Error('calendar_mode');
 // No stale embedded fallback on remote failure; explicit operator mode change is required.
 const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),10000);
 try{
  const response=await fetcher(CALENDAR_URL,{method:'GET',redirect:'error',cache:'no-store',signal:controller.signal,headers:{Accept:'application/json'}});
  return parseReviewedCalendar(await readLimited(response),now);
 }finally{clearTimeout(timer);}
}
