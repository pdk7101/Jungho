import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {reviewFscGapArtifact as row,reviewFscGapWindow as window} from '../research/history-fsc-gap-evidence.mjs';
// Invented data, calendar, entitlement and provenance; not market evidence.
const mode='synthetic',provider='FSC_DATA_GO_KR',symbol='003280',target={symbol,date:'20261224',kind:'stock',venue:'KOSPI'};
const sessions=Array.from({length:252},(_,i)=>new Date(Date.UTC(2026,11,24)-(251-i)*86400000).toISOString().slice(0,10));
const raw=sessions.map(d=>({symbol,trade_date:d.replaceAll('-',''),open:100,high:102,low:98,close:101,volume:20}));
const pack=x=>{const bytes=new TextEncoder().encode(JSON.stringify(x));return {bytes,sha256:createHash('sha256').update(bytes).digest('hex')}};
const payload={response:{header:{resultCode:'00'},body:{totalCount:1,pageNo:1,numOfRows:1,items:{item:{basDt:target.date,srtnCd:symbol,mkp:'100',hipr:'102',lopr:'98',clpr:'101',trqu:'20'}}}}};
const common={reviewed:true,evidenceRef:'synthetic reference',provider,dataset:'15094808',operation:'getStockPriceInfo_V3',symbol,venue:'KOSPI',market:'KR',currency:'KRW',priceBasis:'PUBLISHED_TRADE_PRICE',dataMode:mode,source:'synthetic FSC',capturedAt:'2026-12-29T08:00:00.000Z'};
function artifact(x=payload,patch={}){const p=pack(x);return {bytes:p.bytes,manifest:{...common,date:target.date,requestCount:1,httpStatus:200,redirected:false,sha256:p.sha256,...patch}};}
function baseArtifact(rows=raw.slice(0,-1),patch={}){const p=pack(rows);return {bytes:p.bytes,manifest:{...common,sha256:p.sha256,...patch}};}
const candidate=artifact(),base=baseArtifact();
const revision={reviewed:true,sameRevisionReviewed:true,evidenceRef:'synthetic revision',baseSha256:base.manifest.sha256,candidateSha256:candidate.manifest.sha256,dataMode:mode,provider,dataset:common.dataset,operation:common.operation,symbol,date:target.date,source:common.source};
const rights=['personal-analysis','storage','derived-data'].map(scope=>({provider,scope,reviewed:true,allowed:true,evidenceRef:'fixture',validFrom:'2026-01-01',validUntil:'2027-01-01'}));
const calendar={verified:true,evidenceRef:'fictional sessions',sessions},listing={verified:true,evidenceRef:'fictional listing',symbol,date:sessions[0]};
const adjustments=raw.map((r,i)=>({symbol,trade_date:r.trade_date,rawClose:r.close,adjustedClose:r.close,basis:'split-only',source:'fictional adjustment',provider,evidenceRef:'fictional vintage',verified:true,corporateActionsVerified:true,closeAt:sessions[i]+'T06:30:00Z',rawAvailableAt:sessions[i]+'T08:00:00.000Z',adjustmentVintageVerified:true,adjustmentAvailableAt:sessions[i]+'T08:00:00Z'}));
const input={target,mode,reviewedAt:new Date('2026-12-29T09:00:00Z'),candidate,base,revision,rights,calendar,listing,adjustments,decisionAt:'2026-12-24T09:00:00.000Z'};
let count=0;
function locked(r){assert.equal(r.providerCalls,0);assert.equal(r.backtestReady,false);assert.equal(r.analysisReady,false);assert.equal(r.storageAuthorized,false);assert.equal(r.executionAuthorized,false);assert.deepEqual(r.orders,[]);assert(!('rows' in r));}
function check(name,fn,patch,reason){const r=fn({...input,...patch});locked(r);assert.equal(r.status,'WAIT',name);assert.equal(r.reason,reason,name);count++;console.log('PASS '+name);}
function good(name,fn,patch,status,coverage){const r=fn({...input,...patch});locked(r);assert.equal(r.status,status);assert.equal(r.coverage,coverage);assert.equal(r.mode,'synthetic');assert.equal(r.provenanceAuthenticated,false);count++;console.log('PASS '+name);}
function changeItem(patch){const x=structuredClone(payload);Object.assign(x.response.body.items.item,patch);return artifact(x);}
function changeBody(patch){const x=structuredClone(payload);Object.assign(x.response.body,patch);return artifact(x);}
good('exact cached row',row,{},'CACHED_ROW_REVIEW_READY',1);
check('unreviewed response manifest',row,{candidate:artifact(payload,{reviewed:false})},'RESPONSE_MANIFEST_UNVERIFIED');
check('wrong data set',row,{candidate:artifact(payload,{dataset:'15094806'})},'RESPONSE_MANIFEST_UNVERIFIED');
check('response hash mismatch',row,{candidate:{...candidate,bytes:new TextEncoder().encode('{}')}},'RESPONSE_HASH_MISMATCH');
check('wrong symbol',row,{candidate:changeItem({srtnCd:'329200'})},'PROVIDER_ROW_REJECTED');
check('wrong trading day',row,{candidate:changeItem({basDt:'20261223'})},'PROVIDER_ROW_REJECTED');
check('invalid OHLC',row,{candidate:changeItem({hipr:'99'})},'PROVIDER_ROW_REJECTED');
check('invalid volume',row,{candidate:changeItem({trqu:'-1'})},'PROVIDER_ROW_REJECTED');
check('wrong page',row,{candidate:changeBody({pageNo:2})},'PAGE_UNVERIFIED');
check('extra provider row',row,{candidate:changeBody({totalCount:2,items:{item:[payload.response.body.items.item,payload.response.body.items.item]}})},'PROVIDER_ROW_REJECTED');
check('redirect refused',row,{candidate:artifact(payload,{redirected:true})},'RESPONSE_MANIFEST_UNVERIFIED');
check('no retention right',row,{rights:rights.slice(0,1)},'RIGHTS_UNVERIFIED');
check('count alone insufficient',window,{base:null},'BASE_ARTIFACT_REQUIRED');
check('cross-source base rejected',window,{base:baseArtifact(raw.slice(0,-1),{provider:'KRX'})},'BASE_SOURCE_OR_MODE_MISMATCH');
check('synthetic cannot become historical',window,{mode:'historical'},'RESPONSE_MANIFEST_UNVERIFIED');
check('duplicate target in base',window,{base:baseArtifact([...raw.slice(0,-2),raw.at(-1)])},'EXACT_251_OTHER_SESSIONS_REQUIRED');
check('base hash mismatch',window,{base:{...base,bytes:new TextEncoder().encode('[]')}},'HASH_MISMATCH');
check('unverified common revision',window,{revision:{...revision,sameRevisionReviewed:false}},'SAME_REVISION_UNVERIFIED');
check('revision hash not bound',window,{revision:{...revision,candidateSha256:'0'.repeat(64)}},'SAME_REVISION_UNVERIFIED');
check('unverified adjustment basis',window,{adjustments:[...adjustments.slice(0,-1),{...adjustments.at(-1),corporateActionsVerified:false}]},'PROVENANCE');
check('future publication barred',window,{decisionAt:'2026-12-24T07:00:00.000Z'},'FUTURE_PRICE');
check('availability after capture barred',window,{adjustments:[...adjustments.slice(0,-1),{...adjustments.at(-1),rawAvailableAt:'2026-12-30T08:00:00.000Z'}]},'RAW_AVAILABILITY_AFTER_CAPTURE');
good('252 synthetic review only',window,{},'SYNTHETIC_WINDOW_REVIEW_READY',252);
console.log(count+' new FSC cached-gap evidence scenarios passed; no live calls');
