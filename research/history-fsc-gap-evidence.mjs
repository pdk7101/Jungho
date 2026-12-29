// IEUM INVEST — Owner: 박정호; AI assistance: 이음. Cached bytes only.
// No transport, persistence, credentials, scheduling or analysis authorization.
// All manifest/revision/right assertions require independent review outside this module.
import {createHash} from 'node:crypto';
import {normalizeFsc} from './fsc-normalize.mjs';
import {verifyHistoryBytes} from './history-integrity.mjs';
import {reviewKRHistoryEvidence} from './history-kr-evidence-review.mjs';
import {reviewProviderRight} from './provider-rights-registry.mjs';
const provider='FSC_DATA_GO_KR';
const metadata=Object.freeze({stock:['15094808','getStockPriceInfo_V3'],etf:['15094806','getETFPriceInfo_V3']});
const hash=b=>createHash('sha256').update(b).digest('hex');
const sha=s=>typeof s==='string'&&/^[a-f0-9]{64}$/.test(s);
const ref=s=>typeof s==='string'&&!!s.trim();
const day=d=>typeof d==='string'&&/^\d{8}$/.test(d)&&Number.isFinite(Date.parse(d.slice(0,4)+'-'+d.slice(4,6)+'-'+d.slice(6)))&&new Date(d.slice(0,4)+'-'+d.slice(4,6)+'-'+d.slice(6)).toISOString().slice(0,10).replaceAll('-','')===d;
const stamp=s=>typeof s==='string'&&/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(s)&&Number.isFinite(Date.parse(s))&&new Date(s).toISOString()===s;
const int=x=>typeof x==='string'&&/^\d+$/.test(x)?Number(x):typeof x==='number'?x:NaN;
const bytesOk=(b,max)=>b instanceof Uint8Array&&b.length>0&&b.length<=max;
const denied=(stage,reason)=>({status:'WAIT',stage,reason,backtestReady:false,analysisReady:false,executionAuthorized:false,storageAuthorized:false,providerCalls:0,orders:[],researchOnly:true});
const ready=(status,mode,coverage)=>({...denied('review','INDEPENDENT_REVIEW_REQUIRED'),status,mode,coverage,provenanceAuthenticated:false});
function context({target,mode,reviewedAt,rights}){
 if(!['synthetic','historical'].includes(mode)||!target||!Object.hasOwn(metadata,target.kind)||!/^\d{6}$/.test(target.symbol??'')||!day(target.date)||
    (target.kind==='etf'?target.venue!=='KRX-ETF':!['KOSPI','KOSDAQ'].includes(target.venue))||
    !(reviewedAt instanceof Date)||!Number.isFinite(+reviewedAt))return denied('context','INVALID_TARGET_OR_MODE');
 if(!['personal-analysis','storage','derived-data'].every(scope=>reviewProviderRight(rights,provider,scope,reviewedAt).allowed))return denied('rights','RIGHTS_UNVERIFIED');
 return null;
}
function manifestOk(m,target,mode,reviewedAt){
 const [dataset,operation]=metadata[target.kind];
 return m?.reviewed===true&&ref(m.evidenceRef)&&m.provider===provider&&m.dataset===dataset&&m.operation===operation&&
    m.symbol===target.symbol&&m.venue===target.venue&&m.market==='KR'&&m.currency==='KRW'&&m.priceBasis==='PUBLISHED_TRADE_PRICE'&&
    m.dataMode===mode&&ref(m.source)&&sha(m.sha256)&&stamp(m.capturedAt)&&Date.parse(m.capturedAt)<=+reviewedAt;
}
function readCandidate(options){
 const invalid=context(options);if(invalid)return {error:invalid};
 const {target,mode,reviewedAt,candidate}=options;
 const m=candidate?.manifest;
 if(!manifestOk(m,target,mode,reviewedAt)||m.date!==target.date||m.requestCount!==1||m.httpStatus!==200||m.redirected!==false||
  new Date(Date.parse(m.capturedAt)+9*3600000).toISOString().slice(0,10).replaceAll('-','')<target.date)return {error:denied('candidate','RESPONSE_MANIFEST_UNVERIFIED')};
 if(!bytesOk(candidate.bytes,262144)||hash(candidate.bytes)!==m.sha256)return {error:denied('candidate','RESPONSE_HASH_MISMATCH')};
 let body;try{body=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(candidate.bytes));}catch{return {error:denied('candidate','INVALID_JSON')};}
 const p=body?.response?.body;
 if(int(p?.pageNo)!==1||!Number.isSafeInteger(int(p?.numOfRows))||int(p?.numOfRows)<1)return {error:denied('candidate','PAGE_UNVERIFIED')};
 const n=normalizeFsc(body,{code:target.symbol},[target.date]);
 if(!n.ok)return {error:denied('candidate','PROVIDER_ROW_REJECTED')};
 const {date,values:[open,high,low,close,volume]}=n.rows[0];
 return {row:{symbol:target.symbol,trade_date:date,open,high,low,close,volume}};
}
export function reviewFscGapArtifact(options={}){
 try{const c=readCandidate(options);return c.error??ready('CACHED_ROW_REVIEW_READY',options.mode,1);}
 catch{return denied('candidate','INVALID_INPUT');}
}
// A 251-count diagnostic or a KRX reference cannot be used as the raw base.
// Both actual cached artifacts and externally reviewed same-revision evidence required.
export function reviewFscGapWindow(options={}){
 try{
  const c=readCandidate(options);if(c.error)return c.error;
  const {target,mode,reviewedAt,base,candidate,revision,calendar,listing,adjustments,rights,decisionAt}=options;
  if(!base?.bytes||!base?.manifest)return denied('base','BASE_ARTIFACT_REQUIRED');
  const bm=base.manifest,cm=candidate.manifest;
  if(!manifestOk(bm,target,mode,reviewedAt)||bm.source!==cm.source)return denied('base','BASE_SOURCE_OR_MODE_MISMATCH');
  if(!bytesOk(base.bytes,1048576))return denied('base','BASE_ARTIFACT_INVALID');
  const raw=verifyHistoryBytes({bytes:base.bytes,sha256:bm.sha256,source:bm.source});
  if(raw.status!=='RAW_INVENTORY_READY'||raw.hashVerified!==true)return denied('base',raw.reason);
  if(raw.rows.length!==251||raw.rows.some(r=>r.symbol!==target.symbol||r.trade_date===target.date))return denied('base','EXACT_251_OTHER_SESSIONS_REQUIRED');
  if(!revision||revision.reviewed!==true||revision.sameRevisionReviewed!==true||!ref(revision.evidenceRef)||
    revision.baseSha256!==bm.sha256||revision.candidateSha256!==cm.sha256||revision.dataMode!==mode||
    revision.provider!==provider||revision.dataset!==cm.dataset||revision.operation!==cm.operation||
    revision.symbol!==target.symbol||revision.date!==target.date||revision.source!==cm.source)return denied('revision','SAME_REVISION_UNVERIFIED');
  if(!stamp(decisionAt)||Date.parse(decisionAt)>+reviewedAt)return denied('timing','DECISION_TIME_UNVERIFIED');
  if(!Array.isArray(adjustments)||adjustments.some(e=>!stamp(e?.rawAvailableAt)||Date.parse(e.rawAvailableAt)>Date.parse(e.trade_date===target.date?cm.capturedAt:bm.capturedAt)))return denied('timing','RAW_AVAILABILITY_AFTER_CAPTURE');
  const merged=[...raw.rows,c.row].sort((a,b)=>a.trade_date.localeCompare(b.trade_date));
  const bytes=new TextEncoder().encode(JSON.stringify(merged));
  // Digest identifies the derived in-memory artifact, not provider authenticity.
  const review=reviewKRHistoryEvidence({bytes,manifest:{...bm,sha256:hash(bytes),evidenceRef:revision.evidenceRef},
    calendar,listing,adjustments,rights,reviewedAt,decisionAt});
  if(review.status!=='EVIDENCE_REVIEW_READY')return denied(review.stage,review.reason);
  // Existing reviewer is used for fixture validation too; never emit historical
  // rows or authorize backtesting, including if the caller supplied synthetic mode.
  return ready(mode==='synthetic'?'SYNTHETIC_WINDOW_REVIEW_READY':'HISTORICAL_WINDOW_REVIEW_READY',mode,252);
 }catch{return denied('input','INVALID_INPUT');}
}
