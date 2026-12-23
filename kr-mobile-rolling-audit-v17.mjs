// Long-horizon read-only inventory; bound expensive payload rechecks to recent + rotating archive.
// Never promote candidate data; no checkpoint can hide a missing date.
import {PILOT_START,readMobileGapPlan} from './kr-mobile-gap-plan-v17.mjs';
const DAY=86400000,MAX_DAYS=4000,WINDOW=45;
const key=t=>new Date(t).toISOString().slice(0,10).replaceAll('-','');
function day(s){
 if(typeof s!=='string'||!/^\d{8}$/.test(s))throw Error('invalid_date');
 const d=new Date(s.slice(0,4)+'-'+s.slice(4,6)+'-'+s.slice(6)+'T00:00:00Z');
 if(!Number.isFinite(+d)||key(+d)!==s)throw Error('invalid_date');
 return +d;
}
const sessionValid=s=>s&&Number.isInteger(s.open)&&Number.isInteger(s.ready)&&s.open>=0&&s.open<s.ready&&s.ready<=1439;
export function inventoryMobileDates({now=new Date(),calendar,dates}){
 if(!(now instanceof Date)||!Number.isFinite(+now))throw Error('invalid_now');
 const today=key(+now+9*3600000),first=day(PILOT_START),last=day(today),length=(last-first)/DAY+1;
 if(length<1||length>MAX_DAYS)throw Error('inventory_range');
 if(!Array.isArray(dates)||dates.length>length)throw Error('invalid_inventory');
 const stored=new Set();
 for(const date of dates){day(date);if(date<PILOT_START||date>today||stored.has(date))throw Error('invalid_inventory');stored.add(date);}
 const usable=calendar?.verified===true&&typeof calendar.source==='string'&&calendar.source.trim()&&calendar.sessions;
 const unknown=[],unexpected=[],pending=[];
 for(let t=first;t<=last;t+=DAY){
  const date=key(t),present=stored.has(date),s=usable&&Object.hasOwn(calendar.sessions,date)?calendar.sessions[date]:undefined;
  if(s===null){if(present)unexpected.push(date);continue;}
  if(!sessionValid(s)||[0,6].includes(new Date(t).getUTCDay())){unknown.push(date);if(present)unexpected.push(date);continue;}
  if(date!==today&&!present)pending.push(date);
 }
 const recentStart=Math.max(first,last-(WINDOW-1)*DAY);
 const windows=[{start:key(recentStart),end:today}];
 const archiveDays=(recentStart-first)/DAY;
 if(archiveDays>0){
  const pages=Math.ceil(archiveDays/WINDOW),page=(length-1)%pages;
  const a=first+page*WINDOW*DAY,b=Math.min(recentStart-DAY,a+(WINDOW-1)*DAY);
  windows.push({start:key(a),end:key(b)});
 }
 return {today,stored,pending,unknown,unexpected,windows};
}
export async function readRollingMobileGapPlan(db,{now=new Date(),calendar,sameDayEnabled=false}={}){
 // Validate calendar horizon before touching DB.
 const preliminary=inventoryMobileDates({now,calendar,dates:[]});
 const {today}=preliminary;
 if(preliminary.unknown.length)return {...preliminary,calendarCoverageComplete:false,invalid:[],nextHistoricalCandidate:null,nextSameDayCandidate:null,verified:false,signalEligible:false};
 const r=await db.prepare('SELECT trade_date FROM kr_mobile_candidate_v17 WHERE trade_date >= ? AND trade_date <= ? ORDER BY trade_date').bind(PILOT_START,today).all();
 if(r?.success!==true||!Array.isArray(r.results))throw Error('candidate_inventory_failed');
 const inventory=inventoryMobileDates({now,calendar,dates:r.results.map(row=>row.trade_date)});
 const invalid=[],unexpected=[...inventory.unexpected];
 let nextSameDayCandidate=null;
 for(const window of inventory.windows){
  const audit=await readMobileGapPlan(db,{now,calendar,sameDayEnabled,start:window.start,end:window.end});
  const observed=new Set([...audit.stored,...audit.invalid,...audit.unexpected]);
  const expected=[...inventory.stored].filter(d=>d>=window.start&&d<=window.end);
  // Separate SELECTs may see a concurrent insertion; wait and retry instead of guessing.
  if(observed.size!==expected.length||expected.some(d=>!observed.has(d)))throw Error('inventory_changed');
  invalid.push(...audit.invalid);unexpected.push(...audit.unexpected);
  if(audit.unknown.length)throw Error('calendar_changed');
  if(window.end===today)nextSameDayCandidate=audit.nextSameDayCandidate;
 }
 const blocked=invalid.length>0||unexpected.length>0||inventory.unknown.length>0;
 return {...inventory,invalid,unexpected:[...new Set(unexpected)],calendarCoverageComplete:inventory.unknown.length===0,
  nextHistoricalCandidate:blocked?null:inventory.pending[0]??null,nextSameDayCandidate:blocked?null:nextSameDayCandidate,verified:false,signalEligible:false};
}
