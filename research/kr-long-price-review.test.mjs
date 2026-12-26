import test from 'node:test';
import assert from 'node:assert/strict';
import {reviewKrLongPrice as review} from './kr-long-price-review.mjs';
import {reviewKrSplitPricePair} from './kr-split-price-pair-review.mjs';
import {technicalMetrics,technicalPriceOnlyResearchMetrics} from './technical-metrics.mjs';
import {instrument} from '../instrument-registry.mjs';
const dates=Array.from({length:252},(_,i)=>new Date(Date.UTC(2025,0,1+i)).toISOString().slice(0,10).replaceAll('-',''));
function fixture(venue='KOSPI',symbol='003280'){
 const id=instrument({market:'KR',venue,symbol,name:'Synthetic test'}).id;
 const bar=(p,d)=>({date:d,open:p,high:p,low:p,close:p});
 const base=dates.map(d=>bar(50,d)),raw=dates.map((d,i)=>bar(i<126?100:50,d));
 return {instrumentId:id,asOf:dates.at(-1),sessions:[...dates],coverage:{instrumentId:id,status:'REVIEWED_COMPLETE',from:dates[0],through:dates.at(-1),sourceRef:'https://example.invalid/coverage'},actions:[{instrumentId:id,effectiveDate:dates[126],publishedDate:dates[100],kind:'SPLIT',oldShares:1,newShares:2,sourceRef:'https://example.invalid/event'}],raw:{instrumentId:id,currency:'KRW',priceBasis:'raw',sourceRef:'https://example.invalid/raw',rows:raw},candidate:{instrumentId:id,currency:'KRW',priceBasis:'split-adjusted',sourceRef:'https://example.invalid/candidate',rows:base}};
}
const run=pair=>review({mode:'synthetic-review',pair});
test('canonical KOSPI,KOSDAQ,ETF IDs from registry',()=>{for(const [v,s] of [['KOSPI','003280'],['KOSDAQ','000001'],['KRX-ETF','329200']])assert.equal(run(fixture(v,s)).status,'PRICE_METRICS_REVIEW_ONLY')});
test('noncanonical old KRX-KOSPI alias blocked',()=>{const x=fixture();x.instrumentId='KR:KRX-KOSPI:003280';assert.equal(reviewKrSplitPricePair(x).reason,'IDENTITY')});
test('flat adjusted series avoids split-induced apparent loss, no volume assumption',()=>{const x=fixture(),before=JSON.stringify(x),r=run(x);assert.equal(r.metrics.ma200,50);assert.equal(r.metrics.rsi14,50);assert.equal(r.metrics.macd,0);assert.equal(r.metrics.drawdown252,0);assert.equal(r.metrics.atr14,0);assert.equal(r.metrics.close,50);assert.equal(r.metrics.volumeRatio,null);assert.equal(r.analysisReady,false);assert.equal(r.verified,false);assert.equal(r.volumeVerified,false);assert.deepEqual(r.orders,[]);assert.equal(JSON.stringify(x),before);assert.equal(Object.hasOwn(r,'direction'),false)});
test('full OHLCV existing contract still rejects missing volume even with caller priceOnly flag',()=>{const x=fixture(),r=technicalMetrics({market:'KR',bars:x.candidate.rows,expected:x.asOf,verifiedSessions:x.sessions,evidenceConfirmed:true,priceOnly:true});assert.equal(r.reason,'OHLCV')});
test('no mode cannot compute',()=>assert.equal(review({pair:fixture()}).reason,'SYNTHETIC_ONLY'));
test('short history cannot compute',()=>{const x=fixture();x.sessions.pop();assert.equal(run(x).reason,'MISSING_SESSIONS')});
test('incorrect adjusted price cannot compute',()=>{const x=fixture();x.candidate.rows[0]={date:dates[0],open:100,high:100,low:100,close:100};assert.equal(run(x).reason,'PRICE_MISMATCH')});
test('unsupported event cannot compute',()=>{const x=fixture();x.actions[0].kind='DIVIDEND';assert.equal(run(x).reason,'UNSUPPORTED_EVENT')});
test('unverified event coverage cannot compute',()=>{const x=fixture();x.coverage.status='UNKNOWN';assert.equal(run(x).reason,'COVERAGE')});
test('price-only kernel retains evidence requirement',()=>{const x=fixture();assert.equal(technicalPriceOnlyResearchMetrics({market:'KR',bars:x.candidate.rows,expected:x.asOf,verifiedSessions:x.sessions}).reason,'EVIDENCE')});
test('price-only matches full price calculations with verified volume input, ratio remains unavailable',()=>{const x=fixture(),bars=x.candidate.rows.map((b,i)=>({...b,volume:i===251?200:100}));const input={market:'KR',bars,expected:x.asOf,verifiedSessions:x.sessions,evidenceConfirmed:true};const a=technicalMetrics(input),b=technicalPriceOnlyResearchMetrics(input);assert.equal(a.metrics.volumeRatio,2);assert.equal(b.metrics.volumeRatio,null);assert.deepEqual({...a.metrics,volumeRatio:null},b.metrics)});
