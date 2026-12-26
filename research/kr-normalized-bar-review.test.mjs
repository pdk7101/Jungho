import assert from 'node:assert/strict';
import {reviewBar} from './kr-normalized-bar-review.mjs';
const e={symbol:'329200',listingDate:'20200101',sessions:['20261224']};
const b={symbol:e.symbol,currency:'KRW',date:'20261224',priceKind:'trade',adjustment:'raw',open:100,high:110,low:90,close:105,volume:1000};
assert.deepEqual(reviewBar(b,e),{accepted:true,reason:'normalized-shape-only',verified:false,analysisReady:false});
const cases=[['symbol','OTHER'],['currency','USD'],['date','20261225'],['date','bad'],['priceKind','NAV'],['adjustment','split'],['open',0],['high',99],['low',106],['close',NaN],['volume',-1],['volume',1.5],['volume',Infinity]];
for(const [k,v] of cases){const r=reviewBar({...b,[k]:v},e);assert.equal(r.accepted,false,k);assert.equal(r.analysisReady,false,k);}
assert.equal(reviewBar(b,{...e,listingDate:'20261225'}).accepted,false);
console.log('15 synthetic checks passed');
