// Reviewed research-only opportunity gate. No quotes, source fetching, persistence or orders.
import {resolveResearchInstrument} from './long-term-instrument-registry-candidate-v17.mjs';
import {assessRisk} from './long-term-risk-candidate-v17.mjs';
import {opportunityCandidate} from './long-term-opportunity-candidate-v17.mjs';
import {allocationCandidate} from './long-term-allocation-candidate-v17.mjs';
const positive=n=>typeof n==='number'&&Number.isFinite(n)&&n>0;
const dateOK=d=>typeof d==='string'&&/^\d{8}$/.test(d)&&Number.isFinite(Date.parse(d.slice(0,4)+'-'+d.slice(4,6)+'-'+d.slice(6)+'T00:00:00Z'))&&new Date(d.slice(0,4)+'-'+d.slice(4,6)+'-'+d.slice(6)+'T00:00:00Z').toISOString().slice(0,10).replaceAll('-','')===d;
const sourceOK=s=>{try{const u=new URL(s);return u.protocol==='https:'&&!u.username&&!u.password&&s.length<=2048;}catch{return false;}};
const types=['EQUITY','ETF','REIT','INCOME_FUND'];
const core=['SCHD','AGNC','JEPQ','SPYM'];
const ratios=[100,80,70,60];
function profile(row,review){
 if(row.market==='US'&&core.includes(row.symbol))return undefined;
 const assetType=row.market==='KR'&&row.venue==='KRX-ETF'?'ETF':review?.assetType;
 if(!types.includes(assetType))return null;
 return {registered:true,symbol:row.symbol,market:row.market,currency:row.currency,assetType};
}
export function evaluateRegisteredOpportunity({row,review,now=Date.now(),thresholds,budgetKRW,basePercent,cap}={}){
 const base={instrumentId:row?.id??null,risk:'unknown',riskMissing:[],riskHigh:[],status:'held',reason:'price_unconfirmed',signal:null,scenario:null,referenceCeiling:null,actualOrderPrice:null,actualQuantity:null,actualOrder:false,researchOnly:true};
 const no=(reason,extra={})=>({...base,reason,...extra});
 if(!row||!['KR','US'].includes(row.market)||row.id!==row.market+':'+row.venue+':'+row.symbol||row.currency!==(row.market==='KR'?'KRW':'USD')||!Number.isFinite(now))return no('identity_unconfirmed');
 if(row.excluded||row.market==='US'&&['CONY','SPCX'].includes(row.symbol))return no('excluded',{risk:'high',status:'stopped'});
 const r=review?.schema==='v17-instrument-risk-review'&&review.instrumentId===row.id&&review.reviewed===true&&Number.isSafeInteger(review.reviewedAt)&&review.reviewedAt<=now&&now-review.reviewedAt<=30*86400000?review:null;
 const i=profile(row,r),resolved=i===null?null:resolveResearchInstrument({symbol:row.symbol,instrument:i});
 if(!resolved)return no('asset_type_unconfirmed');
 const evidence={};
 for(const key of resolved.requiredEvidence){
  const e=r?.evidence?.[key];
  if(e?.instrumentId===row.id&&e.verified===true&&sourceOK(e.source)&&Number.isSafeInteger(e.observedAt)&&Number.isSafeInteger(e.validUntil)&&e.observedAt<=r.reviewedAt&&e.validUntil>=e.observedAt)evidence[key]=e;
 }
 const riskInput={symbol:row.symbol,instrument:i,evidence,asOf:now};
 const risk=assessRisk(riskInput),riskDetails={risk:risk.risk,riskMissing:risk.missing||[],riskHigh:risk.high||[]};
 if(risk.risk==='high')return no('risk_high',{...riskDetails,status:'stopped'});
 if(risk.risk!=='clear')return no('risk_review_required',riskDetails);
 const bars=row.series;
 if(row.status!=='ready'||!row.band||!dateOK(row.date)||!dateOK(row.nextSession)||row.nextSession<=row.date||!Array.isArray(bars)||bars.length!==40||bars.at(-1)?.date!==row.date||!bars.every((b,n)=>dateOK(b.date)&&positive(b.close)&&(!n||b.date>bars[n-1].date)))return no('price_unconfirmed',riskDetails);
 // Raw KR bars and forward reservation references require a separate reviewed corporate-action check.
 const c=r?.corporateActionReview;
 if(c?.instrumentId!==row.id||c.verified!==true||c.noPriceDistortingEvent!==true||!sourceOK(c.source)||!dateOK(c.from)||!dateOK(c.through)||c.from>bars[0].date||c.through<row.date||c.checkedNextSession!==row.nextSession||!Number.isSafeInteger(c.reviewedAt)||c.reviewedAt>now||c.reviewedAt<r.reviewedAt||now-c.reviewedAt>24*3600000)return no('corporate_review_required',riskDetails);
 const signal=opportunityCandidate({bars,expected:row.date,verifiedClose:true,calendarConfirmed:true,riskInput,thresholds});
 if(!['hypothesis_met','hypothesis_not_met'].includes(signal.reason))return no(signal.reason,{...riskDetails,signal});
 if(!Number.isSafeInteger(budgetKRW)||budgetKRW<=0||!ratios.includes(basePercent))return no('budget_ratio_required',{...riskDetails,signal});
 if(!positive(cap)||!positive(row.band.lower)||!positive(row.band.upper)||row.band.upper<row.band.lower)return no('cap_required',{...riskDetails,signal});
 const referenceCeiling=Math.min(cap,row.band.upper);
 if(referenceCeiling<row.band.lower)return no('cap_below_observation',{...riskDetails,signal});
 const allocation=allocationCandidate({symbol:row.symbol,instrument:i,budgetKRW,basePercent,verifiedClose:true,calendarConfirmed:true,risk:'clear',opportunity:signal.opportunity});
 // Explicitly a hypothesis budget; no account balance, execution tick, fee or broker capability is attested.
 return {...base,...riskDetails,status:'scenario_ready',reason:signal.reason,signal,referenceCeiling,scenario:{baseKRW:allocation.baseKRW,extraKRW:allocation.extraKRW,unspentKRW:allocation.unspentKRW}};
}
// Bounded ephemeral review file format. No trust inferred from loading a file.
export function parseRiskReviews(text){
 if(typeof text!=='string'||text.length>65536)throw Error('review_size');
 const bundle=JSON.parse(text);
 if(bundle?.schema!=='v17-risk-review-bundle'||!Array.isArray(bundle.reviews)||bundle.reviews.length>100)throw Error('review_format');
 const result=Object.create(null);
 for(const review of bundle.reviews){
  const id=review?.instrumentId;
  if(review?.schema!=='v17-instrument-risk-review'||typeof id!=='string'||!(/^(?:KR:(?:KRX-ETF|KOSPI|KOSDAQ):[A-Z0-9]{6}|US:US:[A-Z][A-Z0-9.-]{0,14})$/).test(id)||Object.hasOwn(result,id))throw Error('review_identity');
  result[id]=review;
 }
 return result;
}
