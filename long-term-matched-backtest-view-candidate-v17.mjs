// Offline, single registered instrument matched strategy experiment. No market fetching or orders.
import {resolveResearchInstrument,requiredEvidence} from './long-term-instrument-registry-candidate-v17.mjs';
import {assessRisk} from './long-term-risk-candidate-v17.mjs';
import {simulateIntegrated} from './long-term-integrated-candidate-v17.mjs';
import {tradingDate} from './scripts/us-close-calendar.mjs';
import {KR_REVIEWED_SCHEDULE_2026} from './kr-calendar-v17.mjs';
import {resolveReferenceFx} from './long-term-fx-candidate-v17.mjs';
const D=86400000;
const date=d=>{if(typeof d!=='string'||!/^\d{8}$/.test(d))return NaN;const t=Date.parse(d.slice(0,4)+'-'+d.slice(4,6)+'-'+d.slice(6)+'T00:00:00Z');return Number.isFinite(t)&&new Date(t).toISOString().slice(0,10).replaceAll('-','')===d?t:NaN;};
const int=n=>Number.isSafeInteger(n)&&n>=0;
const pos=n=>typeof n==='number'&&Number.isFinite(n)&&n>0;
const source=s=>{try{const u=new URL(s);return typeof s==='string'&&s.length<=2048&&u.protocol==='https:'&&!u.username&&!u.password;}catch{return false;}};
const idOK=row=>row&&row.id===row.market+':'+row.venue+':'+row.symbol&&row.currency===(row.market==='KR'?'KRW':'USD')&&/^(?:KR:(?:KRX-ETF|KOSPI|KOSDAQ):[A-Z0-9]{6}|US:US:[A-Z][A-Z0-9.-]{0,14})$/.test(row.id);
const ratios=[100,80,70,60];
export function parseMatchedBacktest(text){
 if(typeof text!=='string'||text.length>4*1024*1024)throw Error('file_size');
 const data=JSON.parse(text);if(data?.schema!=='v17-matched-backtest'||typeof data.instrumentId!=='string'||!Array.isArray(data.bars)||data.bars.length>2500||!Array.isArray(data.riskSnapshots)||data.riskSnapshots.length>2500)throw Error('file_format');
 return data;
}
export function compareRegisteredBacktest({row,data,contributionKRW,thresholds,feeRate,withholdingRate,wholeShares,now=Date.now(),auditOnly=false}={}){
 const base={instrumentId:row?.id??null,status:'held',reason:'identity_unconfirmed',results:[],researchOnly:true,actualOrder:false,actualOrderPrice:null,actualQuantity:null};
 const no=reason=>({...base,reason});
 if(!idOK(row)||!int(now))return no('identity_unconfirmed');
 if(row.excluded||row.market==='US'&&['CONY','SPCX'].includes(row.symbol))return no('excluded');
 const d=data;
 if(d?.schema!=='v17-matched-backtest'||d.instrumentId!==row.id||d.currency!==row.currency)return no('dataset_required');
 const profile=row.market==='US'&&Object.hasOwn(requiredEvidence,row.symbol)?undefined:{registered:true,symbol:row.symbol,market:row.market,currency:row.currency,assetType:row.venue==='KRX-ETF'?'ETF':d.assetType};
 const resolved=resolveResearchInstrument({symbol:row.symbol,instrument:profile});
 if(!resolved)return no('asset_type_required');
 const {minDrawdown:low,maxDrawdown:high,minRecovery:recovery}=thresholds||{};
 if(!auditOnly&&(![low,high,recovery].every(Number.isFinite)||low<=0||high<low||high>=1||recovery<0||recovery>=1||!Number.isSafeInteger(contributionKRW)||contributionKRW<=0||!Number.isFinite(feeRate)||feeRate<0||feeRate>=1||!Number.isFinite(withholdingRate)||withholdingRate<0||withholdingRate>1||typeof wholeShares!=='boolean'))return no('assumptions_required');
 const sessions=d.calendar?.sessions,bars=d.bars;
 if(d.calendar?.verified!==true||d.calendar.market!==row.market||d.calendar.complete!==true||!source(d.calendar.source)||!Array.isArray(sessions)||sessions.length<22||sessions.length>2500||!sessions.every((s,i)=>Number.isFinite(date(s))&&date(s)+D<=now&&(!i||s>sessions[i-1])))return no('calendar_required');
 // Cross-check all dates within the app's bounded reviewed calendar coverage.
 // Outside that window the imported complete official calendar remains reviewer-attested.
 const first=date(sessions[0]),last=date(sessions.at(-1)),sessionSet=new Set(sessions);
 if(last-first>7305*D)return no('calendar_required');
 for(let t=first;t<=last;t+=D){
  const day=new Date(t),key=day.toISOString().slice(0,10).replaceAll('-','');
  const knownKR=row.market==='KR'&&Object.hasOwn(KR_REVIEWED_SCHEDULE_2026.sessions,key);
  const knownUS=row.market==='US'&&['2026','2027','2028'].includes(key.slice(0,4));
  const expected=knownKR?KR_REVIEWED_SCHEDULE_2026.sessions[key]!==null:knownUS?tradingDate(key):null;
  if(expected!==null&&sessionSet.has(key)!==expected||sessionSet.has(key)&&[0,6].includes(day.getUTCDay()))return no('calendar_required');
 }
 if(!source(d.priceSource)||d.rawPrices!==true||d.splitFree!==true||!Array.isArray(bars)||bars.length!==sessions.length||!bars.every((b,i)=>b?.date===sessions[i]&&b.instrumentId===row.id&&b.verified===true&&[b.open,b.high,b.low,b.close].every(pos)&&b.high>=Math.max(b.open,b.close)&&b.low<=Math.min(b.open,b.close)))return no('price_required');
 // A complete historical split-free corporate actions and dividend review is mandatory.
 const c=d.corporateReview;
 if(c?.instrumentId!==row.id||c.verified!==true||c.complete!==true||c.noCapitalActions!==true||!source(c.source)||c.from!==sessions[0]||c.to!==sessions.at(-1)||!int(c.reviewedAt)||c.reviewedAt<date(c.to)+D||c.reviewedAt>now||!Array.isArray(d.distributions)||d.distributions.length>2500||c.distributionsComplete!==true)return no('corporate_required');
 const seen=new Set();
 for(const x of d.distributions){
  const key=x?.exDate+':'+x?.payDate;
  if(x?.instrumentId!==row.id||x.currency!==row.currency||x.verified!==true||!source(x.source)||!pos(x.perShare)||!sessionSet.has(x.exDate)||!Number.isFinite(date(x.payDate))||x.payDate<x.exDate||date(x.payDate)+D>now||!int(x.declaredAt)||x.declaredAt>date(x.exDate)||seen.has(key))return no('distribution_required');
  seen.add(key);
 }
 // Reuse the existing lagged FX resolver, but require an actually attested publication/vintage
 // timestamp for every observation selected at a session's conservative UTC-day-start cutoff.
 let observations=[];
 if(row.currency==='USD'){
  observations=d.fx;
  if(!Array.isArray(observations)||!observations.length||observations.length>3000||!observations.every(x=>x?.verified===true&&x.vintageVerified===true&&source(x.source)&&int(x.availableAt)&&Number.isFinite(date(x.date))&&x.availableAt>=date(x.date)))return no('fx_required');
  try{const refs=resolveReferenceFx({sessions,observations}),byDate=new Map(observations.map(x=>[x.date,x]));if(refs.some((x,i)=>!x.ok||byDate.get(x.observedDate)?.availableAt>date(sessions[i])))return no('fx_required');}catch{return no('fx_required');}
 }
 if(!Array.isArray(d.riskSnapshots)||d.riskSnapshots.length>sessions.length)return no('risk_format');
 const snapshots=new Map();
 for(const r of d.riskSnapshots){
  if(r?.instrumentId!==row.id||!sessionSet.has(r.date)||snapshots.has(r.date))return no('risk_format');
  snapshots.set(r.date,r);
 }
 const riskCounts={clear:0,high:0,unknown:0};
 let signals=0,eligibleSignals=0;
 const prepared=bars.map((b,i)=>{
  const snapshot=snapshots.get(b.date),cutoff=date(b.date),evidence={};
  // Never use a current review or later-created retrospective rating for an earlier trade.
  if(snapshot?.reviewed===true&&int(snapshot.reviewedAt)&&snapshot.reviewedAt<=cutoff&&cutoff-snapshot.reviewedAt<=30*D){
   for(const key of resolved.requiredEvidence){const e=snapshot.evidence?.[key];if(e?.instrumentId===row.id&&e.verified===true&&source(e.source)&&int(e.availableAt)&&int(e.observedAt)&&int(e.validUntil)&&e.observedAt<=e.availableAt&&e.availableAt<=snapshot.reviewedAt&&e.validUntil>=cutoff&&['clear','high'].includes(e.status))evidence[key]=e;}
  }
  const risk=assessRisk({symbol:row.symbol,instrument:profile,evidence,asOf:cutoff}).risk;
  riskCounts[risk]++;
  // 20 prior closes + current closing recovery. Run next-open only; no current-bar fill.
  const prior=bars.slice(Math.max(0,i-20),i),drawdown=i>=20?1-b.close/Math.max(...prior.map(x=>x.close)):null;
  const eligible=i>=20&&risk==='clear';
  const opportunity=!auditOnly&&eligible&&drawdown>=low&&drawdown<=high&&b.close/prior.at(-1).close-1>=recovery;
  if(i<bars.length-1&&eligible)eligibleSignals++;
  if(i<bars.length-1&&opportunity)signals++;
  return {date:b.date,open:b.open,close:b.close,verified:true,eligible,opportunity};
 });
 if(!eligibleSignals)return {...no('risk_history_required'),riskCounts,signals};
 if(auditOnly)return {...base,status:'audit_ready',reason:'historical_evidence_gates',from:sessions[0],to:sessions.at(-1),sessions:sessions.length,eligibleSignals,riskCounts,coverageIncomplete:riskCounts.unknown>0,attestationOnly:true,referenceFxOnly:row.currency==='USD'};
 let results;
 try{results=ratios.map(basePercent=>{
  const r=simulateIntegrated({bars:prepared,observations,records:d.distributions,basePercent,contributionKRW,withholdingRate,feeRate,currency:row.currency,wholeShares});
  const end=r.history.at(-1);
  return {basePercent,invested:r.invested,finalValue:r.finalValue,returnOnContributions:r.finalValue/r.invested-1,maxDrawdown:r.maxDrawdown,cash:r.cash,reserve:end.reserve,dividends:r.dividends,fees:r.fees,history:r.history};
 });}catch{return no('simulation_failed');}
 if(results.some(x=>![x.invested,x.finalValue,x.returnOnContributions,x.maxDrawdown,x.cash,x.reserve,x.dividends,x.fees].every(Number.isFinite)))return no('simulation_failed');
 return {...base,status:'research_ready',reason:'matched_hypotheses',from:sessions[0],to:sessions.at(-1),sessions:sessions.length,warmupSessions:20,signals,eligibleSignals,riskCounts,results,coverageIncomplete:riskCounts.unknown>0,referenceFxOnly:row.currency==='USD',attestationOnly:true,wholeShares,feeRate,withholdingRate,contributionKRW};
}

export const auditRegisteredBacktestData=({row,data,now=Date.now()}={})=>compareRegisteredBacktest({row,data,now,auditOnly:true});
