import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {auditedUSCardSnapshot} from '../dashboard-unified-v17.mjs';
import {tradingDate} from './us-close-calendar.mjs';

// Everything in this regression is synthetic; no live provider calls or credentials.
const now=new Date('2026-12-09T02:40:00Z'),expected='20261208',previous='20261207';
const names={schd:'SCHD',agnc:'AGNC',spym:'SPYM',cony:'CONY',spacex:'SPCX'};
function barsAt(date){
 const dates=[];
 for(let day=new Date(date.slice(0,4)+'-'+date.slice(4,6)+'-'+date.slice(6)+'T00:00:00Z');dates.length<40;day.setUTCDate(day.getUTCDate()-1)){
  const key=day.toISOString().slice(0,10).replaceAll('-','');
  if(tradingDate(key))dates.unshift(key);
 }
 return dates.map((date,i)=>({date,open:100+i,high:150,low:90,close:100+i,volume:100+i}));
}
const rows=barsAt(expected),older=barsAt(previous);
const quote=(symbol,patch={})=>({symbol,date:expected,expectedDate:expected,barCount:40,currency:'USD',close:139,bars:rows,
 source:'Alpaca SIP split daily',valuationSource:'Alpaca SIP raw daily',status:'ready',analysisVersion:3,
 low20:90,high20:150,ma5:137,ma20:129.5,
 trend:{ma5:137,ma20:129.5,maRising:true,deadCross:false,volume:139,previousVolumeAverage:128.5},...patch});
const payload={schema:'us-private-daily-v17',cachedOnly:true,expectedDate:expected,
 bySymbol:Object.fromEntries(Object.values(names).map(symbol=>[symbol,quote(symbol)]))};
const packet=auditedUSCardSnapshot(payload,now);
assert.equal(packet.schema,'v17-audited-us-cards');
assert.equal(packet.expectedDate,expected);
assert.equal(packet.items.length,4);
assert.equal(packet.extraQuotes.spacex.date,expected);
assert.ok(packet.items.every(q=>q.verifiedPrivate&&q.date===expected&&q.bars.length===40&&q.trend.ma20===129.5));
assert.deepEqual(packet.items.map(x=>x.ticker),['SCHD','AGNC','SPYM','CONY']);
assert.equal(payload.bySymbol.SCHD.verifiedPrivate,undefined,'must not mutate original D1 record');
assert.ok(packet.items.every(q=>!Object.hasOwn(q,'dividends')&&!Object.hasOwn(q,'splits')),
 'raw OHLCV must not pretend dividend or split events are verified absent');
for(const patch of [
 {status:'stale'},{source:'Alpaca SIP raw daily',analysisVersion:2},
 {valuationSource:'another provider'},{barCount:39},{bars:rows.slice(1)},
 {trend:{...quote('SCHD').trend,ma20:133}},{date:previous},{expectedDate:previous},
 {close:140},{bars:[...rows.slice(0,-1),rows.at(-2)]}
]){
 const bad={...payload,bySymbol:{...payload.bySymbol,SCHD:quote('SCHD',patch)}};
 assert.equal(auditedUSCardSnapshot(bad,now).items.some(x=>x.ticker==='SCHD'),false,JSON.stringify(Object.keys(patch)));
}
assert.equal(auditedUSCardSnapshot({...payload,expectedDate:previous},now).items.length,0);
assert.equal(auditedUSCardSnapshot({...payload,cachedOnly:false},now).items.length,0);
assert.equal(auditedUSCardSnapshot(payload,new Date('2026-12-10T02:40:00Z')).items.length,0,'must reject old day once expected advances');
const publicQuote=(id,ticker)=>({id,ticker,ok:true,date:previous,close:139,bars:older,
 source:'public synthetic',currency:'USD',low20:90,high20:150,
 trend:{ma5:137,ma20:129.5,previousMa5:136,previousMa20:128.5,maRising:true,deadCross:false}});
let published={market:'US',currency:'USD',fetchedAt:'2026-12-09T02:21:00Z',
 items:Object.entries(names).filter(([id])=>id!=='spacex').map(([id,ticker])=>publicQuote(id,ticker)),
 extraQuotes:{spacex:publicQuote('spacex','SPCX')},
 fx:{ok:true,usdKrw:1300,observedAt:'2026-12-09T00:00:00Z'}};
const events=[];
const win={ISA_US_SIGNAL:{session:()=>({expected})},addEventListener(){},dispatchEvent:e=>events.push(e.type)};
const host={innerHTML:'',querySelectorAll:()=>[]};
const doc={getElementById:id=>id==='us-cards'?host:null,addEventListener(){}};
const sandbox={window:win,document:doc,localStorage:{getItem:()=>null},Event,Date,console,
 fetch:async()=>({ok:true,json:async()=>published})};
vm.runInNewContext(fs.readFileSync(new URL('../us-dashboard.js',import.meta.url),'utf8'),sandbox,{filename:'us-dashboard.js'});
const app=win.ISA_US_APP;
assert.equal(typeof app.applyVerifiedPrivateDaily,'function');
await app.refresh();
assert.equal(app.getData().items[0].date,previous);
assert.equal(app.applyVerifiedPrivateDaily({...packet,expectedDate:previous}),false,'reject wrong market day');
assert.equal(app.applyVerifiedPrivateDaily(packet),true);
assert.deepEqual(Array.from(app.getData().items.map(x=>x.date)),Array(4).fill(expected));
assert.equal(app.getData().extraQuotes.spacex.date,expected);
assert.ok(events.includes('isa-us-quotes-refreshed'),'must notify existing US decision renderer');
await app.refresh();
assert.deepEqual(Array.from(app.getData().items.map(x=>x.date)),Array(4).fill(expected),'older public refresh cannot regress verified private cards');
assert.equal(app.getData().fx.usdKrw,1300,'original public FX maintained');
win.ISA_SHARED_QUOTES={valuationEnabled:()=>true};
win.ISA_PORTFOLIO_TOTALS={row:()=>({unitPrice:12345,priceDate:'2026-12-07',priceMode:'us-reference',priceSource:'saved common',qty:0,invested:0,value:0})};
win.ISA_US_KRW={priceKrw:(id,usd)=>({kind:'usd-close',amount:usd*1300,fxRate:1300})};
app.rerender();
assert.ok(host.innerHTML.includes('<b class="us-list-price">180,700원</b>'),'card face must use verified Dec 8 USD close × FX, not old common reference');
assert.match(host.innerHTML,/검증된 2026-12-08 확정 종가/);
assert.match(host.innerHTML,/공통 계좌평가 기준 2026-12-07 \(별도\)/,'old account reference date is disclosed');
const spcxMarkup=host.innerHTML.split('id="us-other-holding-card"')[1]||'';
assert.ok(spcxMarkup.includes('<b class="us-list-price">180,700원</b>'),'SPCX separate holding card must disclose new verified quote rather than stale shared price');
assert.match(host.innerHTML,/20일 이동평균선/,'technical card still uses independent verified 40 bars');
assert.ok(!host.innerHTML.includes('<b class="us-list-price">12,345원</b>'),'old common valuation must not appear as new card close');
const future='20261209',futureBars=barsAt(future);
published={...published,items:published.items.map(q=>({...q,date:future,close:139,bars:futureBars})),
 extraQuotes:{spacex:{...published.extraQuotes.spacex,date:future,close:139,bars:futureBars}}};
await app.refresh();
assert.deepEqual(Array.from(app.getData().items.map(x=>x.date)),Array(4).fill(future),'never overwrite newer public candles with old private candles');
assert.match(fs.readFileSync(new URL('../us-signals.js',import.meta.url),'utf8'),/isa-cony-autobuy-plan-v1/,'preserve existing CONY pause');
console.log('PASS isolated V17 US card bridge: verified 5/5 private Dec 8 split candles, stale public fallback, no regression, invalid rejection, FX & CONY stop preserved');
