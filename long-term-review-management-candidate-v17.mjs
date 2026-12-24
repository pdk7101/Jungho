// Review bookkeeping only. Never marks evidence verified, fetches sources, places orders or stores data.
import {resolveResearchInstrument,requiredEvidence} from './long-term-instrument-registry-candidate-v17.mjs';
import {evaluateRegisteredOpportunity,parseRiskReviews} from './long-term-registered-opportunity-view-v17.mjs';
const H=3600000,D=24*H;
export const REVIEW_ASSET_TYPES=Object.freeze(['EQUITY','ETF','REIT','INCOME_FUND']);
const idOK=row=>row&&row.id===row.market+':'+row.venue+':'+row.symbol&&row.currency===(row.market==='KR'?'KRW':'USD')&&/^(?:KR:(?:KRX-ETF|KOSPI|KOSDAQ):[A-Z0-9]{6}|US:US:[A-Z][A-Z0-9.-]{0,14})$/.test(row.id);
const excluded=row=>row.excluded===true||row.market==='US'&&['CONY','SPCX'].includes(row.symbol);
const int=n=>Number.isSafeInteger(n)&&n>=0;
const sourceOK=s=>{try{const u=new URL(s);return typeof s==='string'&&s.length<=2048&&u.protocol==='https:'&&!u.username&&!u.password;}catch{return false;}};
function resolve(row,type){
 if(row.market==='US'&&Object.hasOwn(requiredEvidence,row.symbol))return resolveResearchInstrument({symbol:row.symbol});
 const assetType=row.venue==='KRX-ETF'?'ETF':type;
 if(!REVIEW_ASSET_TYPES.includes(assetType))return null;
 return resolveResearchInstrument({symbol:row.symbol,instrument:{registered:true,market:row.market,currency:row.currency,symbol:row.symbol,assetType}});
}
const item=(key,state,expiresAt=null)=>({key,state,expiresAt});
const freshness=(key,end,now,window)=>item(key,end<now?'expired':end-now<=window?'due_soon':'current',end);
export function reviewChecklist({row,review,now=Date.now()}={}){
 const base={instrumentId:row?.id??null,state:'missing',items:[],gateReason:'identity_unconfirmed',execution:[],reviewOnly:true,actualOrder:false};
 if(!idOK(row)||!int(now))return base;
 if(excluded(row))return {...base,state:'excluded',gateReason:'excluded'};
 const gate=evaluateRegisteredOpportunity({row,review,now}); // Same decision gate, no hypothesis input.
 const r=review?.schema==='v17-instrument-risk-review'&&review.instrumentId===row.id?review:null;
 const resolved=resolve(row,r?.assetType);
 const items=[];
 if(!resolved)items.push(item('assetType','missing'));
 const validHeader=r?.reviewed===true&&int(r.reviewedAt)&&r.reviewedAt<=now;
 items.push(validHeader?freshness('riskReview',r.reviewedAt+30*D,now,3*D):item('riskReview',r?'unconfirmed':'missing'));
 for(const key of resolved?.requiredEvidence??[]){
  const e=r?.evidence?.[key];
  if(!e){items.push(item(key,'missing'));continue;}
  if(e.instrumentId!==row.id||e.verified!==true||!sourceOK(e.source)||!int(e.observedAt)||!int(e.validUntil)||!validHeader||e.observedAt>r.reviewedAt||e.validUntil<e.observedAt||!['clear','high'].includes(e.status)){items.push(item(key,'unconfirmed'));continue;}
  const expiry=Math.min(e.validUntil,r.reviewedAt+30*D);
  items.push(e.status==='high'&&expiry>=now?item(key,'high',expiry):freshness(key,expiry,now,3*D));
 }
 const c=r?.corporateActionReview,first=row.series?.[0]?.date;
 if(!c)items.push(item('corporateAction','missing'));
 else if(c.instrumentId!==row.id||c.verified!==true||c.noPriceDistortingEvent!==true||!sourceOK(c.source)||!int(c.reviewedAt)||!validHeader||c.reviewedAt<r.reviewedAt||c.reviewedAt>now||!first||!row.nextSession||c.checkedNextSession!==row.nextSession||!/^\d{8}$/.test(c.from)||!/^\d{8}$/.test(c.through)||c.from>first||c.through<row.date)items.push(item('corporateAction','unconfirmed'));
 else items.push(freshness('corporateAction',c.reviewedAt+D,now,2*H));
 const execution=[];
 if(Array.isArray(r?.executionReviews)){
  const counts=new Map();for(const e of r.executionReviews)counts.set(e?.accountAlias,(counts.get(e?.accountAlias)??0)+1);
  for(const e of r.executionReviews.slice(0,100)){
   const alias=e?.accountAlias;
   if(typeof alias!=='string'||!/^[a-z][a-z0-9_-]{0,31}$/i.test(alias)||counts.get(alias)!==1||e?.schema!=='v17-execution-review'||!['KIWOOM','TOSS'].includes(e.broker)||e.instrumentId!==row.id||e.currency!==row.currency||!row.nextSession||e.session!==row.nextSession||e.wholeShareLimitReservationSupported!==true){execution.push({accountAlias:typeof alias==='string'&&/^[a-z][a-z0-9_-]{0,31}$/i.test(alias)?alias:null,items:[item('executionScope','unconfirmed')]});continue;}
   const fields=['tick','fee',...(row.currency==='USD'?['fx']:[])];
   const list=fields.map(k=>{const v=e[k];if(!v)return item(k,'missing');if(v.reviewed!==true||!sourceOK(v.source)||!int(v.observedAt)||!int(v.validUntil)||v.observedAt>now||v.validUntil<v.observedAt||v.session!==row.nextSession)return item(k,'unconfirmed');return freshness(k,Math.min(v.validUntil,v.observedAt+D),now,2*H);});
   execution.push({accountAlias:alias,items:list});
  }
 }
 // "current" only means risk/action metadata is presently accepted by the existing gate,
 // not a verified official source, validated execution table or order eligibility.
 const state=gate.reason==='risk_high'?'high':items.some(x=>x.state==='expired')?'expired':items.some(x=>['missing','unconfirmed'].includes(x.state))?'missing':gate.reason!=='invalid_hypothesis'?'missing':items.some(x=>x.state==='due_soon')?'due_soon':'current';
 return {...base,state,items,gateReason:gate.reason,execution};
}
export function reviewOverview(rows,reviews,now=Date.now()){
 const seen=new Set(),items=[];
 for(const row of Array.isArray(rows)?rows:[]){if(!idOK(row)||seen.has(row.id))continue;seen.add(row.id);items.push(reviewChecklist({row,review:reviews?.[row.id],now}));}
 const counts={current:0,due_soon:0,missing:0,expired:0,high:0,excluded:0};
 for(const x of items)counts[x.state]++;
 return {counts,items,reviewOnly:true};
}
// Create an explicitly unverified skeleton for one registered instrument, never overwrite loaded review data.
export function createReviewDraft(row,assetType,{accountAlias='',broker=''}={}){
 if(!idOK(row)||excluded(row))throw Error('identity_or_exclusion');
 const resolved=resolve(row,assetType);if(!resolved)throw Error('asset_type_required');
 const id=row.id;
 const r={schema:'v17-instrument-risk-review',instrumentId:id,assetType:resolved.assetType??null,reviewed:false,reviewedAt:null,evidence:Object.fromEntries(resolved.requiredEvidence.map(k=>[k,{instrumentId:id,verified:false,source:'',observedAt:null,validUntil:null,status:null}])),corporateActionReview:{instrumentId:id,verified:false,noPriceDistortingEvent:null,source:'',from:row.series?.[0]?.date??null,through:row.date??null,checkedNextSession:row.nextSession??null,reviewedAt:null},executionReviews:[]};
 if(accountAlias||broker){if(!/^[a-z][a-z0-9_-]{0,31}$/i.test(accountAlias)||!['KIWOOM','TOSS'].includes(broker))throw Error('account_or_broker_required');
  const meta={reviewed:false,source:'',observedAt:null,validUntil:null,session:row.nextSession??null};
  r.executionReviews.push({schema:'v17-execution-review',instrumentId:id,accountAlias,broker,currency:row.currency,session:row.nextSession??null,wholeShareLimitReservationSupported:false,tick:{...meta,bands:[]},fee:{...meta,conservativeAllInUpperBound:false,rateBps:null,fixedKRW:null},fx:row.currency==='USD'?{...meta,conservativeUpperBound:false,krwPerUsdU:null}:null});
 }
 return JSON.stringify({schema:'v17-risk-review-bundle',reviews:[r]},null,2);
}
export function applySelectedReview(text,row,reviews={}){
 if(!idOK(row)||excluded(row))throw Error('identity_or_exclusion');
 const parsed=parseRiskReviews(text);if(Object.keys(parsed).length!==1||!Object.hasOwn(parsed,row.id))throw Error('selected_identity_mismatch');
 const merged={...reviews,[row.id]:parsed[row.id]};
 // Validate entire combined bundle before replacing any in-memory review.
 return parseRiskReviews(JSON.stringify({schema:'v17-risk-review-bundle',reviews:Object.values(merged)}));
}
export function exportReviewBundle(reviews={}){
 const bundle={schema:'v17-risk-review-bundle',reviews:Object.values(reviews)};
 const compact=JSON.stringify(bundle);parseRiskReviews(compact);
 const pretty=JSON.stringify(bundle,null,2);return pretty.length<=65536?pretty:compact;
}
