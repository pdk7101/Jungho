// Offline collection recovery planner: no provider calls, writes, or retry execution.
import {instrument} from './instrument-registry.mjs';
import {createCollectionNotice} from './long-term-collection-alert-candidate-v17.mjs';
import {researchRequestLimit} from './long-term-research-cost-guard-candidate-v17.mjs';
import {evaluateCollectionContinuation} from './long-term-storage-retention-candidate-v17.mjs';
const int=n=>Number.isSafeInteger(n)&&n>=0;
const pos=n=>Number.isFinite(n)&&n>0;
const dateOK=d=>{if(typeof d!=='string'||!/^\d{8}$/.test(d))return false;const s=d.slice(0,4)+'-'+d.slice(4,6)+'-'+d.slice(6);const t=Date.parse(s+'T00:00:00Z');return Number.isFinite(t)&&new Date(t).toISOString().slice(0,10)===s;};
const venues={'KRX-ETF':'ETF',KOSPI:'KOSPI',KOSDAQ:'KOSDAQ'};
const roles={held:0,risk_watch:0,new:1,watch:2};
const cmp=(a,b)=>a<b?-1:a>b?1:0;
function calendarOK(c,market){return c?.market===market&&c.verified===true&&c.actualSessionsConfirmed===true&&Array.isArray(c.sessions)&&c.sessions.length>0&&c.sessions.length<=366&&c.sessions.every((d,i)=>dateOK(d)&&(!i||d>c.sessions[i-1]))&&c.expectedDate===c.sessions.at(-1);}
function validBar(b,i){
 return b?.symbol===i.symbol&&b.market===i.market&&b.currency===i.currency&&(b.venue===i.venue||i.market==='KR'&&b.venue===venues[i.venue])&&b.verified===true&&b.priceBasis==='raw'&&dateOK(b.date)&&[b.open,b.high,b.low,b.close].every(pos)&&b.high>=Math.max(b.open,b.close)&&b.low<=Math.min(b.open,b.close)&&b.high>=b.low&&int(b.volume);
}
function validListing(e,i){return e?.instrumentId===i.id&&e.reviewed===true&&dateOK(e.date)&&typeof e.source==='string'&&/^https:\/\/[^\s]+$/.test(e.source);}
const attemptProfile=k=>k.startsWith('KRX:')?'KRX':/^(ALPACA|FRED):/.test(k)?'US_HISTORY':null;
function wasAttempted(job,keys){
 if(keys.includes(job.key))return true;
 if(job.provider!=='ALPACA')return false;
 return keys.some(k=>{const [provider,symbol,from,to,...rest]=k.split(':');return provider==='ALPACA'&&symbol===job.symbol&&rest.length===0&&dateOK(from)&&dateOK(to)&&from<=job.to&&to>=job.from;});
}
export function planPriorityRecovery({entries,calendars,capacity={},storage,attemptedKeys=[]}={}){
 if(!Array.isArray(entries)||entries.length>100||!Array.isArray(attemptedKeys)||attemptedKeys.some(k=>typeof k!=='string')||new Set(attemptedKeys).size!==attemptedKeys.length)throw Error('invalid recovery input');
 const groups=new Map(),seen=new Set(),unresolved=[],coverage=[];
 const add=(key,task,missing)=>{if(!groups.has(key))groups.set(key,{...task,key,requestUnits:1,missing:[]});groups.get(key).missing.push(...missing);};
 for(const e of entries){
  const i=instrument(e?.instrument);
  if(e.instrument.id!==i.id||e.instrument.currency!==i.currency||e.active!==true||!Object.hasOwn(roles,e.role)||!Array.isArray(e.bars)||seen.has(i.id))throw Error('invalid registered collection entry');
  seen.add(i.id);
  const c=calendars?.[i.market];
  if(!calendarOK(c,i.market)){unresolved.push({id:i.id,reason:'actual_session_calendar_unconfirmed'});continue;}
  if(e.listingEvidence!==undefined&&!validListing(e.listingEvidence,i))throw Error('invalid listing evidence');
  const listing=e.listingEvidence?.date;
  if(!listing)unresolved.push({id:i.id,reason:'historical_listing_unconfirmed'});
  const dates=c.sessions.filter(d=>listing?d>=listing:d===c.expectedDate),cached=new Map(),conflicts=new Set();
  for(const b of e.bars){
   if(!validBar(b,i))continue;
   const sig=JSON.stringify([b.open,b.high,b.low,b.close,b.volume]);
   if(cached.has(b.date)&&cached.get(b.date)!==sig)conflicts.add(b.date);
   cached.set(b.date,sig);
  }
  const missing=dates.filter(d=>!cached.has(d)||conflicts.has(d));
  coverage.push({id:i.id,eligibleSessions:dates.length,cachedSessions:dates.length-missing.length,missingSessions:missing.length,historyScope:listing?'reviewed_listing':'latest_only',latestDate:c.expectedDate,latestStatus:!dates.includes(c.expectedDate)?'not_applicable':missing.includes(c.expectedDate)?'missing':'verified'});
  const miss=d=>({id:i.id,symbol:i.symbol,date:d,priority:(d===c.expectedDate?0:3)+roles[e.role]});
  if(i.market==='KR'){
   for(const date of missing){const venue=venues[i.venue];add('KRX:'+venue+':'+date,{profile:'KRX',provider:'KRX',venue,date},[miss(date)]);}
  }else{
   // Existing US adapter shape: one symbol/range. Never assume a second page is free.
   // Group adjacent missing sessions; cached sessions split ranges.
   let run=[];
   const flush=()=>{if(!run.length)return;const from=run[0],to=run.at(-1);add('ALPACA:'+i.symbol+':'+from+':'+to,{profile:'US_HISTORY',provider:'ALPACA',symbol:i.symbol,from,to},run.map(miss));run=[];};
   const need=new Set(missing);
   for(const date of dates){if(need.has(date))run.push(date);else flush();}flush();
  }
 }
 const sorted=[...groups.values()].map(g=>({...g,missing:g.missing.sort((a,b)=>cmp(a.id,b.id)||cmp(a.date,b.date)),priority:Math.min(...g.missing.map(m=>m.priority)),latestDate:g.missing.reduce((a,m)=>m.date>a?m.date:a,''),...(g.provider==='KRX'?{codes:[...new Set(g.missing.map(m=>m.symbol))].sort()}: {missingDates:g.missing.map(m=>m.date)})})).sort((a,b)=>a.priority-b.priority||cmp(b.latestDate,a.latestDate)||cmp(a.key,b.key));
 const planned=[],deferred=[],alerts=[];
 for(const profile of ['KRX','US_HISTORY']){
  const jobs=sorted.filter(g=>g.profile===profile);if(!jobs.length)continue;
  const quota=capacity?.[profile],gate=evaluateCollectionContinuation({storage,requestCapacity:quota?{...quota,needed:1}:null});
  const used=attemptedKeys.filter(k=>attemptProfile(k)===profile).length;
  const localRemaining=Math.max(0,researchRequestLimit(profile)-used);
  const limit=gate.eligible?Math.min(localRemaining,quota.remaining):0;
  let count=0;const rejected=[];
  for(const job of jobs){
   const prior=wasAttempted(job,attemptedKeys);
   const reason=prior?'already_attempted':!gate.eligible&&['rate_limited','free_capacity_unconfirmed','request_budget_exhausted'].includes(gate.alert.reason)?gate.alert.reason:localRemaining===0?'request_budget_exhausted':!gate.eligible?gate.alert.reason:count>=limit?'request_budget_exhausted':null;
   if(reason){const d={...job,reason};deferred.push(d);rejected.push(d);}else{planned.push(job);count++;}
  }
  if(rejected.length){
   // A 429 remains visible even when the only missing job has already been attempted.
   const reason=quota?.rateLimited===true?'rate_limited':['rate_limited','free_capacity_unconfirmed','request_budget_exhausted','storage_capacity_unknown','storage_protected'].find(r=>rejected.some(x=>x.reason===r))??'data_incomplete';
   alerts.push({profile,notice:createCollectionNotice({source:'RESEARCH',reason,needed:jobs.length,deferred:rejected.length,affected:rejected.flatMap(j=>j.missing.map(m=>m.symbol))})});
  }
 }
 planned.sort((a,b)=>a.priority-b.priority||cmp(b.latestDate,a.latestDate)||cmp(a.key,b.key));
 return {planned,deferred,coverage,unresolved,alerts,networkRequests:0,automaticPaidRequest:false,automaticRetry:false,researchOnly:true};
}
