// Calendar data must be independently verified before activation.
// No inferred holidays or extrapolation beyond verified coverage.
export function resolveKRCalendar(now=new Date(),calendar=null){
 const wait=reason=>({confirmed:false,expected:null,reason});
 if(!calendar||calendar.verified!==true||typeof calendar.source!=='string'||!calendar.source.trim()||!calendar.sessions)return wait('공식 거래일 자료 미확인');
 const p=Object.fromEntries(new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Seoul',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).formatToParts(now).map(x=>[x.type,x.value]));
 const d=new Date(p.year+'-'+p.month+'-'+p.day+'T00:00:00Z'),minute=Number(p.hour)*60+Number(p.minute);
 const key=()=>d.toISOString().slice(0,10).replaceAll('-','');
 for(let n=0;n<15;n++){
  const date=key();
  if(!Object.hasOwn(calendar.sessions,date))return wait('공식 일정 범위 밖');
  const session=calendar.sessions[date];
  if(session!==null){
   if(!Number.isInteger(session?.open)||!Number.isInteger(session?.ready)||session.open<0||session.ready>1439||session.open>=session.ready)return wait('거래시간 자료 오류');
   if(n===0&&minute>=session.open&&minute<session.ready)return wait('장중 또는 확정 종가 대기');
   if(n>0||minute>=session.ready)return {confirmed:true,expected:date,reason:'공식 거래일 확인'};
  }
  d.setUTCDate(d.getUTCDate()-1);
 }
 return wait('직전 거래일 확인 실패');
}

// Published planned closures, not a live exchange-session confirmation.
// Source: KRX 2026 올빼미공시 안내 (KIND notice 11637), KRX trading rules.
export const KR_PLANNED_CLOSURES_2026=Object.freeze({
 '20261225':null,'20261226':null,'20261227':null,
 '20261231':null,'20270101':null,'20270102':null,'20270103':null
});
// Do not promote planned dates to verified sessions without independent confirmation.

// A matching received close is necessary, but never substitutes for the calendar.
export function confirmKRCloseDate(calendar,quote,symbol){
 return calendar?.confirmed===true&&/^\d{8}$/.test(calendar.expected)&&quote?.date===calendar.expected&&quote?.symbol===symbol&&typeof quote.close==='number'&&Number.isFinite(quote.close)&&quote.close>0;
}

// Explicit verified coverage only: never infer a missing day to be a holiday.
export function resolveKRNextSession(now,calendar){
 const base=resolveKRCalendar(now,calendar);
 if(!base.confirmed)return {...base,nextSession:null};
 const d=new Date(base.expected.slice(0,4)+'-'+base.expected.slice(4,6)+'-'+base.expected.slice(6)+'T00:00:00Z');
 for(let i=0;i<15;i++){
  d.setUTCDate(d.getUTCDate()+1);
  const key=d.toISOString().slice(0,10).replaceAll('-','');
  if(!Object.hasOwn(calendar.sessions,key))break;
  const s=calendar.sessions[key];
  if(s===null)continue;
  if(!Number.isInteger(s?.open)||!Number.isInteger(s?.ready)||s.open<0||s.ready>1439||s.open>=s.ready)break;
  return {...base,nextSession:key};
 }
 return {confirmed:false,expected:null,nextSession:null,reason:'다음 공식 거래일 확인 대기'};
}

export function krHistorySessions(now,calendar){
 const plan=resolveKRNextSession(now,calendar);
 if(!plan.confirmed)return {...plan,sessions:[]};
 const d=new Date(plan.expected.slice(0,4)+'-'+plan.expected.slice(4,6)+'-'+plan.expected.slice(6)+'T00:00:00Z'),sessions=[];
 for(let i=0;i<100&&sessions.length<40;i++,d.setUTCDate(d.getUTCDate()-1)){
  const key=d.toISOString().slice(0,10).replaceAll('-','');
  if(!Object.hasOwn(calendar.sessions,key))break;
  const s=calendar.sessions[key];if(s===null)continue;
  if(!Number.isInteger(s?.open)||!Number.isInteger(s?.ready)||s.open<0||s.ready>1439||s.open>=s.ready)break;
  sessions.unshift(key);
 }
 return sessions.length===40?{...plan,sessions}:{confirmed:false,expected:null,nextSession:null,sessions:[],reason:'공식 40거래일 일정 부족'};
}

// Bounded reconstruction of the published KRX schedule, NOT evidence of a received close.
// KIND notice 11637 identifies the 2026 autumn/December holiday blocks and their reopening dates.
// November 5 market notices specify the normal and November 19 exceptional session hours.
// January 2027 reviewed planned sessions: KRX rules (weekdays excluding public holidays),
// KASA 2027 calendar notice 2026-0078 (Jan 1 holiday), KIND 2026-12-17 year-end/opening notice (Jan 4 10:00–15:30).
// This is a bounded planned schedule, not proof of actual sessions or received bars.
// ready is our conservative close acceptance threshold (one hour after regular close),
// not a promise that the KRX API has published data by then. Actual dated bars remain mandatory.
export const KR_REVIEWED_SCHEDULE_2026=(()=>{
 const sessions={},closed=new Set(['20261005','20261009','20261225','20261231','20270101']);
 for(let t=Date.UTC(2026,8,28);t<=Date.UTC(2027,0,31);t+=86400000){
  const d=new Date(t),key=d.toISOString().slice(0,10).replaceAll('-','');
  sessions[key]=[0,6].includes(d.getUTCDay())||closed.has(key)?null:Object.freeze(key==='20261119'?{open:600,ready:1050}:key==='20270104'?{open:600,ready:990}:{open:540,ready:990});
 }
 return Object.freeze({verified:true,source:'KRX published schedule: KIND notice 11637; KOSPI/KOSDAQ 2026-11-05 notices; KIND 2026-12-17 year-end/opening notice; KASA 2027 calendar 2026-0078; reviewed 2026-12-22 through 2027-01-31; schedule only',sessions:Object.freeze(sessions)});
})();
