import assert from 'node:assert/strict';
import {initialPreview,previewAdd} from '../registry-ui-preview.mjs';
import {publishedFx,publishedDaily,mergeReferenceDaily,readLegacyBasis,consolidated} from '../registry-consolidated-v17.mjs';
import {aliases} from '../legacy-registry-preview.mjs';
import {instrument,holdingId} from '../instrument-registry.mjs';
import {closeContext} from './us-close-calendar.mjs';
const now=Date.parse('2026-11-27T05:00:00Z'),expected=closeContext(new Date(now)).expected;
const payload={market:'US',currency:'USD',isRealtime:false,fx:{ok:true,usdKrw:1400,observedAt:'2026-11-26T23:00:00Z'},items:[{id:'schd',ticker:'SCHD',ok:true,currency:'USD',date:expected,close:10,bars:Array.from({length:40},()=>({date:expected,close:10}))}]};
const fx=publishedFx(payload,now);assert.equal(fx.rate,1400);
assert.equal(publishedFx({...payload,fx:{...payload.fx,observedAt:'2026-11-20T00:00:00Z'}},now),null);
assert.equal(publishedFx({...payload,fx:{...payload.fx,observedAt:'2026-11-28T00:00:00Z'}},now),null);
const daily=publishedDaily(payload,now);assert.equal(daily.bySymbol.SCHD.close,10);
assert.equal(publishedDaily({...payload,items:[{...payload.items[0],ticker:'QQQM'}]},now).bySymbol.QQQM,undefined);
assert.equal(mergeReferenceDaily(daily,{expectedDate:'20260101',bySymbol:{}}).bySymbol.SCHD.close,10);
assert.equal(mergeReferenceDaily(daily,{expectedDate:expected,bySymbol:{SCHD:{symbol:'SCHD',currency:'USD',date:expected,close:11,valuationSource:'Alpaca SIP raw daily'}}}).bySymbol.SCHD.close,11);
assert.equal(mergeReferenceDaily(daily,{expectedDate:expected,bySymbol:{SCHD:{symbol:'SCHD',currency:'USD',date:expected,close:11,source:'Alpaca SIP split daily'}}}).bySymbol.SCHD,undefined);
const keys={'kiwoom-isa':'isa-private-positions-v1','toss-kr':'isa-private-toss-domestic-holdings-v1','toss-us':'isa-us-holdings-v1'},data={};
for(const a of aliases){data[keys[a.account]]??={};data[keys[a.account]][a.legacyId]={qty:0};}
data[keys['toss-us']].schd={qty:2,krwAvg:12000};
const legacyBasis=readLegacyBasis({getItem:k=>JSON.stringify(data[k])});
assert.equal(Object.keys(legacyBasis).length,20);
assert.equal(legacyBasis['toss-us|US:US:SCHD'].avgKRW,12000);
assert.equal(readLegacyBasis({getItem:()=>null})['toss-us|US:US:SCHD'].qty,null);
let model=initialPreview();const a=previewAdd(model,{account:'toss-us',symbol:'QQQM',name:'QQQM'});model=a.model;
const b=previewAdd(model,{account:'toss-kr',venue:'KRX-ETF',symbol:'0167B0',name:'SOL'});model=b.model;
const newBasis={[a.id]:{qty:1,avgKRW:10000,netDistributionsKRW:100},[b.id]:{qty:0,avgKRW:null,netDistributionsKRW:0}};
const inputs={now,fx,daily:mergeReferenceDaily(daily,{expectedDate:expected,bySymbol:{QQQM:{symbol:'QQQM',currency:'USD',date:expected,close:20,source:'Alpaca SIP raw daily'}}})};
const opts={legacyBasis,newBasis,inputs,legacyConfirmed:true,newConfirmed:true,registryConfirmed:true};
const total=consolidated(model,opts);assert.equal(total.all.count,22);assert.equal(total.all.cost,34000);assert.equal(total.all.value,56000);assert.equal(total.all.profit,22000);assert.equal(total.all.newNetDistributionsKRW,100);assert.equal(total.all.combinedNetDistributionsKRW,null);
assert.equal(total.accounts['toss-us'].cost,34000);
assert.equal(consolidated(model,{...opts,registryConfirmed:false}).all.cost,null);
assert.equal(consolidated(model,{...opts,legacyConfirmed:false}).all.cost,null);
assert.equal(consolidated(model,{...opts,newConfirmed:false}).all.cost,null);
assert.equal(consolidated(model,{...opts,inputs:{...inputs,fx:null}}).all.value,null);
assert.equal(consolidated(model,{...opts,newBasis:{}}).all.cost,null);
console.log('PASS: shared reference FX, read-only legacy input, account identity, confirmed complete valuation, separate distributions');


{
 const old={expectedDate:'20261223',bySymbol:{SCHD:{symbol:'SCHD',currency:'USD',date:'20261223',close:10}}};
 const latest={expectedDate:'20261224',bySymbol:{SCHD:{symbol:'SCHD',currency:'USD',date:'20261224',close:11,source:'Alpaca SIP raw daily'}}};
 assert.equal(mergeReferenceDaily(old,latest),latest);
 assert.equal(mergeReferenceDaily(latest,old),latest);
 assert.equal(mergeReferenceDaily(old,null),old);
 assert.equal(mergeReferenceDaily(old,{expectedDate:'invalid'}),old);
 assert.equal(mergeReferenceDaily(null,latest),latest);
 console.log('PASS newer US snapshot selection and missing-source fallback');
}
