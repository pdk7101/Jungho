import test from 'node:test';
import assert from 'node:assert/strict';
import {reviewKrSplitPricePair as review} from './kr-split-price-pair-review.mjs';
const id='KR:KRX-KOSPI:000001',dates=['20260102','20260105','20260106','20260107'];
const bars=p=>p.map((v,i)=>({date:dates[i],open:v,high:v,low:v,close:v,volume:100}));
const action=(date,oldShares,newShares,kind)=>({instrumentId:id,effectiveDate:date,publishedDate:'20260101',oldShares,newShares,kind,sourceRef:'https://example.invalid/event'});
function fixture(){return {instrumentId:id,asOf:dates.at(-1),sessions:[...dates],coverage:{instrumentId:id,status:'REVIEWED_COMPLETE',from:dates[0],through:dates.at(-1),sourceRef:'https://example.invalid/coverage'},actions:[action(dates[1],1,2,'SPLIT'),action(dates[3],2,1,'REVERSE_SPLIT')],raw:{instrumentId:id,currency:'KRW',priceBasis:'raw',sourceRef:'https://example.invalid/raw',rows:bars([100,50,55,110])},candidate:{instrumentId:id,currency:'KRW',priceBasis:'split-adjusted',sourceRef:'https://example.invalid/adjusted',rows:bars([100,100,110,110])}}}
test('two actions, exact date boundaries, no mutation, not runtime verified',()=>{const x=fixture(),before=JSON.stringify(x),r=review(x);assert.equal(r.matched,true);assert.equal(r.events,2);assert.equal(r.verified,false);assert.equal(r.analysisReady,false);assert.equal(r.volumeVerified,false);assert.equal(r.totalReturnVerified,false);assert.deepEqual(r.orders,[]);assert.equal(JSON.stringify(x),before)});
test('no events only with reviewed complete date coverage',()=>{const x=fixture();x.actions=[];x.candidate.rows=structuredClone(x.raw.rows);assert.equal(review(x).matched,true);x.coverage.status='UNKNOWN';assert.equal(review(x).matched,false)});
for(const [name,edit,reason] of [
 ['missing coverage',x=>delete x.coverage,'COVERAGE'],
 ['short coverage',x=>x.coverage.from=dates[1],'COVERAGE'],
 ['wrong instrument',x=>x.actions[0].instrumentId='KR:KRX-KOSPI:000002','EVENT_IDENTITY_OR_DATE'],
 ['future publication',x=>x.actions[0].publishedDate=dates[2],'EVENT_IDENTITY_OR_DATE'],
 ['invalid date',x=>x.actions[0].effectiveDate='20260230','EVENT_IDENTITY_OR_DATE'],
 ['first day event',x=>x.actions[0].effectiveDate=dates[0],'EVENT_IDENTITY_OR_DATE'],
 ['duplicate effective date',x=>x.actions.push({...x.actions[0]}),'EVENT_IDENTITY_OR_DATE'],
 ['cash dividend unsupported',x=>x.actions[0].kind='DIVIDEND','UNSUPPORTED_EVENT'],
 ['zero ratio',x=>x.actions[0].newShares=0,'RATIO'],
 ['reversed split ratio',x=>x.actions[0].newShares=1,'RATIO'],
 ['wrong candidate basis',x=>x.candidate.priceBasis='raw','PAIR'],
 ['same source',x=>x.candidate.sourceRef=x.raw.sourceRef,'PAIR'],
 ['missing bar',x=>x.candidate.rows.pop(),'PAIR'],
 ['invalid OHLC',x=>x.raw.rows[0].low=101,'PAIR'],
 ['wrong earlier factor',x=>x.candidate.rows[0]= {...x.candidate.rows[0],open:50,high:50,low:50,close:50},'PRICE_MISMATCH'],
 ['latest altered',x=>x.candidate.rows[3]={...x.candidate.rows[3],open:111,high:111,low:111,close:111},'PRICE_MISMATCH']
])test(name,()=>{const x=fixture();edit(x);const r=review(x);assert.equal(r.matched,false);assert.equal(r.reason,reason);assert.equal(r.analysisReady,false)});
test('single split: before event 100 becomes 50, event session remains 50',()=>{const x=fixture();x.actions=x.actions.slice(0,1);x.raw.rows=bars([100,50,55,60]);x.candidate.rows=bars([50,50,55,60]);assert.equal(review(x).matched,true);x.candidate.rows[1]={...x.candidate.rows[1],open:25,high:25,low:25,close:25};assert.equal(review(x).matched,false)});
test('252 daily synthetic sessions, no action, no certification',()=>{const x=fixture();const d=Array.from({length:252},(_,i)=>new Date(Date.UTC(2025,0,i+1)).toISOString().slice(0,10).replaceAll('-',''));x.sessions=d;x.asOf=d.at(-1);x.coverage.from=d[0];x.coverage.through=x.asOf;x.actions=[];x.raw.rows=d.map(date=>({date,open:100,high:110,low:90,close:105}));x.candidate.rows=structuredClone(x.raw.rows);const r=review(x);assert.equal(r.matched,true);assert.equal(r.sessions,252);assert.equal(r.verified,false)});
