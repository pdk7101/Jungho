// Read-only response validation for the existing US single-symbol and KR date-group research plans.
// No credentials, fetch, storage writes, retries, or pagination requests.
import {parseKrxHistoryDate} from './long-term-krx-history-adapter-candidate-v17.mjs';
import {createCollectionNotice} from './long-term-collection-alert-candidate-v17.mjs';
const ET=new Intl.DateTimeFormat('en-US',{timeZone:'America/New_York',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23'});
const pos=n=>Number.isFinite(n)&&n>0;
const dateOK=d=>{if(typeof d!=='string'||!/^\d{8}$/.test(d))return false;const iso=d.slice(0,4)+'-'+d.slice(4,6)+'-'+d.slice(6);const t=Date.parse(iso+'T00:00:00Z');return Number.isFinite(t)&&new Date(t).toISOString().slice(0,10)===iso;};
const arrayUnique=(a,check)=>Array.isArray(a)&&a.length>0&&a.every(check)&&new Set(a).size===a.length;
const symbolOK=s=>typeof s==='string'&&/^[A-Z][A-Z0-9.-]{0,14}$/.test(s);
const codeOK=s=>typeof s==='string'&&/^[A-Z0-9]{6}$/.test(s);
function actualSessions(c,market){
 return c?.market===market&&c.verified===true&&c.actualSessionsConfirmed===true&&arrayUnique(c.sessions,dateOK)&&c.sessions.length<=366&&c.sessions.every((d,i)=>!i||d>c.sessions[i-1])&&c.expectedDate===c.sessions.at(-1);
}
function etDailyDate(t){
 // Existing provider daily timestamps are midnight in New York (UTC 04:00/05:00, depending on DST).
 // Accept canonical UTC seconds, optionally fractional seconds, only with a midnight local time.
 if(typeof t!=='string'||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.0{1,9})?Z$/.test(t))return null;
 const d=new Date(t);if(!Number.isFinite(d.getTime())||d.toISOString().slice(0,19)!==t.slice(0,19))return null;
 const p=Object.fromEntries(ET.formatToParts(d).map(x=>[x.type,x.value]));
 return p.hour==='00'&&p.minute==='00'&&p.second==='00'?p.year+p.month+p.day:null;
}
function requested(job,calendar){
 if(job?.profile==='US_HISTORY'&&job.provider==='ALPACA'&&symbolOK(job.symbol)&&actualSessions(calendar,'US')&&dateOK(job.from)&&dateOK(job.to)&&job.from<=job.to&&arrayUnique(job.missingDates,dateOK)){
  const expected=calendar.sessions.filter(d=>d>=job.from&&d<=job.to);
  if(expected.length!==job.missingDates.length||expected[0]!==job.from||expected.at(-1)!==job.to||!expected.every((d,i)=>d===job.missingDates[i])||job.key!==('ALPACA:'+job.symbol+':'+job.from+':'+job.to))return null;
  return {source:'RECOVERY_US',affected:[job.symbol],wanted:expected};
 }
 if(job?.profile==='KRX'&&job.provider==='KRX'&&['KOSPI','KOSDAQ','ETF'].includes(job.venue)&&actualSessions(calendar,'KR')&&calendar.sessions.includes(job.date)&&arrayUnique(job.codes,codeOK)&&job.codes.length<=100&&job.key===('KRX:'+job.venue+':'+job.date))return {source:'RECOVERY_KRX',affected:job.codes,wanted:[...job.codes]};
 return null;
}
function matchesEvidence(job,e){
 if(e?.provider!==job.provider||e.requestKey!==job.key||e.priceBasis!=='raw')return false;
 if(job.provider==='ALPACA')return e.symbol===job.symbol&&e.from===job.from&&e.to===job.to&&e.timeframe==='1Day'&&e.feed==='sip'&&e.adjustment==='raw';
 return e.venue===job.venue&&e.date===job.date;
}
export function validateRecoveryResponse({job,calendar,evidence,status,payload}={}){
 const req=requested(job,calendar);
 const result=(state,reason,bars=[],remaining=req?.wanted??[])=>({state,reason,bars,remaining,requestKey:job?.key??null,provider:job?.provider??null,notice:reason&&req?createCollectionNotice({source:req.source,reason:reason==='rate_limited'?'rate_limited':state==='partial'?'data_incomplete':'data_unavailable',affected:req.affected,expectedDate:calendar.expectedDate}):null,networkRequests:0,automaticRetry:false,automaticPagination:false,storageWrites:0,recordsVerified:false,splitConsistent:false});
 if(!req)return result('rejected','invalid_plan');
 // HTTP restrictions take precedence over body parsing; never accept a cached-looking error body.
 if(status===429)return result('blocked','rate_limited');
 if(status!==200)return result('rejected','upstream_failure');
 if(!matchesEvidence(job,evidence))return result('rejected','request_evidence_unconfirmed');
 if(job.provider==='KRX'){
  try{
   const parsed=parseKrxHistoryDate({venue:job.venue,date:job.date,codes:job.codes,payload});
   return result(parsed.missing.length?'partial':'complete',parsed.missing.length?'incomplete_response':null,parsed.bars,parsed.missing);
  }catch{return result('rejected','invalid_response');}
 }
 if(payload?.symbol!==job.symbol||!Array.isArray(payload.bars)||payload.bars.length>req.wanted.length)return result('rejected','invalid_response');
 // Explicit null is the existing successful end-of-page shape. Absent or non-null tokens are not completion evidence.
 if(payload.next_page_token!==null)return result('rejected','pagination_unconfirmed');
 const allowed=new Set(req.wanted),seen=new Set(),bars=[];
 for(const b of payload.bars){
  const date=etDailyDate(b?.t);
  if(!allowed.has(date)||seen.has(date)||![b.o,b.h,b.l,b.c].every(pos)||b.h<Math.max(b.o,b.c)||b.l>Math.min(b.o,b.c)||b.h<b.l||!Number.isSafeInteger(b.v)||b.v<0)return result('rejected','invalid_response');
  seen.add(date);bars.push({symbol:job.symbol,market:'US',venue:'US',currency:'USD',date,open:b.o,high:b.h,low:b.l,close:b.c,volume:b.v,verified:true,priceBasis:'raw',source:'Alpaca SIP raw daily'});
 }
 bars.sort((a,b)=>a.date.localeCompare(b.date));
 const missing=req.wanted.filter(d=>!seen.has(d));
 return result(missing.length?'partial':'complete',missing.length?'incomplete_response':null,bars,missing);
}
