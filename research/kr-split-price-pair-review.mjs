// IEUM INVEST | Owner 박정호; AI assistant 이음.
// Offline split-only comparison; no source certification, trading, mutation or persistence.
import {reviewAdjustmentEvidence} from './kr-adjustment-evidence-review.mjs';
const fields=['open','high','low','close'];
const day=d=>typeof d==='string'&&/^\d{8}$/.test(d)&&Number.isFinite(Date.parse(d.slice(0,4)+'-'+d.slice(4,6)+'-'+d.slice(6)+'T00:00:00Z'))&&new Date(d.slice(0,4)+'-'+d.slice(4,6)+'-'+d.slice(6)+'T00:00:00Z').toISOString().slice(0,10).replaceAll('-','')===d;
const source=s=>typeof s==='string'&&/^https:\/\/[^\s/]+\/[^\s]+$/.test(s);
const valid=b=>b&&fields.every(k=>Number.isFinite(b[k])&&b[k]>0)&&b.low<=Math.min(b.open,b.close)&&b.high>=Math.max(b.open,b.close)&&b.low<=b.high;
const near=(a,b)=>Math.abs(a-b)<=Math.max(1e-8,Math.abs(b)*1e-9);
export function reviewKrSplitPricePair(x){
 const base={verified:false,analysisReady:false,execute:false,orders:[],volumeVerified:false,totalReturnVerified:false};
 const fail=reason=>({...base,matched:false,reason});
 if(!x||typeof x!=='object')return fail('INPUT');
 const {instrumentId,asOf,sessions,coverage,actions,raw,candidate}=x;
 if(typeof instrumentId!=='string'||!/^KR:(KOSPI|KOSDAQ|KRX-ETF):[A-Z0-9]{6}$/.test(instrumentId)||!day(asOf))return fail('IDENTITY');
 if(!Array.isArray(sessions)||sessions.length<2||sessions.length>252||sessions.some((d,i)=>!day(d)||d>asOf||(i&&sessions[i-1]>=d))||sessions.at(-1)!==asOf)return fail('SESSIONS');
 if(!coverage||coverage.instrumentId!==instrumentId||coverage.status!=='REVIEWED_COMPLETE'||!day(coverage.from)||!day(coverage.through)||coverage.from>sessions[0]||coverage.through!==asOf||!source(coverage.sourceRef))return fail('COVERAGE');
 if(!Array.isArray(actions)||actions.length>sessions.length)return fail('EVENTS');
 const seen=new Set(), eventMap=new Map();
 for(const a of actions){
  if(!a||a.instrumentId!==instrumentId||!day(a.effectiveDate)||!day(a.publishedDate)||a.publishedDate>a.effectiveDate||!sessions.includes(a.effectiveDate)||a.effectiveDate===sessions[0]||seen.has(a.effectiveDate)||!source(a.sourceRef))return fail('EVENT_IDENTITY_OR_DATE');
  if(!['SPLIT','REVERSE_SPLIT'].includes(a.kind))return fail('UNSUPPORTED_EVENT');
  const {oldShares,newShares}=a;
  if(!Number.isSafeInteger(oldShares)||!Number.isSafeInteger(newShares)||oldShares<=0||newShares<=0||oldShares===newShares||(a.kind==='SPLIT'&&newShares<oldShares)||(a.kind==='REVERSE_SPLIT'&&newShares>oldShares))return fail('RATIO');
  seen.add(a.effectiveDate);eventMap.set(a.effectiveDate,a);
 }
 const shape=reviewAdjustmentEvidence({symbol:instrumentId,basis:actions.length?'split-adjusted':'raw',actionCoverageConfirmed:true,identityConfirmed:true,factorValidationConfirmed:true,actions:actions.map(a=>({date:a.effectiveDate,factor:a.oldShares/a.newShares,sourceRef:a.sourceRef}))});
 if(!shape.eligible)return fail('EVIDENCE_SHAPE');
 const meta=(s,basis)=>s&&s.instrumentId===instrumentId&&s.currency==='KRW'&&s.priceBasis===basis&&source(s.sourceRef)&&Array.isArray(s.rows)&&s.rows.length===sessions.length&&s.rows.every((b,i)=>valid(b)&&b.date===sessions[i]);
 if(!meta(raw,'raw')||!meta(candidate,'split-adjusted')||raw.sourceRef===candidate.sourceRef)return fail('PAIR');
 // Backwards anchoring: event date itself is on the new share basis.
 // For a 1-to-2 split, preceding prices multiply by 1/2. No exchange-tick rounding.
 let factor=1;
 for(let i=sessions.length-1;i>=0;i--){
  if(!Number.isFinite(factor)||factor<=0||fields.some(k=>!Number.isFinite(raw.rows[i][k]*factor)||!near(candidate.rows[i][k],raw.rows[i][k]*factor)))return fail('PRICE_MISMATCH');
  const a=eventMap.get(sessions[i]);
  if(a)factor*=a.oldShares/a.newShares;
 }
 return {...base,matched:true,reason:'SPLIT_PRICE_PAIR_MATCH_ONLY',sessions:sessions.length,events:actions.length};
}

