// Offline research intake only. Metadata is a caller attestation, not authenticated
// provider evidence. No network, persistence, signals, credential handling or orders.
import {instrument} from '../instrument-registry.mjs';
import {reviewOwnerAnalysisRights} from './owner-analysis-rights.mjs';
import {ownerHorizonReview} from './owner-horizon-review.mjs';
import {partialPriceMetrics} from './partial-price-metrics.mjs';
const fields=['open','high','low','close','volume'];
const date=d=>typeof d==='string'&&/^\d{8}$/.test(d)&&Number.isFinite(Date.parse(d.slice(0,4)+'-'+d.slice(4,6)+'-'+d.slice(6)+'T00:00:00Z'))&&new Date(d.slice(0,4)+'-'+d.slice(4,6)+'-'+d.slice(6)+'T00:00:00Z').toISOString().slice(0,10).replaceAll('-','')===d;
const tag=s=>typeof s==='string'&&/^[A-Za-z0-9_.:-]{1,120}$/.test(s);
const pageToken=s=>typeof s==='string'&&s.length>0&&s.length<=2048&&/^[!-~]+$/.test(s);
const boolEvidence=x=>x?.confirmed===true&&tag(x.evidenceId);
const barOk=b=>b&&fields.every(k=>k==='volume'?Number.isSafeInteger(b[k])&&b[k]>=0:typeof b[k]==='number'&&Number.isFinite(b[k])&&b[k]>0)&&b.low<=Math.min(b.open,b.close)&&b.high>=Math.max(b.open,b.close);
const krNum=s=>typeof s==='string'&&/^(?:\d+|\d{1,3}(?:,\d{3})+)$/.test(s)?Number(s.replaceAll(',','')):NaN;
const et=new Intl.DateTimeFormat('en-US',{timeZone:'America/New_York',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23'});
function usDate(t){
 if(typeof t!=='string'||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/.test(t)||!Number.isFinite(Date.parse(t)))return null;
 if(new Date(t).toISOString().replace('.000Z','Z')!==t)return null;
 const p=Object.fromEntries(et.formatToParts(new Date(t)).map(x=>[x.type,x.value]));
 return p.hour==='00'&&p.minute==='00'&&p.second==='00'?p.year+p.month+p.day:null;
}
function finiteRows(rows,allowed){
 const result=new Map();for(const b of rows){if(!barOk(b)||!allowed.has(b.date)||result.has(b.date))return null;result.set(b.date,b);}
 return result;
}
function alpaca(series,i,mode,allowed,batch){
 if(!series||series.adjustment!==mode||series.endpoint!=='ALPACA_V2_SINGLE'||
 series.symbol!==i.symbol||series.instrumentId!==i.id||series.currency!==i.currency||
 series.feed!=='sip'||series.timeframe!=='1Day'||series.sessionBasis!=='PROVIDER_DAILY'||
 series.batchId!==batch||!tag(series.artifactId)||!date(series.asof)||
 !Array.isArray(series.pages)||!series.pages.length||series.pages.length>10)return null;
 const tokens=new Set();let previous=null;const rows=[];
 for(const page of series.pages){
  if(!page||page.requestToken!==previous||page.symbol!==i.symbol||!Array.isArray(page.bars)||
   page.bars.length>10000||!(page.next_page_token===null||pageToken(page.next_page_token)))return null;
  if(previous!==null&&tokens.has(previous))return null;
  if(previous!==null)tokens.add(previous);
  for(const b of page.bars){if(!b)return null;rows.push({date:usDate(b.t),open:b.o,high:b.h,low:b.l,close:b.c,volume:b.v});}
  previous=page.next_page_token;
 }
 if(previous!==null)return null;
 return finiteRows(rows,allowed);
}
function krx(series,i,allowed,batch){
 if(!series||series.endpoint!=='KRX_ETF_DAILY'||i.venue!=='KRX-ETF'||series.instrumentId!==i.id||
 series.currency!=='KRW'||series.batchId!==batch||!tag(series.artifactId)||
 series.priceBasis!=='PUBLISHED_TRADE_PRICE'||series.sessionBasis!=='PROVIDER_DAILY'||
 series.adjustment!=='UNSPECIFIED'||!Array.isArray(series.rows)||series.rows.length>252)return null;
 const rows=[];for(const b of series.rows){
  if(!b||b.ISU_CD!==i.symbol)return null;
  const x={date:b.BAS_DD,open:krNum(b.TDD_OPNPRC),high:krNum(b.TDD_HGPRC),low:krNum(b.TDD_LWPRC),close:krNum(b.TDD_CLSPRC),volume:krNum(b.ACC_TRDVOL)};
  if(fields.some(k=>!Number.isSafeInteger(x[k])))return null;rows.push(x);
 }
 return finiteRows(rows,allowed);
}
// FSC cached single-page response; no network or raw retention.
function fsc(series,i,allowed,batch,asOf){
 const dataset=i.venue==='KRX-ETF'?'15094806':'15094808';
 if(!series||series.dataset!==dataset||series.instrumentId!==i.id||series.currency!=='KRW'||series.batchId!==batch||!tag(series.artifactId)||series.asof!==asOf||series.priceBasis!=='PUBLISHED_TRADE_PRICE'||series.sessionBasis!=='PROVIDER_DAILY')return null;
 const h=series.response?.header,b=series.response?.body;
 const integer=x=>typeof x==='string'&&/^\d+$/.test(x)?Number(x):typeof x==='number'?x:NaN;
 if(!['00','0'].includes(String(h?.resultCode))||integer(b?.totalCount)!==allowed.size||integer(b?.pageNo)!==1||integer(b?.numOfRows)<allowed.size)return null;
 const item=b?.items?.item,rows=Array.isArray(item)?item:item&&typeof item==='object'?[item]:[];
 if(rows.length!==allowed.size)return null;
 const bars=[];
 for(const r of rows){
  if(r?.srtnCd!==i.symbol)return null;
  const x={date:r.basDt,open:integer(r.mkp),high:integer(r.hipr),low:integer(r.lopr),close:integer(r.clpr),volume:integer(r.trqu)};
  if(fields.some(k=>!Number.isSafeInteger(x[k])))return null;
  bars.push(x);
 }
 return finiteRows(bars,allowed);
}
function inspectProviderHistory(input={},onAccepted){
 const base={verified:false,analysisReady:false,execute:false,orders:[],deletions:[],coverage:0};
 const wait=reason=>({...base,status:'UNAVAILABLE',reason});
 if(!input||typeof input!=='object')return wait('INPUT');
 let i;try{i=instrument(input.identity);}catch{return wait('IDENTITY');}
 const {identity,asOf,listingDate,expectedDates,entitlement,calendar,identityEvidence,batchId,raw,split,kr,fscCache}=input;
 if(identity.id!==i.id||identity.currency!==i.currency||!date(asOf)||!date(listingDate)||listingDate>asOf||!tag(batchId))return wait('IDENTITY_OR_DATE');
 if(!boolEvidence(calendar)||!boolEvidence(identityEvidence)||!Array.isArray(expectedDates)||!expectedDates.length||expectedDates.length>252||
 expectedDates.some((d,n)=>!date(d)||d<listingDate||d>asOf||(n&&d<=expectedDates[n-1])))return wait('EXPECTED_DATES');
 if(!boolEvidence(entitlement)||entitlement.provider!==(i.market==='US'?'ALPACA':fscCache?'FSC':'KRX')||
 entitlement.freeOnly!==true||entitlement.privateUseAuthorized!==true||
 !date(entitlement.observedOn)||!date(entitlement.validThrough)||entitlement.observedOn>asOf||entitlement.validThrough<asOf||
 (i.market==='US'&&entitlement.feed!=='sip'))return wait('ENTITLEMENT_UNCONFIRMED');
 const allowed=new Set(expectedDates);
 let a,b;
 if(i.market==='US'){
  a=alpaca(raw,i,'raw',allowed,batchId);b=alpaca(split,i,'split',allowed,batchId);
  if(!a||!b||raw.artifactId===split.artifactId||raw.asof!==split.asof||raw.asof!==asOf)return wait('PAIR_METADATA_OR_ROWS');
  if(a.size!==b.size||[...a.keys()].some(d=>!b.has(d)))return wait('PAIR_DATES');
 }else{
  a=fscCache?fsc(fscCache,i,allowed,batchId,asOf):krx(kr,i,allowed,batchId);
  if(!a)return wait(fscCache?'FSC_METADATA_OR_ROWS':'KRX_METADATA_OR_ROWS');
 }
 const missing=expectedDates.filter(d=>!a.has(d)),changed=[];
 if(b)for(const d of expectedDates){if(a.has(d)&&fields.some(k=>a.get(d)[k]!==b.get(d)[k]))changed.push(d);}
 if(onAccepted)onAccepted({i,bars:expectedDates.filter(d=>a.has(d)).map(d=>(b??a).get(d)),missing});
 return {...base,status:'INTAKE_ONLY',reason:missing.length?'MISSING_DATES':expectedDates.length<252?'SHORT_HISTORY':changed.length?'SPLIT_DIFFERENCES_REVIEW':'STRUCTURE_ONLY',
  instrumentId:i.id,provider:entitlement.provider,coverage:a.size,expected:expectedDates.length,missing,changed,
  // Same batch does not prove vendor revision consistency; no evidence ID becomes trusted here.
  entitlementAuthenticated:false,revisionConfirmed:false,sessionCoverageConfirmed:false,adjustmentConfirmed:false};
}

export function reviewProviderHistory(input={}){
 return inspectProviderHistory(input);
}

// Existing cached provider artifacts only. The independent review record is a
// caller-supplied attestation tied to the exact batch, not authenticated here.
// Never persist, request data, or grant rights. No automatic trade permission.
export function ownerProviderHorizonReview({scope,records,now,instrument:registered,input,review,expected,horizon,incomeEvidence}={}){
 const deny=(reason,diagnostics=null)=>({status:'blocked',reason,diagnostics,result:null,metrics:null,analysisReady:false,orders:[]});
 let i;try{i=instrument(registered);}catch{return deny('identity-or-date');}
 if(registered.id!==i.id||!date(expected)||input?.identity?.id!==i.id||
    !Array.isArray(input?.expectedDates)||input.expectedDates.at(-1)!==expected||!date(input.asOf)||input.asOf<expected)return deny('identity-or-date');
 const provider=i.market==='US'?'ALPACA':input?.fscCache?'FSC':'KRX';
 const rights=reviewOwnerAnalysisRights({scope,records,now,providers:[provider]});
 if(!rights.allowed)return deny(rights.reason);
 let normalized;
 const diagnostics=inspectProviderHistory(input,data=>{normalized=data;});
 if(!normalized)return deny(diagnostics.reason,diagnostics);
 if(normalized.missing.length)return deny('MISSING_DATES',diagnostics);
 const artifactIds=i.market==='US'?[input.raw.artifactId,input.split.artifactId]:[input.fscCache?.artifactId??input.kr.artifactId];
 const priceBasis=i.market==='US'?'SPLIT_ADJUSTED':'PUBLISHED_TRADE_PRICE_NO_ADJUSTMENT_NEEDED';
 const same=(a,b)=>Array.isArray(a)&&a.length===b.length&&a.every((v,n)=>v===b[n]);
 if(!review||!tag(review.evidenceId)||review.reviewed!==true||
    review.instrumentId!==i.id||review.provider!==provider||review.batchId!==input.batchId||
    review.asOf!==input.asOf||review.expected!==expected||review.priceBasis!==priceBasis||
    !same(review.artifactIds,artifactIds)||!same(review.sessions,input.expectedDates)||
    review.calendarEvidenceId!==input.calendar.evidenceId||
    review.identityEvidenceId!==input.identityEvidence.evidenceId||
    review.entitlementEvidenceId!==input.entitlement.evidenceId||
    review.revisionReviewed!==true||review.sessionCoverageReviewed!==true||
    review.adjustmentReviewed!==true||review.volumeReviewed!==true)return deny('evidence-unconfirmed',diagnostics);
 const bars=normalized.bars,verifiedSessions=[...input.expectedDates];
 const partial=partialPriceMetrics({bars,sessions:verifiedSessions,expected,evidenceConfirmed:true});
 if(!partial.metrics)return deny(partial.reason,diagnostics);
 const packet={provider,instrumentId:i.id,market:i.market,expected,bars,verifiedSessions,
    identityReviewed:true,calendarReviewed:true,sourceReviewed:true,adjustmentReviewed:true,volumeReviewed:true};
 const out=ownerHorizonReview({scope,records,now,instrument:registered,packet,expected,horizon,incomeEvidence});
 return {...out,diagnostics,metrics:partial.metrics,readiness:partial.readiness,priceBasis,reviewEvidenceId:review.evidenceId,
    analysisReady:false,orders:[]};
}
