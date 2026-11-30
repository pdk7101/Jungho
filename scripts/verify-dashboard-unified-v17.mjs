import assert from 'node:assert/strict';
import fs from 'node:fs';
import {initialPreview,previewAdd} from '../registry-ui-preview.mjs';
import {aliases} from '../legacy-registry-preview.mjs';
import {confirmedLegacy,commonKR,unifiedReference} from '../dashboard-unified-v17.mjs';
import {closeContext} from './us-close-calendar.mjs';
const keys={'kiwoom-isa':'isa-private-positions-v1','toss-kr':'isa-private-toss-domestic-holdings-v1','toss-us':'isa-us-holdings-v1'};
const sync='https://jungho-portfolio-sync.pdk7101.workers.dev/sync',data={};
for(const a of aliases){data[keys[a.account]]??={};data[keys[a.account]][a.legacyId]={qty:0};}
data[keys['kiwoom-isa']].reit={qty:2,avg:4000};
data[keys['toss-us']].schd={qty:2,krwAvg:12000};
const raw=Object.fromEntries(Object.entries(data).map(([k,v])=>[k,JSON.stringify(v)]));
const store=new Map(Object.entries(raw));store.set('isa-portfolio-sync-config-v1',JSON.stringify({url:sync}));store.set('isa-portfolio-sync-base-v1',JSON.stringify({url:sync,revision:3,data:raw}));
const storage={getItem:k=>store.get(k)??null};
const legacy=confirmedLegacy(storage);assert.equal(legacy.revision,3);
store.set(keys['toss-us'],'{}');assert.equal(confirmedLegacy(storage),null);store.set(keys['toss-us'],raw[keys['toss-us']]);
const now=Date.parse('2026-11-27T09:00:00Z');
const kr=commonKR({version:1,kr:{reit:{amount:5000,date:'2026-11-26',source:'KRX 공식 확정 종가'},sol:{amount:10000,date:'2026-11-26',source:'manual'},robot:{amount:1000,date:'2026-11-01',source:'KRX 공식 확정 종가'}}},now);
assert.equal(kr.byId['KR:KRX-ETF:329200'].close,5000);assert.equal(Object.keys(kr.byId).length,1);
const expected=closeContext(new Date(now)).expected;
const inputs={now,kr,fx:{rate:1400,date:'20261127'},daily:{expectedDate:expected,bySymbol:{SCHD:{symbol:'SCHD',currency:'USD',date:expected,close:10},QQQM:{symbol:'QQQM',currency:'USD',date:expected,close:20}}}};
let model=initialPreview();
const q=previewAdd(model,{account:'toss-us',symbol:'QQQM',name:'QQQM'});model=q.model;
const records={[q.id]:{qty:1,avgKRW:10000,netDistributionsKRW:100}};
const opts={legacy,records,registryConfirmed:true,positionConfirmed:true,inputs};
const r=unifiedReference(model,opts);assert.equal(r.all.count,21);assert.equal(r.all.cost,42000);assert.equal(r.all.value,66000);assert.equal(r.all.profit,24000);assert.equal(r.all.newNetDistributionsKRW,100);assert.equal(r.all.combinedNetDistributionsKRW,null);
assert.equal(r.accounts['kiwoom-isa'].cost,8000);assert.equal(r.accounts['toss-us'].cost,34000);
assert.equal(unifiedReference(model,{...opts,positionConfirmed:false}).all.cost,null);
assert.equal(unifiedReference(model,{...opts,legacy:null}).all.value,null);
assert.equal(unifiedReference(model,{...opts,registryConfirmed:false}).all.cost,null);
assert.equal(unifiedReference(model,{...opts,inputs:{...inputs,fx:null}}).all.value,null);
const d=previewAdd(model,{account:'kiwoom-isa',venue:'KOSPI',symbol:'329200',name:'wrong venue'}).model;
assert.equal(unifiedReference(d,opts).ambiguous,true);assert.equal(unifiedReference(d,opts).all.cost,null);
const distinct=previewAdd(model,{account:'toss-kr',venue:'KRX-ETF',symbol:'0167B0',name:'SOL'}).model;assert.equal(unifiedReference(distinct,opts).ambiguous,false);
const read=p=>fs.readFileSync(new URL('../'+p,import.meta.url),'utf8');
assert.match(read('index.html'),/id="v17-unified-panel"/);assert.match(read('index.html'),/src="\.\/dashboard-unified-v17\.mjs"/);
assert.match(read('.github/workflows/pages.yml'),/dashboard-unified-v17\.mjs/);
console.log('PASS: confirmed shared records, common KRX prices, integrated valuation, unknown data, duplicate venue protection and no dividend double count');

import {confirmedKRSettings} from '../dashboard-unified-v17.mjs';
const rules={capMode:'ma',robotCap:9500,spaceCap:9700,solCap:10000,trBase:31150,dailyBudget:''};
const order={robotDaily:1,spaceDaily:1,solDaily:1,reitDaily:1,sofrWeekly:1,solMode:'standby',trQty:1};
function fixture(a=rules,p=order){const data={'isa-rules':JSON.stringify(a),'isa-unattended-order-plan-v1':JSON.stringify(p)};const m=new Map(Object.entries(data));m.set('isa-portfolio-sync-config-v1',JSON.stringify({url:sync}));m.set('isa-portfolio-sync-base-v1',JSON.stringify({url:sync,revision:3,data}));return m;}
const m=fixture(),s={getItem:k=>m.get(k)??null};
assert.equal(confirmedKRSettings(s).settings.robotCap,9500);
m.set('isa-rules',JSON.stringify({...rules,robotCap:9600}));assert.equal(confirmedKRSettings(s),null);
for(const [a,p] of [[{...rules,capMode:'bad'},order],[{...rules,dailyBudget:-1},order],[{...rules,trBase:null},order],[rules,{...order,trQty:0}],[rules,{...order,reitDaily:3}],[rules,{...order,solMode:'exclusive'}]]){const f=fixture(a,p);assert.equal(confirmedKRSettings({getItem:k=>f.get(k)??null}),null);}
console.log('PASS synchronized ISA settings mismatch and unsupported quantity gates');

import {krHistoryStatus} from '../dashboard-unified-v17.mjs';
assert.match(krHistoryStatus(null),/조회 실패/);
const cache={schema:'kr-history-cache-v17',cachedOnly:true,bySymbol:{'329200':[{code:'329200',date:'20261127',close:4000},{code:'329200',date:'20261127',close:4000},{code:'wrong',date:'20261126',close:4000},{code:'329200',date:'20261125',close:-1}]}};
assert.match(krHistoryStatus(cache),/리츠 1개 \(목표 40개\) · 최근 20261127/);
assert.match(krHistoryStatus(cache),/SOL 0개 \(목표 40개\) · 최근 없음/);
assert.match(krHistoryStatus(cache),/거래일 미검증/);
console.log('PASS Korean history display missing cache, duplicate and invalid rows');

import {monthlyFunding} from '../monthly-funding-v17.mjs';
const funding={limit:1000000,contributed:650000,planned:300000,confirmed:true};
assert.equal(monthlyFunding(funding).status,'within');
assert.equal(monthlyFunding(funding).projected,950000);
assert.equal(monthlyFunding(funding).remaining,350000);
assert.equal(monthlyFunding({...funding,planned:350000}).status,'within');
assert.equal(monthlyFunding({...funding,planned:350001}).status,'stop');
for(const patch of [{confirmed:false},{contributed:null},{planned:-1},{limit:0},{planned:NaN},{contributed:'650000'},{limit:Number.MAX_SAFE_INTEGER,contributed:Number.MAX_SAFE_INTEGER,planned:1}])assert.equal(monthlyFunding({...funding,...patch}).status,'wait');
console.log('PASS monthly funding limit, exact boundary and unknown input safety');

assert.match(krHistoryStatus(cache),/40개 이상 확보 0\/6종목/);
assert.match(krHistoryStatus(cache),/국내 일봉 수집 \d+\/240개/);

import {verifiedUSSplit} from '../dashboard-unified-v17.mjs';
const splitQuote={source:'Alpaca SIP split daily',valuationSource:'Alpaca SIP raw daily',status:'ready',analysisVersion:3};
assert.equal(verifiedUSSplit(splitQuote),true);
for(const patch of [{source:'Alpaca SIP raw daily'},{valuationSource:null},{analysisVersion:2},{status:'stale'},{status:'history_incomplete'}])assert.equal(verifiedUSSplit({...splitQuote,...patch}),false);
assert.equal(verifiedUSSplit(null),false);
console.log('PASS US split decision provenance gate');

const auditInputs={...inputs,daily:{...inputs.daily,bySymbol:{...inputs.daily.bySymbol,SCHD:{...inputs.daily.bySymbol.SCHD,source:'Alpaca SIP split daily',valuationSource:'Alpaca SIP raw daily',analysisVersion:3}}}};
const auditResult=unifiedReference(model,{...opts,inputs:auditInputs});
const auditRow=auditResult.rows.find(x=>x.account==='toss-us'&&x.qty===2);
assert.equal(auditRow.quote.usd,10);
assert.equal(auditRow.quote.fxRate,1400);
assert.equal(auditRow.quote.source,'Alpaca SIP raw daily');
assert.equal(auditRow.value,28000);
assert.equal(auditResult.all.value,r.all.value);
assert.equal(auditResult.all.cost,r.all.cost);
assert.match(read('dashboard-unified-v17.mjs'),/미국 평가금액 산출 근거/);
console.log('PASS valuation audit provenance and unchanged portfolio totals');
