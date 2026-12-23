// Read-only candidate audit. A scheduled session is not proof of a completed session.
import {KR_REVIEWED_SCHEDULE_2026} from './kr-calendar-v17.mjs';
import {normalizeCandidate} from './kr-mobile-candidate-worker-v17.mjs';
export const PILOT_START='20261222';
const LIMIT_DAYS=180;
const dayKey=d=>d.toISOString().slice(0,10).replaceAll('-','');
function dateOf(s){
 if(typeof s!=='string'||!/^\d{8}$/.test(s))throw Error('invalid_date');
 const d=new Date(s.slice(0,4)+'-'+s.slice(4,6)+'-'+s.slice(6)+'T00:00:00Z');
 if(!Number.isFinite(+d)||dayKey(d)!==s)throw Error('invalid_date');
 return d;
}
function kst(now){
 if(!(now instanceof Date)||!Number.isFinite(+now))throw Error('invalid_now');
 const d=new Date(+now+9*3600000);
 return {today:dayKey(d),minute:d.getUTCHours()*60+d.getUTCMinutes()};
}
function sessionValid(s){return s&&Number.isInteger(s.open)&&Number.isInteger(s.ready)&&s.open>=0&&s.open<s.ready&&s.ready<=1439;}
function rowValid(row,now,calendar){
 try{
  const payload=JSON.parse(row.payload);
  if(typeof row.received_at!=='string'||!Number.isFinite(Date.parse(row.received_at)))return false;
  const at=new Date(row.received_at);
  if(+at>+now)return false;
  const normalized=normalizeCandidate({schema:payload.schema,date:payload.date,bars:payload.bars},at,{sameDayEnabled:true,calendar});
  return JSON.stringify(payload)===JSON.stringify(normalized)&&row.trade_date===normalized.date;
 }catch{return false;}
}
export function planMobileGaps({now=new Date(),start=PILOT_START,end,calendar=KR_REVIEWED_SCHEDULE_2026,sameDayEnabled=false,rows}={}){
 const {today,minute}=kst(now);
 const through=end??today,first=dateOf(start),last=dateOf(through);
 if(start<PILOT_START||through>today||first>last||(+last-+first)/86400000>=LIMIT_DAYS)throw Error('invalid_range');
 if(!Array.isArray(rows))throw Error('missing_candidate_rows');
 const pending=[],stored=[],closed=[],unknown=[],invalid=[],unexpected=[],sameDay=[];
 const index=new Map();
 for(const row of rows){
  const date=row?.trade_date;
  if(typeof date!=='string'||date<start||date>through||index.has(date))throw Error('invalid_or_duplicate_row');
  dateOf(date);index.set(date,row);
 }
 const usable=calendar?.verified===true&&typeof calendar.source==='string'&&calendar.source.trim()&&calendar.sessions;
 for(let t=+first;t<=+last;t+=86400000){
  const date=dayKey(new Date(t)),row=index.get(date);
  if(!usable||!Object.hasOwn(calendar.sessions,date)){unknown.push(date);if(row)unexpected.push(date);continue;}
  const s=calendar.sessions[date];
  if(s===null){closed.push(date);if(row)unexpected.push(date);continue;}
  if(!sessionValid(s)){unknown.push(date);if(row)unexpected.push(date);continue;}
  if(date===today){
   if(row){
    const valid=rowValid(row,now,calendar);
    (valid?stored:invalid).push(date);
    sameDay.push({date,state:valid?'STORED_CANDIDATE':'INVALID_CANDIDATE'});
   }else sameDay.push({date,state:minute<s.ready?'WAIT_CLOSE':sameDayEnabled===true?'READY_CANDIDATE':'RECEIVER_SAME_DAY_DISABLED'});
   continue;
  }
  if(row){(rowValid(row,now,calendar)?stored:invalid).push(date);}else pending.push(date);
 }
 return {start,today,through,stored,pending,closed,unknown,invalid,unexpected,sameDay,
  // One historical batch per run, oldest first; fail closed on integrity/coverage conflicts.
  nextHistoricalCandidate:unknown.length||invalid.length||unexpected.length?null:pending[0]??null,
  nextSameDayCandidate:unknown.length||invalid.length||unexpected.length||sameDay[0]?.state!=='READY_CANDIDATE'?null:today,
  calendarCoverageComplete:unknown.length===0,signalEligible:false,verified:false};
}
export async function readMobileGapPlan(db,options={}){
 const now=options.now??new Date(),start=options.start??PILOT_START,{today}=kst(now),end=options.end??today;
 // Validate range before any database call.
 planMobileGaps({...options,now,start,end,rows:[]});
 const response=await db.prepare('SELECT trade_date, payload, received_at FROM kr_mobile_candidate_v17 WHERE trade_date >= ? AND trade_date <= ? ORDER BY trade_date').bind(start,end).all();
 if(response?.success!==true||!Array.isArray(response.results))throw Error('candidate_read_failed');
 return planMobileGaps({...options,now,start,end,rows:response.results});
}
