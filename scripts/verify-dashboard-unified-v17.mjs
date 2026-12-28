import assert from 'node:assert/strict';
import fs from 'node:fs';
import {initialPreview,previewAdd} from '../registry-ui-preview.mjs';
import {aliases} from '../legacy-registry-preview.mjs';
import {confirmedLegacy,commonKR,unifiedReference} from '../dashboard-unified-v17.mjs';
import {closeContext,tradingDate} from './us-close-calendar.mjs';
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
assert.match(read('index.html'),/id="v17-unified-panel"/);assert.match(read('index.html'),/src="\.\/dashboard-unified-v17\.mjs(?:\?v=[A-Za-z0-9._-]+)?"/);
assert.match(read('.github/workflows/pages.yml'),/dashboard-unified-v17\.mjs/);
console.log('PASS: confirmed shared records, common KRX prices, integrated valuation, unknown data, duplicate venue protection and no dividend double count');
{
 const {unifiedAccountDisplay}=await import('../dashboard-unified-v17.mjs');
 const projection=unifiedAccountDisplay(r,model);
 assert.equal(projection.status,'ready');
 assert.equal(projection.newCount,1);
 assert.equal(projection.toss.invested,34000);
 assert.equal(projection.toss.value,56000);
 assert.equal(projection.kiwoom.invested,8000);
 assert.equal(projection.kiwoom.value,10000);
 for(const bad of [unifiedReference(model,{...opts,positionConfirmed:false}),unifiedReference(model,{...opts,legacy:null}),unifiedReference(model,{...opts,registryConfirmed:false}),unifiedReference(model,{...opts,inputs:{...inputs,fx:null}}),{...r,ambiguous:true},{...r,rows:[...r.rows,r.rows.at(-1)]}]){
  assert.equal(unifiedAccountDisplay(bad,model).status,'pending');
 }
 assert.equal(unifiedAccountDisplay(r,initialPreview()),null);
 console.log('PASS account display projection replaces whole account reference without duplicate or incomplete totals');
}
 // Newly registered positions appear independently of the fixed legacy card renderer.
 {
  const {newUSCardRows,paintNewUSCards}=await import('../dashboard-unified-v17.mjs');
  const cards=newUSCardRows(model,r,null,new Date(now));
  assert.equal(cards.length,1);assert.equal(cards[0].symbol,'QQQM');
  assert.equal(cards[0].qty,1);assert.equal(cards[0].avgKRW,10000);
  assert.equal(cards[0].value,28000);assert.equal(cards[0].profit,18000);
  assert.equal(cards[0].ma,null);assert.equal(cards[0].payout,100);
  assert.deepEqual(newUSCardRows(model,{...r,registryConfirmed:false},null,new Date(now)),[]);
  assert.deepEqual(newUSCardRows(model,{...r,ambiguous:true},null,new Date(now)),[]);
  const unconfirmed=newUSCardRows(model,unifiedReference(model,{...opts,positionConfirmed:false}),null,new Date(now));
  assert.equal(unconfirmed[0].qty,null);assert.equal(unconfirmed[0].profit,null);
  const nodes=new Map();
  const el=tag=>({tag,children:[],textContent:'',className:'',append(...v){this.children.push(...v);for(const x of v)if(x?.id)nodes.set(x.id,x)},replaceChildren(){this.children=[]},setAttribute(k,v){this[k]=v}});
  const host=el('div');host.children=['legacy card sentinel'];nodes.set('us-cards',host);
  const doc={getElementById:id=>nodes.get(id),createElement:el};
  paintNewUSCards(doc,cards);paintNewUSCards(doc,cards);
  const extra=nodes.get('v17-new-us-cards');
  assert.equal(extra.children.length,1);assert.deepEqual(host.children,['legacy card sentinel',extra]);
  assert.equal(extra.children[0]['data-v17-new-us'],'QQQM');
  const json=JSON.stringify(extra);assert.match(json,/보류/);assert.doesNotMatch(json,/수량·평단 관리|registry-preview-v17\.html/);assert.match(json,/보유 1주 · 평단 10,000\.00원/);assert.match(json,/us-card-ma20/);assert.match(json,/us-card-dividend/);
  paintNewUSCards(doc,unconfirmed);assert.match(JSON.stringify(extra),/보유 미확인 · 평단/);
  paintNewUSCards(doc,[]);assert.equal(extra.children.length,0);assert.equal(extra.hidden,true);
  console.log('PASS new registered US holding cards, no duplicate legacy cards, missing basis and disconnected registry guards');
 }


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

// Exercise the actual dashboard entry point, not only the isolated plan engine.
import {dashboardKRPlan} from '../dashboard-unified-v17.mjs';
import {KR_REVIEWED_SCHEDULE_2026,krHistorySessions} from '../kr-calendar-v17.mjs';
const decisionNow=new Date('2026-12-01T23:30:00Z'),phase=krHistorySessions(decisionNow,KR_REVIEWED_SCHEDULE_2026);
const h40={},q40={},b40={};
for(const symbol of ['469070','0131V0','0167B0','329200','455030','278530']){
 h40[symbol]=phase.sessions.map(date=>({code:symbol,date,open:9000,high:10200,low:8500,close:9000,volume:100}));
 q40[symbol]={symbol,date:phase.expected,close:9000};b40[symbol]={qty:1,avgKRW:9500};
}
const decisionInput={now:decisionNow,history:h40,quotes:q40,basis:b40,settings:{capMode:'manual',robotCap:9500,spaceCap:9500,solCap:9500,trBase:10000,dailyBudget:40000},settingsConfirmed:true,trQty:1};
const decision=dashboardKRPlan(decisionInput);
assert.equal(decision.calendar.expected,'20261201');
assert.equal(decision.plan.phase.nextSession,'20261202');
assert.deepEqual(['robot','space','sol','reit','sofr','tr'].map(id=>decision.plan.rows[id].type),['buy','buy','stop','buy','wait','wait']);
assert.deepEqual(['robot','space','sol','reit'].map(id=>decision.plan.rows[id].qty),[1,1,0,1]);
assert.equal(dashboardKRPlan({...decisionInput,settings:{...decisionInput.settings,robotCap:8999}}).plan.rows.robot.type,'stop');
for(const patch of [{history:null},{quotes:null},{settingsConfirmed:false},{now:new Date('2027-01-04T00:00:00Z')}])assert.ok(Object.values(dashboardKRPlan({...decisionInput,...patch}).plan.rows).every(x=>x.type==='wait'));
assert.equal(dashboardKRPlan({...decisionInput,quotes:{...q40,'469070':{...q40['469070'],date:'20261130'}}}).plan.rows.robot.type,'wait');
assert.equal(dashboardKRPlan({...decisionInput,history:{...h40,'469070':h40['469070'].slice(1)}}).plan.rows.robot.type,'wait');
assert.match(read('dashboard-unified-v17.mjs'),/\{calendar,plan:isaPlan\}=dashboardKRPlan\(/);
assert.doesNotMatch(read('dashboard-unified-v17.mjs'),/resolveKRCalendar\(new Date\(\),null\)|krUnifiedClosePlan\(\{calendar:null/);
console.log('PASS actual dashboard KR entry: same baseline decision pattern, stale/missing history and unverified settings wait');

 // Compare the running legacy engine (same source as main 4ca7d37) with the V17 dashboard entry.
 // Independent summaries of the same synthetic daily bars, not live exchange data.
{
 const html=read('index.html'),source=html.slice(html.indexOf('var FUNDS='),html.indexOf('function chart(bars){'));
 const symbols={robot:'469070',space:'0131V0',sol:'0167B0',reit:'329200',sofr:'455030',tr:'278530'};
 const ids=Object.keys(symbols),states=['buy','stop','wait'];
 const shape=rows=>ids.map(id=>[rows[id].type,rows[id].qty]);
 const mean=(rows,key)=>rows.reduce((s,b)=>s+b[key],0)/rows.length;
 function compare(now,choices,mode,budget,variant='normal'){
  const phase=krHistorySessions(now,KR_REVIEWED_SCHEDULE_2026);
  assert.ok(phase.confirmed);
  const Fixed=class extends Date{constructor(...args){super(...(args.length?args:[now.toISOString()]));}static now(){return +now;}};
  const old=new Function('window','localStorage','document','Date',source+
   '\nreturn {settings,positions,byId,nextSessionPlan,setCollectedAt:v=>loadTime=v};')(
   {ISA_livePriceFetch:{active:()=>false}},{getItem:()=>null,setItem:()=>{},removeItem:()=>{}},{getElementById:()=>null},Fixed);
  const history={},quotes={},basis={},settings={capMode:mode,robotCap:9500,spaceCap:9500,solCap:9500,trBase:10000,dailyBudget:budget};
  for(const [id,symbol] of Object.entries(symbols)){
   const state=choices[id]||'buy';
   const bars=phase.sessions.map((date,i)=>{
    const price=variant==='rising'?8800+i*10:9000;
    return {code:symbol,date,open:price,high:10200,low:8500,close:price,volume:variant==='noVolume'?0:100};
   });
   // In all three cap modes, stop is produced by a high-price band / no average reduction
   // rather than by a manual cap that MA-only ignores.
   if(state==='stop'){
    for(const b of bars){b.open=10000;b.close=10000;}
    settings[id+'Cap']=9500;
   }
   const qty=1,avg=state==='stop'?9000:9500;
   basis[symbol]={qty,avgKRW:avg};old.positions[id]={qty,avg};
   if(state==='wait')continue;
   history[symbol]=bars;
   const close=bars.at(-1).close;
   quotes[symbol]={symbol,date:phase.expected,close};
   const ma5=mean(bars.slice(-5),'close'),ma20=mean(bars.slice(-20),'close'),previousMa20=mean(bars.slice(-21,-1),'close');
   old.byId[id]={id,ok:true,date:phase.expected,close,bars,low20:Math.min(...bars.slice(-20).map(b=>b.low)),high20:Math.max(...bars.slice(-20).map(b=>b.high)),
    trend:{ma5,ma20,previousMa5:mean(bars.slice(-6,-1),'close'),previousMa20,ma5Above20:ma5>ma20,maRising:ma20>previousMa20,volumeToday:bars.at(-1).volume,avgVolume20:mean(bars.slice(-21,-1),'volume')}};
  }
  Object.assign(old.settings,settings);
  old.setCollectedAt(now.toISOString());
  if(variant==='missingBasis'){delete basis[symbols.robot];delete old.positions.robot;}
  const legacy=old.nextSessionPlan(now),modern=dashboardKRPlan({now,history,quotes,basis,settings,settingsConfirmed:true,trQty:1}).plan;
  assert.ok(legacy);
  if(variant==='noVolume'||variant==='missingBasis'){
   assert.equal(legacy.rows.robot.type,'buy');
   assert.equal(modern.rows.robot.type,'wait');
   assert.equal(modern.rows.reit.type,'wait');
   return;
  }
  assert.deepEqual(shape(modern.rows),shape(legacy.rows),JSON.stringify({now,choices,mode,budget,variant}));
  assert.equal(modern.estimated,legacy.estimated);
  assert.equal(modern.overBudget,legacy.overBudget);
  assert.equal(modern.rows.tr.watch.target,legacy.rows.tr.cap);
  assert.equal(modern.rows.tr.watch.reached,legacy.rows.tr.close<=legacy.rows.tr.cap);
 }
 let comparisons=0;
 for(const now of [new Date('2026-11-29T11:00:00Z'),new Date('2026-12-01T23:30:00Z')])
  for(const mode of ['ma','manual','both'])for(const robot of states)for(const space of states)for(const sol of states)
   for(const budget of ['',18000,100000]){
    compare(now,{robot,space,sol},mode,budget);comparisons++;
   }
 const now=new Date('2026-12-01T23:30:00Z');
 compare(now,{},'ma','','rising');comparisons++;
 compare(now,{},'manual','','noVolume');
 compare(now,{},'manual','','missingBasis');
 console.log('PASS '+comparisons+' legacy/V17 same-input comparisons and two stricter safety differences');
}

 // Diagnostics count only independently validated required dates, never arbitrary stored bars.
{
 const now=new Date('2026-12-01T23:30:00Z'),p=krHistorySessions(now,KR_REVIEWED_SCHEDULE_2026);
 const rows={},quotes={};
 for(const symbol of ['329200','0167B0','469070','0131V0','455030','278530']){
  rows[symbol]=p.sessions.map(date=>({code:symbol,date,open:9000,high:10200,low:8500,close:9000,volume:100}));
  quotes[symbol]={symbol,date:p.expected,close:9000};
 }
 const h={schema:'kr-history-cache-v17',cachedOnly:true,bySymbol:rows};
 const status=(history=h,q=quotes)=>krHistoryStatus(history,{now,quotes:q});
 assert.match(status(),/필수 일봉 240\/240개 · 최신 종가 6\/6종목 · 종가·일봉 일치 6\/6종목/);
 const robot=rows['469070'];
 const broken={...h,bySymbol:{...rows,'469070':[...robot.slice(0,-1),robot[0],{...robot[1],close:9100},{...robot.at(-1),date:'20261202'}]}};
 assert.match(status(broken),/필수 일봉 238\/240개/);
 assert.match(status(broken),/로봇 38\/40 · 누락 2일 \(최근 20261201\) · 충돌 1일 · 최신 일봉 누락/);
 assert.match(status(h,{...quotes,'469070':{...quotes['469070'],close:9001}}),/종가·일봉 일치 5\/6종목/);
 assert.match(status(h,{...quotes,'469070':{...quotes['469070'],date:'20261130'}}),/최신 종가 5\/6종목/);
 assert.match(krHistoryStatus(h,{now:new Date('2027-01-04T00:00:00Z'),quotes}),/필요 종가 20261230 · 다음 거래일 20270104/);
 assert.match(krHistoryStatus(h,{now:new Date('2027-02-01T00:00:00Z'),quotes}),/검증 대기 · 공식 일정 범위 밖/);
 assert.match(status(null),/조회 실패/);
 const intraday=new Date('2026-12-02T05:09:00Z');
 const during=(history=h,q=quotes)=>krHistoryStatus(history,{now:intraday,quotes:q});
 assert.match(during(),/장중 또는 확정 종가 대기 · 직전 확정 일봉 기준 임시 판단 가능 · 직전 완료 거래일 자료 점검 \(참고\) · 필요 종가 20261201/);
 assert.match(during(),/필수 일봉 240\/240개 · 최신 종가 6\/6종목 · 종가·일봉 일치 6\/6종목/);
 assert.match(during(broken),/필수 일봉 238\/240개/);
 assert.match(during(null),/직전 확정 일봉 기준 임시 판단 가능.*조회 실패.*투자 판단 보류/);
 const guarded=dashboardKRPlan({now:intraday,history:rows,quotes,basis:{},settings:{},settingsConfirmed:true,trQty:1});
 assert.equal(guarded.calendar.confirmed,false);
 assert.ok(Object.values(guarded.plan.rows).every(row=>row.type==='wait'));
 assert.match(krHistoryStatus(h,{now:new Date('2027-01-04T05:09:00Z'),quotes}),/장중 또는 확정 종가 대기 · 직전 확정 일봉 기준 임시 판단 가능 · 직전 완료 거래일 자료 점검 \(참고\) · 필요 종가 20261230/);
 const januaryGuard=dashboardKRPlan({now:new Date('2027-01-04T05:09:00Z'),history:rows,quotes,basis:{},settings:{},settingsConfirmed:true,trQty:1});
 assert.equal(januaryGuard.calendar.confirmed,false);
 assert.ok(Object.values(januaryGuard.plan.rows).every(row=>row.type==='wait'));
}
console.log('PASS required-session diagnostics: missing, duplicate, conflicting, future and mismatched rows');

import {replaySavedBars} from '../dashboard-unified-v17.mjs';
{
 const phase=krHistorySessions(new Date('2026-12-02T09:00:00Z'),KR_REVIEWED_SCHEDULE_2026);
 const bars=phase.sessions.slice(0,-1).map((date,i)=>({code:'469070',date,open:9000+i,high:10000,low:8000,close:9000+i,volume:100+i}));
 const expected=phase.expected,run=rows=>replaySavedBars({rows,market:'KR',symbol:'469070',expected});
 const out=run(bars);
 assert.equal(out[0].close,null);assert.equal(out[0].metrics,null);
 assert.equal(out[1].count,39);assert.equal(out[1].complete,false);assert.ok(out[1].metrics);
 assert.equal(out[1].metrics.ma5,9036);assert.equal(out[1].metrics.ma20,9028.5);
 assert.deepEqual(run([...bars,{...bars.at(-1),date:'20261203',close:9999}]),out);
 const conflict=run([...bars,{...bars.at(-1),close:9999}]);assert.equal(conflict[1].metrics,null);
 const full=run([...bars,{...bars.at(-1),date:expected}]);assert.equal(full[0].complete,true);
 assert.deepEqual(full[1].metrics,out[1].metrics);
 assert.equal(full[1].nextCloseReturn,0);
 const gap=run(bars.filter((_,i)=>i!==30));assert.equal(gap[1].metrics,null);
 const usDates=[];for(let d=new Date('2026-12-01T00:00:00Z');usDates.length<40;d.setUTCDate(d.getUTCDate()-1)){
  const k=d.toISOString().slice(0,10).replaceAll('-','');if(tradingDate(k))usDates.unshift(k);
 }
 const us=usDates.map((date,i)=>({date,open:100+i,high:150,low:90,close:100+i,volume:100}));
 const u=replaySavedBars({rows:us,market:'US',symbol:'SCHD',expected:'20261201'});
 assert.equal(u[0].complete,true);assert.equal(u[1].complete,false);assert.equal(u[0].metrics.ma5,137);assert.equal(u[0].metrics.ma20,129.5);
 assert.equal(replaySavedBars({rows:us,market:'US',symbol:'SCHD',expected:'20261126'}).length,0);
 console.log('PASS saved-history replay: missing/duplicate/future protection, 39-bar indicators, complete 40, US calendar and no look-ahead');
}

import {auditSavedUS,savedUSScenario,confirmedUSReplayConfig} from '../dashboard-unified-v17.mjs';
{
 const now=new Date('2026-12-02T14:00:00Z'),dates=[];
 for(let d=new Date('2026-12-01T00:00:00Z');dates.length<40;d.setUTCDate(d.getUTCDate()-1)){
  const k=d.toISOString().slice(0,10).replaceAll('-','');if(tradingDate(k))dates.unshift(k);
 }
 const bars=dates.map((date,i)=>({date,open:100+i,high:150,low:90,close:100+i,volume:100+i}));
 const q={symbol:'SCHD',date:'20261201',currency:'USD',close:139,bars,source:'Alpaca SIP split daily',valuationSource:'Alpaca SIP raw daily',status:'ready',analysisVersion:3,low20:90,high20:150,ma5:137,ma20:129.5,trend:{ma5:137,ma20:129.5,maRising:true,deadCross:false,volume:139,previousVolumeAverage:128.5}};
 const audit=auditSavedUS(q,'SCHD',now);
 assert.equal(audit.ok,true);assert.equal(audit.rows.length,3);
 assert.equal(auditSavedUS({...q,trend:{...q.trend,ma20:130}},'SCHD',now).ok,false);
 assert.equal(auditSavedUS({...q,bars:[...bars.slice(0,-2),bars.at(-1),bars.at(-1)]},'SCHD',now).ok,false);
 assert.equal(auditSavedUS({...q,valuationSource:'other'},'SCHD',now).ok,false);
 const fx={rate:1400,date:'20261202',observedAt:'2026-12-02T08:00:00Z',source:'reference'},config={caps:{schd:200000}},basis={qty:1,avgKRW:200000};let calls=0;
 const engine={evaluate(id,source,cap){calls++;assert.equal(id,'schd');assert.equal(source.session.expected,q.date);assert.equal(source.session.open,false);assert.equal(source.krw.amount,194600);assert.equal(cap,200000);return {type:'buy',title:'fixture'};}};
 const input={q,symbol:'SCHD',audit,basis,config,fx,engine,now};
 assert.equal(savedUSScenario(input).type,'buy');assert.equal(calls,1);
 for(const changes of [{audit:{ok:false}},{basis:null},{config:null},{fx:{...fx,observedAt:'2026-12-03T00:00:00Z'}},{symbol:'SPCX'}])assert.equal(savedUSScenario({...input,...changes}).evaluated,false);
 assert.equal(savedUSScenario({...input,symbol:'CONY'}).type,'stop');assert.equal(calls,1);
 const key='isa-us-signal-limits-v1',saved=JSON.stringify(config.caps),data={[key]:saved};
 const map=new Map([[key,saved],['isa-portfolio-sync-config-v1',JSON.stringify({url:sync})],['isa-portfolio-sync-base-v1',JSON.stringify({url:sync,revision:3,data})]]);
 const storage={getItem:k=>map.get(k)??null};
 assert.deepEqual(confirmedUSReplayConfig(storage,3),config);
 map.set(key,'{}');assert.equal(confirmedUSReplayConfig(storage,3),null);
 console.log('PASS independent US saved-indicator reconciliation and reference-only current-settings scenario gates');
}

import {savedReplayVisible,mountSavedReplay} from '../dashboard-unified-v17.mjs';
{
 const doc={documentElement:{dataset:{}},createElement(tag){return {tag,children:[],textContent:'',append(...children){this.children.push(...children);}};}};
 const preview={location:{origin:'https://jungho-v17-preview.pages.dev'}};
 assert.equal(savedReplayVisible(doc,preview),true,'actual preview index has no readonly dataset');
 assert.equal(savedReplayVisible(doc,{location:{origin:'https://pdk7101.github.io'}}),false,'production index stays unchanged');
 assert.equal(savedReplayVisible({documentElement:{dataset:{v17Readonly:'true'}}},{location:{origin:'http://localhost'}}),true,'isolated readonly page');
 assert.equal(savedReplayVisible(doc,{location:{origin:'https://jungho-v17-preview.pages.dev.example.org'}}),false);
 const root=doc.createElement('div');
 mountSavedReplay(doc,root,{now:new Date('2026-12-02T14:00:00Z'),history:null,daily:null,quotes:{},basis:{},config:null,settingsConfirmed:false,usBasis:{},usConfig:null,fx:null,engine:null});
 assert.equal(root.children.length,1);
 assert.equal(root.children[0].id,'v17-saved-replay');
 assert.match(root.children[0].children[0].textContent,/과거 실제 일봉 재현 검증/);
 assert.ok(root.children[0].children.some(n=>n.textContent.includes('CONY')&&n.textContent.includes('중지')));
 assert.match(read('dashboard-unified-v17.mjs'),/if\(savedReplayVisible\(doc,win\)\)\{/);
 console.log('PASS actual preview origin visibility, isolated readonly fallback, production exclusion and empty-cache render');
}

{
 const doc={documentElement:{dataset:{}},createElement(tag){return {tag,children:[],textContent:'',append(...children){this.children.push(...children);}};}};
 const now=new Date('2026-12-02T09:00:00Z'),date='20261201',at=new Date('2026-12-01T09:00:00Z'),p=krHistorySessions(at,KR_REVIEWED_SCHEDULE_2026);
 const history={},quotes={},basis={};
 for(const symbol of ['329200','0167B0','469070','0131V0','455030','278530']){
  history[symbol]=p.sessions.map(date=>({code:symbol,date,open:9000,high:10200,low:8500,close:9000,volume:100}));
  quotes[symbol]={symbol,date,close:9000};basis[symbol]={qty:1,avgKRW:9500};
 }
 const settings={capMode:'manual',robotCap:9500,spaceCap:9700,solCap:10000,trBase:31150,dailyBudget:100000};
 const root=doc.createElement('div');
 const input={history:{schema:'kr-history-cache-v17',cachedOnly:true,bySymbol:history},quotes,basis,config:{settings,trQty:1},settingsConfirmed:true,now,open:true,detailOpen:false};
 mountSavedReplay(doc,root,input);
 const panel=root.children[0],lines=panel.children.map(n=>n.textContent),detail=panel.children.find(n=>n.id==='v17-saved-replay-detail');
 assert.equal(panel.open,true);assert.equal(detail.open,false);
 assert.ok(lines.some(s=>s.includes('국내 저장 종가 20261201')&&s.includes('다음 거래일 20261202')));
 for(const name of ['리츠','SOL','로봇','우주항공','SOFR','200TR'])assert.ok(lines.some(s=>s.startsWith(name+' · 40/40')));
 assert.ok(lines.some(s=>s.startsWith('국내 모의 합계')&&s.includes('최종 예상')));
 assert.ok(lines.some(s=>s.startsWith('CONY')&&s.includes('중지')));
 assert.ok(lines.some(s=>s.startsWith('SPCX')&&s.includes('기존 전략 대상 외')));
 assert.ok(detail.children.some(n=>n.textContent.includes('5일선')));
 const blocked=doc.createElement('div');mountSavedReplay(doc,blocked,{...input,settingsConfirmed:false});
 assert.ok(blocked.children[0].children.some(n=>n.textContent.startsWith('로봇 · 40/40 · 보류')));
 console.log('PASS compact actual-cache replay summary, exact historical date, budget and safety labels, preserved detail');
}

import {diagnoseKRSettings} from '../dashboard-unified-v17.mjs';
{
 const inspect=m=>diagnoseKRSettings({getItem:k=>m.get(k)??null});
 assert.equal(inspect(fixture()).reason,'국내 투자 설정 동기화 확인');
 const mismatch=fixture();mismatch.set('isa-rules','{}');assert.match(inspect(mismatch).reason,/기기와 서버 매수상한·예산 설정 불일치/);
 const missing=fixture(),base=JSON.parse(missing.get('isa-portfolio-sync-base-v1'));base.data['isa-unattended-order-plan-v1']=null;missing.set('isa-portfolio-sync-base-v1',JSON.stringify(base));
 assert.match(inspect(missing).reason,/서버 저장 정기매수 계획 없음/);
 assert.match(inspect(fixture({...rules,dailyBudget:-1})).reason,/일 투자예산/);
 assert.match(inspect(fixture(rules,{...order,robotDaily:2})).reason,/로봇 정기매수 계획 수량/);
 assert.match(inspect(fixture(rules,{...order,solMode:'exclusive'})).reason,/SOL 대체매수 방식/);
 assert.equal(inspect(fixture(rules,{...order,solMode:'exclusive'})).config,null);
 console.log('PASS specific KR synchronization blocker diagnosis without weakening settings gates');
}

{
 const inspect=m=>diagnoseKRSettings({getItem:k=>m.get(k)??null});
 for(const trQty of [0,null,undefined,-1,1.5,'','bad']){
  const x=inspect(fixture(rules,{...order,trQty}));
  assert.equal(x.config,null,'current decision gate unchanged');
  assert.equal(x.replayConfig.trQty,null,'never substitute a quantity');
  assert.equal(x.replayConfig.trQtyUnconfirmed,true);
  assert.equal(x.replayConfig.revision,3);
 }
 assert.equal(inspect(fixture(rules,{...order,trQty:0,reitDaily:3})).replayConfig,undefined);
 assert.equal(inspect(fixture({...rules,dailyBudget:-1},{...order,trQty:0})).replayConfig,undefined);
 const mismatch=fixture(rules,{...order,trQty:0});mismatch.set('isa-rules','{}');assert.equal(inspect(mismatch).replayConfig,undefined);
 const now=new Date('2026-12-01T09:00:00Z'),phase=krHistorySessions(now,KR_REVIEWED_SCHEDULE_2026),history={},quotes={},basis={};
 for(const symbol of ['329200','0167B0','469070','0131V0','455030','278530']){
  history[symbol]=phase.sessions.map(date=>({code:symbol,date,open:9000,high:10200,low:8500,close:9000,volume:100}));
  quotes[symbol]={symbol,date:phase.expected,close:9000};basis[symbol]={qty:1,avgKRW:9500};
 }
 const opts={now,history,quotes,basis,settings:rules,settingsConfirmed:true};
 const ordinary=dashboardKRPlan({...opts,trQty:1}).plan,isolated=dashboardKRPlan({...opts,trQty:null}).plan;
 for(const id of ['robot','space','sol','reit','sofr'])assert.deepEqual(isolated.rows[id],ordinary.rows[id]);
 assert.equal(isolated.estimated,ordinary.estimated);
 assert.equal(isolated.rows.tr.type,'wait');assert.equal(isolated.rows.tr.qty,0);assert.equal(isolated.rows.tr.watch.target,null);
 assert.ok(Object.values(dashboardKRPlan({...opts,settingsConfirmed:false,trQty:null}).plan.rows).every(r=>r.type==='wait'));
 const doc={documentElement:{dataset:{}},createElement(tag){return {tag,children:[],textContent:'',append(...children){this.children.push(...children);}};}};
 const root=doc.createElement('div'),config=inspect(fixture(rules,{...order,trQty:0})).replayConfig;
 mountSavedReplay(doc,root,{now,history:{schema:'kr-history-cache-v17',cachedOnly:true,bySymbol:history},quotes,basis,config,settingsConfirmed:true,settingsReason:'200TR 감시 수량 확인 필요'});
 const lines=root.children[0].children.map(n=>n.textContent);
 assert.ok(lines.some(s=>s.includes('다른 5종목 모의 재현만 허용')));
 assert.ok(lines.some(s=>s.startsWith('200TR · 40/40 · 보류')&&s.includes('감시 수량 미확인')));
 assert.ok(lines.some(s=>s.startsWith('리츠 · 40/40 · 매수 검토')));
 console.log('PASS independent TR watch quantity isolation for reference replay only, all other gates and current decision unchanged');
}

{
 const inspect=m=>diagnoseKRSettings({getItem:k=>m.get(k)??null});
 const partial=inspect(fixture(rules,{...order,robotDaily:0,spaceDaily:undefined,trQty:0,solMode:'exclusive'}));
 assert.equal(partial.config,null);
 assert.equal(partial.replayConfig,undefined);
 assert.equal(partial.ruleReplayConfig.fixedRuleOnly,true);
 assert.equal(partial.ruleReplayConfig.trQty,null);
 for(const name of ['로봇','우주항공','SOL 대체매수','200TR'])assert.ok(partial.reason.includes(name));
 assert.equal(inspect(fixture({...rules,dailyBudget:-1},{...order,robotDaily:0})).ruleReplayConfig,undefined);
 const mismatch=fixture(rules,{...order,robotDaily:0});mismatch.set('isa-rules','{}');assert.equal(inspect(mismatch).ruleReplayConfig,undefined);
 const now=new Date('2026-12-01T09:00:00Z'),phase=krHistorySessions(now,KR_REVIEWED_SCHEDULE_2026),history={},quotes={},basis={};
 for(const symbol of ['329200','0167B0','469070','0131V0','455030','278530']){
  history[symbol]=phase.sessions.map(date=>({code:symbol,date,open:9000,high:10200,low:8500,close:9000,volume:100}));
  quotes[symbol]={symbol,date:phase.expected,close:9000};basis[symbol]={qty:1,avgKRW:9500};
 }
 const doc={documentElement:{dataset:{}},createElement(tag){return {tag,children:[],textContent:'',append(...children){this.children.push(...children);}};}};
 const root=doc.createElement('div');
 mountSavedReplay(doc,root,{now,history:{schema:'kr-history-cache-v17',cachedOnly:true,bySymbol:history},quotes,basis,config:partial.ruleReplayConfig,settingsConfirmed:true});
 const lines=root.children[0].children.map(n=>n.textContent);
 assert.ok(lines.some(s=>s.includes('기존 고정 규칙 시험 (실제 적립 설정 아님)')));
 assert.ok(lines.some(s=>s.includes('실제 판단 보류')));
 assert.ok(lines.some(s=>s.includes('실제 정기매수 계획·주문 수량이 아닙니다')));
 assert.ok(lines.some(s=>s.startsWith('리츠 · 40/40 · 매수 검토')));
 assert.ok(lines.some(s=>s.startsWith('200TR · 40/40 · 보류')));
 console.log('PASS all plan mismatch diagnostics and explicit fixed-rule test scenario, strict current gate preserved');
}

import {confirmedKRSignalSettings} from '../dashboard-unified-v17.mjs';
{
 const m=fixture(rules,{...order,robotDaily:0,spaceDaily:0,trQty:0});
 const readConfig=()=>confirmedKRSignalSettings({getItem:k=>m.get(k)??null});
 const c=readConfig();assert.equal(c.config.signalOnly,true);assert.equal(confirmedKRSettings({getItem:k=>m.get(k)??null}),null);
 const base=JSON.parse(m.get('isa-portfolio-sync-base-v1'));delete base.data['isa-unattended-order-plan-v1'];m.set('isa-portfolio-sync-base-v1',JSON.stringify(base));assert.equal(readConfig().config.signalOnly,true);
 m.set('isa-rules','{}');assert.equal(readConfig().config,null);
 const now=new Date('2026-12-01T09:00:00Z'),phase=krHistorySessions(now,KR_REVIEWED_SCHEDULE_2026),history={},quotes={},basis={};
 for(const symbol of ['329200','0167B0','469070','0131V0','455030','278530']){
  history[symbol]=phase.sessions.map(date=>({code:symbol,date,open:9000,high:10200,low:8500,close:9000,volume:100}));
  quotes[symbol]={symbol,date:phase.expected,close:9000};basis[symbol]={qty:1,avgKRW:9500};
 }
 const input={now,history,quotes,basis,settings:rules,settingsConfirmed:true,signalOnly:true};
 const signal=dashboardKRPlan(input).plan;
 assert.equal(signal.rows.reit.type,'buy');assert.equal(signal.rows.sol.type,'buy');assert.equal(signal.rows.tr.type,'buy');assert.match(signal.rows.tr.reason,/감시가격 도달/);
 // All three states of the other two ETFs must leave independent SOL/TR unchanged.
 for(const robot of ['buy','stop','wait'])for(const space of ['buy','stop','wait']){
  const h={...history},q={...quotes},s={...rules,capMode:'manual',solCap:10000};
  for(const [state,symbol,key] of [[robot,'469070','robotCap'],[space,'0131V0','spaceCap']]){
   s[key]=state==='stop'?8995:10000;
   if(state==='wait')delete h[symbol];
  }
  const result=dashboardKRPlan({...input,history:h,quotes:q,settings:s}).plan;
  assert.equal(result.rows.robot.type,robot);assert.equal(result.rows.space.type,space);
  assert.equal(result.rows.sol.type,'buy');assert.equal(result.rows.tr.type,'buy');
 }
 assert.equal(dashboardKRPlan({...input,settings:{...rules,capMode:'manual',solCap:8995}}).plan.rows.sol.type,'stop');
 assert.equal(dashboardKRPlan({...input,settings:{...rules,trBase:9000}}).plan.rows.tr.type,'wait');
 for(const [id,symbol] of [['sol','0167B0'],['tr','278530']]){
  const h={...history};delete h[symbol];
  assert.equal(dashboardKRPlan({...input,history:h}).plan.rows[id].type,'wait');
  const q={...quotes,[symbol]:{...quotes[symbol],close:9005}};
  assert.equal(dashboardKRPlan({...input,quotes:q}).plan.rows[id].type,'wait');
 }
 assert.ok(Object.values(signal.rows).every(r=>!Object.hasOwn(r,'qty')));
 assert.equal(signal.estimated,undefined);
 assert.deepEqual(dashboardKRPlan({...input,trQty:99,settings:{...rules,dailyBudget:1}}).plan.rows,signal.rows);
 assert.ok(Object.values(dashboardKRPlan({...input,settingsConfirmed:false}).plan.rows).every(r=>r.type==='wait'));
 assert.equal(dashboardKRPlan({...input,quotes:{}}).plan.rows.reit.type,'wait');
 const doc={documentElement:{dataset:{}},createElement(tag){return {tag,children:[],textContent:'',append(...children){this.children.push(...children);}};}};
 const root=doc.createElement('div');mountSavedReplay(doc,root,{now,history:{schema:'kr-history-cache-v17',cachedOnly:true,bySymbol:history},quotes,basis,config:c.config,settingsConfirmed:true});
 const lines=root.children[0].children.map(n=>n.textContent);
 assert.ok(lines.some(s=>s.includes('수량 직접 결정')));
 assert.ok(lines.some(s=>s.startsWith('리츠 · 40/40 · 매수 ·')));
 assert.ok(!lines.some(s=>s.startsWith('국내 모의 합계')));
 console.log('PASS direction-only advisory independent of planned quantities, retains verified prices and legacy tests');
}

import {buildKRCardSignals,paintKRSignalCards} from '../dashboard-unified-v17.mjs';
{
 const now=new Date('2026-12-02T09:00:00Z'),old=new Date('2026-12-01T09:00:00Z'),phase=krHistorySessions(old,KR_REVIEWED_SCHEDULE_2026),history={},quotes={},basis={};
 for(const symbol of ['329200','0167B0','469070','0131V0','455030','278530']){
  history[symbol]=phase.sessions.map(date=>({code:symbol,date,open:9000,high:10200,low:8500,close:9000,volume:100}));
  quotes[symbol]={symbol,date:phase.expected,close:9000};basis[symbol]={qty:1,avgKRW:9500};
 }
 const opts={now,history,quotes,basis,settings:rules,settingsConfirmed:true,signalOnly:true},current=dashboardKRPlan(opts).plan;
 const snapshot=buildKRCardSignals({current,expected:'20261202',now,history,quotes,basis,config:{settings:rules},confirmed:true});
 assert.equal(snapshot.rows.reit.type,'wait');assert.equal(snapshot.rows.reit.prior.type,'buy');assert.equal(snapshot.rows.reit.prior.date,'20261201');
 assert.equal(buildKRCardSignals({current,expected:'20261202',now,history,quotes,basis,confirmed:false}).rows.reit.prior,null);
 const badge={textContent:'',dataset:{},classList:{remove(){},add(){}}},reason={},title={},plan={};let prior=null;
 const card={dataset:{id:'reit'},querySelector:s=>s==='.status'?badge:s==='.eod-reason'?reason:s==='.v17-prior-signal'?prior:null,append:n=>{prior=n;}};
 const doc={getElementById:id=>({funds:{querySelectorAll:()=>[card]},plan,'domestic-plan-title':title}[id]),createElement:()=>({remove(){prior=null;}})};
 paintKRSignalCards(doc,snapshot);assert.equal(badge.textContent,'매수');assert.match(prior.textContent,/20261201 확정 종가 기준 임시 판단/);assert.match(prior.textContent,/최신 확정 자료 수신 시 교체/);assert.match(plan.textContent,/직전 종가 임시 판단 6종목/);
 const latest=krHistorySessions(now,KR_REVIEWED_SCHEDULE_2026),newHistory={},newQuotes={};
 for(const symbol of Object.keys(history)){newHistory[symbol]=[...history[symbol],{...history[symbol].at(-1),date:latest.expected}];newQuotes[symbol]={...quotes[symbol],date:latest.expected};}
 const newCurrent=dashboardKRPlan({...opts,history:newHistory,quotes:newQuotes}).plan;
 const fresh=buildKRCardSignals({current:newCurrent,expected:latest.expected,now,history:newHistory,quotes:newQuotes,basis,config:{settings:rules},confirmed:true});
 paintKRSignalCards(doc,fresh);assert.equal(badge.textContent,'매수');assert.equal(prior,null);assert.match(plan.textContent,/직전 종가 임시 판단 0종목/);
 const tooOld=new Date('2026-12-03T09:00:00Z');
 assert.equal(buildKRCardSignals({current,expected:'20261203',now:tooOld,history,quotes,basis,config:{settings:rules},confirmed:true}).rows.reit.prior,null);
 paintKRSignalCards(doc,null);assert.equal(badge.textContent,'보류');assert.equal(prior,null);
 assert.match(plan.textContent,/종목·수량·예산 직접 선택/);
 assert.match(plan.textContent,/실제 주문 아님/);
 console.log('PASS main card direction-only presentation, explicit stale reference, current wait and refresh invalidation');
}


// Synthetic acceptance rehearsal for the next actual pre-open slot.
// Never store, publish, or label these fixtures as real December 3 market data.
{
 const morning=new Date('2026-12-04T08:35:00+09:00');
 const phase=krHistorySessions(morning,KR_REVIEWED_SCHEDULE_2026);
 assert.equal(phase.confirmed,true);
 assert.equal(phase.expected,'20261203');
 assert.equal(phase.nextSession,'20261204');
 assert.equal(phase.sessions.length,40);
 const symbols=['329200','0167B0','469070','0131V0','455030','278530'];
 const history={},quotes={},basis={},oldHistory={},oldQuotes={};
 for(const symbol of symbols){
  const close=symbol==='0131V0'?10000:9000;
  history[symbol]=phase.sessions.map(date=>({code:symbol,date,open:close,high:10200,low:8500,close,volume:100}));
  quotes[symbol]={symbol,date:phase.expected,close};
  basis[symbol]={qty:1,avgKRW:9500};
  oldHistory[symbol]=history[symbol].slice(0,-1);
  oldQuotes[symbol]={...quotes[symbol],date:phase.sessions.at(-2)};
 }
 const config={capMode:'manual',robotCap:9500,spaceCap:9700,solCap:10000,trBase:31150,dailyBudget:''};
 const run=(h,q,extra={})=>dashboardKRPlan({now:morning,history:h,quotes:q,basis,settings:config,settingsConfirmed:true,signalOnly:true,...extra}).plan;
 const status=(h,q)=>krHistoryStatus({schema:'kr-history-cache-v17',cachedOnly:true,bySymbol:h},{now:morning,quotes:q});
 const before=run(oldHistory,oldQuotes);
 assert.ok(Object.values(before.rows).every(r=>r.type==='wait'));
 assert.match(status(oldHistory,oldQuotes),/필수 일봉 234\/240개 · 최신 종가 0\/6종목 · 종가·일봉 일치 0\/6종목/);
 const partial={...oldHistory,'469070':history['469070']},partialQuotes={...oldQuotes,'469070':quotes['469070']};
 const partialPlan=run(partial,partialQuotes);
 assert.equal(partialPlan.rows.space.type,'wait');
 assert.equal(partialPlan.rows.reit.type,'wait');
 assert.match(status(partial,partialQuotes),/필수 일봉 235\/240개 · 최신 종가 1\/6종목 · 종가·일봉 일치 1\/6종목/);
 const full=run(history,quotes);
 assert.match(status(history,quotes),/필수 일봉 240\/240개 · 최신 종가 6\/6종목 · 종가·일봉 일치 6\/6종목/);
 assert.equal(full.rows.robot.type,'buy');
 assert.equal(full.rows.space.type,'stop');
 assert.equal(full.rows.reit.type,'buy');
 assert.equal(full.rows.sofr.type,'wait');
 assert.ok(Object.values(full.rows).every(r=>['buy','stop','wait'].includes(r.type)&&!Object.hasOwn(r,'qty')));
 assert.equal(full.estimated,undefined);
 const wrong={...quotes,'469070':{...quotes['469070'],close:9005}};
 assert.equal(run(history,wrong).rows.robot.type,'wait');
 assert.equal(run(history,wrong).rows.reit.type,'wait');
 assert.match(status(history,wrong),/종가·일봉 일치 5\/6종목/);
 assert.ok(Object.values(run(history,quotes,{settingsConfirmed:false}).rows).every(r=>r.type==='wait'));
 assert.ok(Object.values(run(history,quotes,{now:new Date('2026-12-04T09:05:00+09:00')}).rows).every(r=>r.type==='wait'));
 // Retain yesterday's confirmed advisory during the session, including
 // the close-publication delay; the strict current-session engine stays closed.
 const cardsAt=(when,h,q,confirmed=true)=>{
  const now=new Date(when),current=run(h,q,{now,settingsConfirmed:confirmed});
  return buildKRCardSignals({current,expected:current.phase.expected,now,history:h,quotes:q,basis,config:{settings:config},confirmed});
 };
 for(const when of ['2026-12-04T09:05:00+09:00','2026-12-04T12:30:00+09:00','2026-12-04T15:45:00+09:00','2026-12-04T16:31:00+09:00']){
  const card=cardsAt(when,history,quotes);
  assert.equal(card.expected,'20261204');
  assert.equal(card.rows.reit.prior.type,'buy');
  assert.equal(card.rows.space.prior.type,'stop');
  assert.equal(card.rows.reit.prior.date,'20261203');
  assert.equal(cardsAt(when,history,quotes,false).rows.reit.prior,null);
  assert.equal(cardsAt(when,oldHistory,oldQuotes).rows.reit.prior,null);
 }
 const newHistory={},newQuotes={};
 for(const symbol of symbols){
  const close=10000;
  newHistory[symbol]=[...history[symbol],{...history[symbol].at(-1),date:'20261204',open:close,close}];
  newQuotes[symbol]={...quotes[symbol],date:'20261204',close};
 }
 const fresh=cardsAt('2026-12-04T16:31:00+09:00',newHistory,newQuotes);
 assert.equal(fresh.rows.robot.type,'stop');assert.equal(fresh.rows.robot.prior,null);
 assert.equal(fresh.rows.reit.prior,null);
 // Friday close-only publication and weekend: keep the explicitly dated
 // prior official history advisory; do not synthesize an independent quote.
 for(const when of ['2026-12-04T18:00:00+09:00','2026-12-05T12:57:00+09:00','2026-12-07T08:00:00+09:00']){
  const now=new Date(when),current=run(history,newQuotes,{now});
  assert.ok(Object.values(current.rows).every(r=>r.type==='wait'));
  const input={current,expected:current.phase.expected,now,history,quotes:newQuotes,basis,config:{settings:config},confirmed:true};
  const prior=buildKRCardSignals({...input,officialHistory:true});
  assert.equal(prior.rows.robot.prior.type,'buy');
  assert.equal(prior.rows.space.prior.type,'stop');
  assert.equal(prior.rows.reit.prior.type,'buy');
  assert.equal(prior.rows.reit.prior.date,'20261203');
  assert.equal(prior.rows.reit.prior.historyOnly,true);
  assert.equal(buildKRCardSignals(input).rows.reit.prior,null);
  assert.equal(buildKRCardSignals({...input,officialHistory:true,confirmed:false}).rows.reit.prior,null);
  assert.equal(buildKRCardSignals({...input,officialHistory:true,history:oldHistory}).rows.reit.prior,null);
  const finished=buildKRCardSignals({...input,officialHistory:true,history:newHistory,current:run(newHistory,newQuotes,{now})});
  assert.equal(finished.rows.robot.type,'stop');assert.equal(finished.rows.robot.prior,null);
  assert.equal(finished.rows.reit.prior,null);
 }
 // New quote/bar arriving before the established close gate must not become a confirmed signal.
 const early=cardsAt('2026-12-04T15:45:00+09:00',newHistory,newQuotes);
 assert.ok(Object.values(early.rows).every(r=>r.type==='wait'&&r.prior===null));

 // Reproduce Dec 8 intraday: Dec 7 close is present but all 6 bars
 // are absent. A complete Dec 4 official series must remain advisory.
 {
  const friday=krHistorySessions(new Date('2026-12-04T18:00:00+09:00'),KR_REVIEWED_SCHEDULE_2026);
  const monday=krHistorySessions(new Date('2026-12-07T18:00:00+09:00'),KR_REVIEWED_SCHEDULE_2026);
  const fh={},fq={},mq={},mh={};
  for(const symbol of symbols){
   const close=symbol==='0131V0'?10000:9000;
   fh[symbol]=friday.sessions.map(date=>({code:symbol,date,open:close,high:10200,low:8500,close,volume:100}));
   fq[symbol]={symbol,date:friday.expected,close};
   mq[symbol]={symbol,date:monday.expected,close:10000};
   mh[symbol]=[...fh[symbol],{...fh[symbol].at(-1),date:monday.expected,open:10000,close:10000}];
  }
  const at=(when,h,q,extra={})=>{
   const now=new Date(when),current=run(h,q,{now});
   return buildKRCardSignals({current,expected:current.phase.expected,now,history:h,quotes:q,basis,config:{settings:config},confirmed:true,officialHistory:true,...extra});
  };
  for(const when of ['2026-12-07T18:00:00+09:00','2026-12-08T08:00:00+09:00','2026-12-08T10:30:00+09:00','2026-12-08T15:45:00+09:00','2026-12-08T18:00:00+09:00']){
   const old=at(when,fh,mq);
   assert.ok(Object.values(old.rows).every(r=>r.prior?.date==='20261204'),when);
   assert.equal(old.rows.robot.prior.type,'buy');
   assert.equal(old.rows.sol.prior.type,'buy');
   assert.equal(old.rows.space.prior.type,'stop');
   assert.equal(old.rows.reit.prior.type,'buy');
   assert.equal(old.rows.sofr.prior.type,'buy');
   assert.equal(old.rows.sol.prior.historyOnly,true);
   assert.ok(Object.values(at(when,fh,mq,{confirmed:false}).rows).every(r=>!r.prior));
   assert.ok(Object.values(at(when,fh,mq,{officialHistory:false}).rows).every(r=>!r.prior));
  }
  const repaired=at('2026-12-08T10:30:00+09:00',mh,mq);
  assert.ok(Object.values(repaired.rows).every(r=>r.prior?.date==='20261207'));
  assert.equal(repaired.rows.robot.prior.type,'stop');
  assert.equal(repaired.rows.sofr.prior.type,'wait');
  const legit=at('2026-12-07T18:00:00+09:00',mh,mq);
  assert.equal(legit.rows.sofr.type,'wait');assert.equal(legit.rows.sofr.prior,null);
  const invalid={...fh,'0167B0':fh['0167B0'].slice(1)};
  const isolated=at('2026-12-08T10:30:00+09:00',invalid,mq);
  assert.equal(isolated.rows.sol.prior,null);assert.equal(isolated.rows.reit.prior,null);assert.equal(isolated.rows.robot.prior.date,'20261204');
  const future=Object.fromEntries(Object.entries(mq).map(([s,q])=>[s,{...q,date:'20261208'}]));
  assert.ok(Object.values(at('2026-12-08T10:30:00+09:00',fh,future).rows).every(r=>!r.prior));
  console.log('PASS Dec 8 missing Monday history: dated Friday fallback, repair promotion, independent SOL, legitimate wait and invalid/future rejection');
 }
 
 // US latest completed date must roll over to Dec 3, with 40 continuous
 // synthetic bars per symbol and matching metrics. Older bars remain reference.
 assert.equal(closeContext(morning).expected,'20261203');
 const dates=[];
 for(let d=new Date('2026-12-03T00:00:00Z');dates.length<40;d.setUTCDate(d.getUTCDate()-1)){
  const date=d.toISOString().slice(0,10).replaceAll('-','');if(tradingDate(date))dates.unshift(date);
 }
 const bars=dates.map((date,i)=>({date,open:100+i,high:150,low:90,close:100+i,volume:100+i}));
 const tickers=['SCHD','AGNC','SPYM','CONY','SPCX'];
 for(const symbol of tickers){
  const q={symbol,date:'20261203',currency:'USD',close:139,bars,source:'Alpaca SIP split daily',valuationSource:'Alpaca SIP raw daily',status:'ready',analysisVersion:3,low20:90,high20:150,ma5:137,ma20:129.5,trend:{ma5:137,ma20:129.5,maRising:true,deadCross:false,volume:139,previousVolumeAverage:128.5}};
  assert.equal(auditSavedUS(q,symbol,morning).ok,true,symbol);
  assert.equal(auditSavedUS({...q,bars:bars.slice(0,-1)},symbol,morning).ok,false,symbol);
 }
 assert.equal(savedUSScenario({symbol:'CONY',now:morning}).type,'stop');
 assert.equal(savedUSScenario({symbol:'SPCX',now:morning}).type,'wait');
 console.log('PASS synthetic Dec 4 pre-open rehearsal: KR 234->235->240, quote mismatch, direction-only, intraday guard, US five-symbol exact-date 200-bar audit; no real market data');
}


// Actual close values transcribed from the user's Dec 2/3 verification screens.
// Historical OHLCV and account/settings inputs below are SYNTHETIC test fixtures,
// not a reproduction of the private 40-bar history or actual investment advice.
{
 const actual=[
 ['reit','329200',3605,3610],['sol','0167B0',8635,8765],
 ['robot','469070',10335,10185],['space','0131V0',8870,8960],
 ['sofr','455030',11345,11350],['tr','278530',30150,30525]];
 const morning=new Date('2026-12-03T08:35:00+09:00');
 const previous=krHistorySessions(new Date('2026-12-01T18:00:00+09:00'),KR_REVIEWED_SCHEDULE_2026);
 const phase=krHistorySessions(morning,KR_REVIEWED_SCHEDULE_2026);
 assert.equal(previous.expected,'20261201');assert.equal(phase.expected,'20261202');
 const history={},newHistory={},basis={},prior={},today={};
 for(const [id,symbol,a,b] of actual){
  const bar=(date,close)=>({code:symbol,date,open:close,high:close+500,low:close-500,close,volume:100});
  history[symbol]=previous.sessions.map(date=>bar(date,a));
  newHistory[symbol]=[...history[symbol],bar(phase.expected,b)];
  basis[symbol]={qty:1,avgKRW:a+100};
  prior[id]={amount:a,date:'2026-12-01',source:'KRX 공식 확정 종가'};
  today[id]={amount:b,date:'2026-12-02',source:'KRX 공식 확정 종가'};
 }
 const workerSource=read('private-portfolio-sync-worker.js');
 const {krValuation,usValuation}=new Function(workerSource.replace('export default {','const worker={')+'\\nreturn {krValuation,usValuation};'.replace('\\n','\n'))();
 const response=rows=>({ok:true,page:0,latestExpected:phase.expected,rows});
 const rawRows=actual.map(([id,code,a,close])=>({id,code,date:phase.expected,close}));
 const missing=krValuation(response([]),prior,morning.getTime());
 assert.deepEqual(missing,prior);
 const partial=krValuation(response(rawRows.slice(0,1)),missing,morning.getTime());
 assert.deepEqual(partial.reit,today.reit);assert.deepEqual(partial.sol,prior.sol);
 const full=krValuation(response(rawRows),partial,morning.getTime());
 assert.deepEqual(full,today);
 assert.deepEqual(krValuation(response([{...rawRows[0],date:previous.expected,close:1}]),full,morning.getTime()),today);
 const config={settings:{capMode:'manual',robotCap:9500,spaceCap:9700,solCap:10000,trBase:31150,dailyBudget:''}};
 const cards=(values,h)=>{
  const cached=commonKR({version:1,kr:values},morning.getTime());
  const quotes=Object.fromEntries(actual.map(([id,symbol])=>[symbol,cached.byId['KR:KRX-ETF:'+symbol]]));
  const current=dashboardKRPlan({now:morning,history:h,quotes,basis,settings:config.settings,settingsConfirmed:true,signalOnly:true}).plan;
  return buildKRCardSignals({current,expected:phase.expected,now:morning,history:h,quotes,basis,config,confirmed:true});
 };
 const before=cards(missing,history);
 assert.ok(Object.values(before.rows).every(r=>r.type==='wait'&&r.prior?.date==='20261201'));
 const after=cards(full,newHistory);
 assert.ok(Object.values(after.rows).every(r=>r.prior===null));
 assert.equal(after.rows.robot.type,'stop');
 assert.equal(after.rows.sofr.type,'wait');
 assert.equal(after.expected,'20261202');
 // US raw closes recorded on the same screens; test cache replacement with a synthetic FX.
 const us=[['schd','SCHD',35.33,35.6],['agnc','AGNC',7.92,7.86],['spym','SPYM',87,86.97],['cony','CONY',11.36,11.21],['spacex','SPCX',137.5,139.87]];
 const fx={ok:true,usdKrw:1400,observedAt:'2026-12-02T22:00:00Z'};
 const oldUS=Object.fromEntries(us.map(([id,ticker,a])=>[id,{usd:a,date:'2026-12-01'}]));
 const data=items=>({market:'US',currency:'USD',fx,items});
 const pending=usValuation(data([]),oldUS,morning.getTime());
 assert.ok(us.every(([id,ticker,a])=>pending[id].usd===a&&pending[id].date==='2026-12-01'));
 const updated=usValuation(data(us.map(([id,ticker,a,close])=>({id,ticker,ok:true,date:'20261202',close}))),pending,morning.getTime());
 assert.ok(us.every(([id,ticker,a,b])=>updated[id].usd===b&&updated[id].date==='2026-12-02'));
 console.log('PASS recorded Dec 1/2 close transition: preserve prior, partial update, complete replacement, no date relabel, prior card removed; surrounding OHLCV/FX synthetic');
}


// End-to-end consolidated evaluation on the same day a confirmed KR close
// replaces the previous reference. All quantities/payments are synthetic.
{
 const {unifiedPayouts}=await import('../payout-unified-v17.mjs');
 const stamp=Date.parse('2026-12-03T11:30:00Z');
 const earlier=Date.parse('2026-12-03T07:29:00Z');
 const prior={version:1,kr:{reit:{amount:4000,date:'2026-12-02',source:'KRX 공식 확정 종가'}}};
 const current={version:1,kr:{reit:{amount:5000,date:'2026-12-03',source:'KRX 공식 확정 종가'}}};
 const fx={rate:1400,date:'20261203'},expectedDate=closeContext(new Date(stamp)).expected;
 const daily={expectedDate,bySymbol:{SCHD:{symbol:'SCHD',currency:'USD',date:expectedDate,close:10},QQQM:{symbol:'QQQM',currency:'USD',date:expectedDate,close:20}}};
 const calc=(common,time=stamp)=>unifiedReference(model,{...opts,inputs:{now:time,kr:commonKR(common,time),daily,fx}});
 const before=calc(prior),after=calc(current);
 assert.equal(before.all.cost,42000);
 assert.equal(before.all.value,64000);
 assert.equal(after.all.cost,before.all.cost);
 assert.equal(after.all.value,66000);
 assert.equal(after.all.profit,24000);
 assert.equal(after.all.returnPct,24000/42000*100);
 assert.equal(after.accounts['kiwoom-isa'].value,10000);
 assert.equal(after.accounts['toss-us'].value,before.accounts['toss-us'].value);
 assert.equal(calc(current,earlier).accounts['kiwoom-isa'].value,null);
 const payment=unifiedPayouts(model,{legacy:{kiwoom:200,domestic:0,us:300,all:500,complete:true,scope:{'toss-us':'legacy-symbols'}},records,registryConfirmed:true,positionConfirmed:true});
 assert.equal(payment.complete,true);
 assert.equal(payment.recorded,600);
 assert.equal(before.all.profit+payment.recorded,22600);
 assert.equal(after.all.profit+payment.recorded,24600);
 assert.equal(after.all.newNetDistributionsKRW,before.all.newNetDistributionsKRW);
 console.log('PASS same-day confirmed KR valuation replacement, consolidated return and unchanged net payout (synthetic holdings)');
}


// US cached reference is used only for evaluation, never as a fresh analysis bar.
{
 const stamp=Date.parse('2026-12-04T00:00:00Z');
 const expectedDate=closeContext(new Date(stamp)).expected;
 assert.equal(expectedDate,'20261203');
 const fx={rate:1400,date:'20261204'};
 const kr=commonKR({version:1,kr:{reit:{amount:5000,date:'2026-12-03',source:'KRX 공식 확정 종가'}}},stamp);
 const common={version:1,us:{schd:{usd:10,date:'2026-12-02',source:'미국 확정 일봉 × 공통 참고환율'}}};
 const qqqm={symbol:'QQQM',currency:'USD',date:expectedDate,close:20};
 const calc=(q,cache=common)=>unifiedReference(model,{...opts,inputs:{now:stamp,kr,fx,common:cache,daily:{expectedDate,bySymbol:{QQQM:qqqm,...q}}}});
 const before=calc({}),after=calc({SCHD:{symbol:'SCHD',currency:'USD',date:expectedDate,close:11}});
 const row=result=>result.rows.find(x=>x.id==='toss-us|US:US:SCHD');
 assert.equal(row(before).quote.date,'20261202');
 assert.equal(row(before).quote.stale,true);
 assert.equal(row(before).value,28000);
 assert.equal(row(after).quote.date,expectedDate);
 assert.equal(row(after).value,30800);
 assert.equal(after.all.value-before.all.value,2800);
 assert.equal(after.all.cost,before.all.cost);
 assert.equal(after.all.newNetDistributionsKRW,before.all.newNetDistributionsKRW);
 assert.equal(calc({}, {version:1,us:{schd:{...common.us.schd,date:'2026-12-04'}}}).all.value,null);
 assert.equal(calc({}, {version:1,us:{schd:{...common.us.schd,source:'unverified'}}}).all.value,null);
 console.log('PASS US previous confirmed valuation reference and fresh close replacement, unchanged cost and payouts');
}

 // JEPQ rule boundary and independent audited 40-session fixture; no live data.
 {
 const {jepqPriceDirection,jepqSavedDirection,replaySavedBars,newUSCardRows,paintNewUSCards}=await import('../dashboard-unified-v17.mjs');
 const safe={volumeRatio:1,deadCross:false,ma5:99,maRising:false};
 for(const [p,type] of [[89.99,'stop'],[90,'wait'],[94.99,'wait'],[95,'buy'],[100,'buy'],[103,'buy'],[103.01,'wait'],[105,'wait'],[105.01,'stop']])assert.equal(jepqPriceDirection(p,100,safe).type,type,String(p));
 assert.equal(jepqPriceDirection(98,100,{...safe,volumeRatio:1.5}).type,'wait');
 assert.equal(jepqPriceDirection(98,100,{...safe,deadCross:true}).type,'wait');
 assert.equal(jepqPriceDirection(98,100,{...safe,volumeRatio:null}).type,'wait');
 const now=new Date('2026-12-09T05:00:00Z'),expected=closeContext(now).expected,dates=[];
 for(let day=new Date('2026-12-08T00:00:00Z');dates.length<40;day.setUTCDate(day.getUTCDate()-1)){const k=day.toISOString().slice(0,10).replaceAll('-','');if(tradingDate(k))dates.unshift(k);}
 const bars=dates.map((date,i)=>({date,open:100-i*.1,high:102,low:90,close:100-i*.1,volume:100}));
 const m=replaySavedBars({rows:bars,market:'US',symbol:'JEPQ',expected})[0].metrics;
 const q={symbol:'JEPQ',date:expected,expectedDate:expected,barCount:40,currency:'USD',close:bars.at(-1).close,bars,source:'Alpaca SIP split daily',valuationSource:'Alpaca SIP raw daily',status:'ready',analysisVersion:3,low20:m.low20,high20:m.high20,ma5:m.ma5,ma20:m.ma20,trend:m};
 const daily={schema:'us-private-daily-v17',cachedOnly:true,expectedDate:expected,bySymbol:{JEPQ:q}};
 const input={daily,basis:{qty:.02,avgKRW:70000},confirmed:true,now};
 assert.equal(jepqSavedDirection(input).type,'buy');
 assert.equal(jepqSavedDirection(input).date,expected);
 const {auditAnalysisHistory}=await import('../dashboard-unified-v17.mjs');
 const check=(packet,symbol='JEPQ')=>auditAnalysisHistory({market:'US',symbol,daily:packet,now});
 const before=JSON.stringify(daily);
 assert.equal(check(daily).ok,true);
 assert.deepEqual(check(daily).audit.rows[0].metrics,m);
 assert.equal(check({...daily,cachedOnly:false}).ok,false);
 assert.equal(check({...daily,bySymbol:{JEPQ:{...q,expectedDate:'20261207'}}}).ok,false);
 assert.equal(check({...daily,bySymbol:{JEPQ:{...q,barCount:39}}}).ok,false);
 assert.equal(check({...daily,bySymbol:{JEPQ:{...q,trend:{...m,ma20:1}}}}).ok,false);
 assert.equal(check(daily,'SCHD').ok,false);
 const other={...q,symbol:'TEST'};
 assert.equal(check({...daily,bySymbol:{TEST:other}},'TEST').ok,true);
 assert.equal(JSON.stringify(daily),before);
 assert.equal(auditAnalysisHistory({market:'UNKNOWN',symbol:'TEST',now}).ok,false);
 assert.equal(auditAnalysisHistory({market:'US',symbol:'',daily,now}).ok,false);
 assert.equal(jepqSavedDirection({...input,daily:{...daily,cachedOnly:false}}).reason,'최신 확정 일봉 확인 대기');
 assert.equal(jepqSavedDirection({...input,daily:{...daily,bySymbol:{JEPQ:{...q,analysisVersion:2}}}}).reason,'분할 보정 일봉·저장 지표 검증 대기');

 for(const x of [{confirmed:false},{basis:null},{daily:{...daily,expectedDate:'20261207'}},{daily:{...daily,bySymbol:{JEPQ:{...q,analysisVersion:2}}}},{daily:{...daily,bySymbol:{JEPQ:{...q,trend:{...m,ma20:1}}}}}])assert.equal(jepqSavedDirection({...input,...x}).type,'wait');
 const added=previewAdd(initialPreview(),{account:'toss-us',symbol:'JEPQ',name:'JEPQ'});
 const result=unifiedReference(added.model,{...opts,records:{[added.id]:input.basis}});
 const rows=newUSCardRows(added.model,result,daily,now);
 assert.equal(rows.length,1);assert.equal(rows[0].direction.type,'buy');
 assert.equal(newUSCardRows(added.model,{...result,positionConfirmed:false},daily,now)[0].direction.type,'wait');
 const nodes=new Map(),el=tag=>({tag,children:[],textContent:'',className:'',append(...v){this.children.push(...v);for(const x of v)if(x?.id)nodes.set(x.id,x)},replaceChildren(){this.children=[]},setAttribute(k,v){this[k]=v}});
 nodes.set('us-cards',el('div'));const doc={getElementById:id=>nodes.get(id),createElement:el};
 paintNewUSCards(doc,rows);assert.match(JSON.stringify(nodes.get('v17-new-us-cards')),/매수/);
 console.log('PASS JEPQ independent boundaries, risk, verified completed session, missing data guards and card direction (synthetic only)');
 }

{
 const {auditedKRChartSnapshot}=await import('../dashboard-unified-v17.mjs');
 const {krHistorySessions,KR_REVIEWED_SCHEDULE_2026}=await import('../kr-calendar-v17.mjs');
 const now=new Date('2026-12-12T06:00:00Z'),phase=krHistorySessions(now,KR_REVIEWED_SCHEDULE_2026);
 const symbol='329200',id='KR:KRX-ETF:'+symbol,rows=phase.sessions.map((date,i)=>({code:symbol,date,open:100+i,high:102+i,low:99+i,close:101+i,volume:100}));
 const history={schema:'kr-history-cache-v17',cachedOnly:true,bySymbol:{[symbol]:rows}},quotes={byId:{[id]:{symbol,date:phase.expected,close:rows.at(-1).close}}};
 const calculate=(id,code,bars)=>({id,code,bars,ok:true,date:bars.at(-1).date,close:bars.at(-1).close});
 assert.equal(auditedKRChartSnapshot(history,quotes,calculate,now).items.length,1);
 const {auditAnalysisHistory}=await import('../dashboard-unified-v17.mjs');
 const check=(h=history,q=quotes.byId[id],sym=symbol)=>auditAnalysisHistory({market:'KR',symbol:sym,history:h,quote:q,now});
 const before=JSON.stringify({history,quotes});
 assert.equal(check().ok,true);
 assert.equal(check().bars.length,40);
 assert.equal(check().date,phase.expected);
 assert.equal(check({...history,bySymbol:{[symbol]:rows.slice(1)}}).reason,'missing_session');
 assert.equal(check({...history,bySymbol:{[symbol]:[...rows,{...rows.at(-1),close:139}]}}).reason,'conflict');
 assert.equal(check(history,{...quotes.byId[id],close:999}).reason,'close_mismatch');
 assert.equal(check(history,{...quotes.byId[id],date:'20261210'}).ok,false);
 assert.equal(check({...history,cachedOnly:false}).ok,false);
 const other='123456',otherRows=rows.map(r=>({...r,code:other}));
 assert.equal(check({...history,bySymbol:{[other]:otherRows}},{...quotes.byId[id],symbol:other},other).ok,true);
 assert.equal(JSON.stringify({history,quotes}),before);

 assert.equal(auditedKRChartSnapshot({...history,bySymbol:{[symbol]:rows.slice(1)}},quotes,calculate,now),null);
 assert.equal(auditedKRChartSnapshot({...history,bySymbol:{[symbol]:[...rows,{...rows.at(-1),close:139}]}},quotes,calculate,now),null);
 assert.equal(auditedKRChartSnapshot(history,{byId:{[id]:{...quotes.byId[id],close:999}}},calculate,now),null);
 assert.equal(auditedKRChartSnapshot(history,{byId:{[id]:{...quotes.byId[id],date:'20261210'}}},calculate,now),null);
 assert.equal(auditedKRChartSnapshot({...history,cachedOnly:false},quotes,calculate,now),null);
 console.log('PASS: authenticated KR cache projection, exact calendar, missing bars and conflicting close rejection');
}

{
 const {mergeVerifiedKRHistory}=await import('../dashboard-unified-v17.mjs');
 const {krHistorySessions,KR_REVIEWED_SCHEDULE_2026}=await import('../kr-calendar-v17.mjs');
 const now=new Date('2026-12-12T06:00:00Z'),phase=krHistorySessions(now,KR_REVIEWED_SCHEDULE_2026),symbol='329200';
 const rows=phase.sessions.map((date,i)=>({code:symbol,date,open:100+i,high:102+i,low:99+i,close:101+i,volume:100}));
 const direct={officialConfirmed:true,source:'KRX OPEN API',latestExpected:phase.expected,fetchedAt:now.toISOString(),items:[{id:'reit',code:symbol,ok:true,date:phase.expected,close:rows.at(-1).close,bars:rows}]};
 const history={schema:'kr-history-cache-v17',cachedOnly:true,bySymbol:{[symbol]:rows.slice(0,-1)}};
 const quotes={byId:{['KR:KRX-ETF:'+symbol]:{symbol,date:phase.expected,close:rows.at(-1).close}}};
 const merged=mergeVerifiedKRHistory(history,direct,quotes,now);
 assert.equal(merged.bySymbol[symbol].length,40);assert.equal(merged.bySymbol[symbol].at(-1).date,phase.expected);assert.equal(history.bySymbol[symbol].length,39);
 assert.equal(mergeVerifiedKRHistory(merged,direct,quotes,now),merged);
 assert.equal(mergeVerifiedKRHistory(history,{...direct,officialConfirmed:false},quotes,now),history);
 assert.equal(mergeVerifiedKRHistory(history,direct,{byId:{}},now),history);
 const conflict={...history,bySymbol:{[symbol]:[{...rows[0],volume:999},...rows.slice(1,-1)]}};
 assert.equal(mergeVerifiedKRHistory(conflict,direct,quotes,now),conflict);
 assert.equal(mergeVerifiedKRHistory(history,{...direct,items:[{...direct.items[0],bars:rows.slice(1)}]},quotes,now),history);
 console.log('PASS verified direct KRX bars supplement lagging cache; conflicts, stale and incomplete inputs rejected');
}

{
 const {stockSummaryRows}=await import('../dashboard-unified-v17.mjs');
 const model={state:{holdings:{a:{account:'toss-kr',instrumentId:'x'},b:{account:'kiwoom-isa',instrumentId:'x'},c:{account:'toss-us',instrumentId:'y'}},catalog:{x:{market:'KR',name:'시험 종목'},y:{market:'US',symbol:'TEST'}}}};
 const a={id:'a',account:'toss-kr',kind:'legacy',cost:1000,value:800,quoteDate:'20261211'},b={...a,id:'b',account:'kiwoom-isa',value:1200},c={...a,id:'c',account:'toss-us',kind:'new'};
 const r={registryConfirmed:true,positionConfirmed:false,legacyRevision:1,rows:[a,b,c,a]};const rows=stockSummaryRows(r,model);
 assert.equal(rows.length,3);assert.equal(rows[0].profit,-200);assert.equal(rows[0].returnPct,-20);assert.equal(rows[1].profit,200);assert.equal(rows[2].profit,null);assert.equal(stockSummaryRows({...r,registryConfirmed:false},model).length,0);assert.equal(stockSummaryRows({...r,ambiguous:true},model).length,0);assert.equal(stockSummaryRows({...r,positionConfirmed:true},model)[2].profit,-200);
 console.log('PASS stock reference summary isolation, duplicate prevention and unconfirmed values');
}

{
 const {closeReadinessSummary}=await import('../dashboard-unified-v17.mjs');
 const k={id:'KR:KOSDAQ:321370',symbol:'321370',market:'KR'},u={id:'US:NASDAQ:JEPQ',symbol:'JEPQ',market:'US'};
 const model={state:{catalog:{[k.id]:k,[u.id]:u},holdings:{a:{instrumentId:k.id},b:{instrumentId:k.id},c:{instrumentId:u.id}}}};
 const kr={byId:{[k.id]:{symbol:k.symbol,date:'20261214',close:100}}};
 const daily={schema:'us-private-daily-v17',cachedOnly:true,expectedDate:'20261211',bySymbol:{JEPQ:{symbol:'JEPQ',currency:'USD',date:'20261211',close:50,valuationSource:'Alpaca SIP raw daily'}}};
 const args={model,registryConfirmed:true,kr,daily,now:new Date('2026-12-15T05:30:00+09:00')};
 let rows=closeReadinessSummary(args);assert.equal(rows[0].count,1);assert.equal(rows[0].total,1);assert.equal(rows[0].ready,true);assert.equal(rows[1].expected,'20261211');assert.equal(rows[1].ready,false);assert.equal(rows[1].phase,'미국 정규장 진행 중');
 rows=closeReadinessSummary({...args,now:new Date('2026-12-15T06:40:00+09:00')});assert.equal(rows[1].expected,'20261214');assert.equal(rows[1].count,0);assert.equal(rows[1].ready,false);
 assert.equal(closeReadinessSummary({...args,registryConfirmed:false}).length,0);
 console.log('PASS read-only close readiness and winter pre-close labeling');
}


import {receiptHistoryRows,paintReceiptHistory} from '../dashboard-unified-v17.mjs';
{
 const kr=[{symbol:'kiwoom:reit',date:'2026-12-01',net:500,reinvest:0},{symbol:'toss:treit',date:'2026-12-10',net:900,reinvest:0},{symbol:'kiwoom:reit',date:'2026-12-11',net:600,reinvest:null},{symbol:'kiwoom:reit',date:'2026-02-30',net:100,reinvest:0}];
 const us=[{id:'cony',date:'2026-12-09',net:450,reinvest:0},{id:'v17:toss-us|us:us:jepq',date:'2026-12-08',net:100.25,reinvest:30}];
 const win={ISA_KR_DIVIDENDS:{ledger:()=>kr},ISA_US_KRW:{distributionStats:id=>({rows:us.filter(r=>r.id===id)})}};
 const rows=receiptHistoryRows(win,{market:'kr',id:'kiwoom:reit'});
 assert.deepEqual(rows.map(r=>r.net),[600,500]);
 assert.deepEqual(receiptHistoryRows(win,{market:'kr',id:'toss:treit'}).map(r=>r.net),[900]);
 assert.deepEqual(receiptHistoryRows(win,{market:'us',id:'cony'}).map(r=>r.net),[450]);
 assert.deepEqual(receiptHistoryRows(win,{market:'new',id:'toss-us|US:US:JEPQ'}).map(r=>r.net),[100.25]);
 assert.equal(receiptHistoryRows({}, {market:'kr',id:'kiwoom:reit'}),null);
 const node=tag=>({tag,textContent:'',children:[],style:{},append(...n){this.children.push(...n)},replaceChildren(){this.children=[]},setAttribute(){}});
 const host=node('section'),doc={createElement:node};
 paintReceiptHistory(doc,host,rows,{amount:2640});
 assert.deepEqual(host.children[1].children[0].children[1].children[0].children.map(n=>n.textContent),['2026-12-11','600원','미입력']);
 paintReceiptHistory(doc,host,[],{amount:2640});
 assert.equal(host.children[1].textContent,'누적액만 등록됨 · 날짜별 기록 없음');
 const src=read('dashboard-unified-v17.mjs');
 assert.ok(src.indexOf('id="v17-receipt-symbol"')<src.indexOf('id="v17-receipt-date"')&&src.indexOf('id="v17-receipt-date"')<src.indexOf('id="v17-receipt-save"')&&src.indexOf('id="v17-receipt-save"')<src.indexOf('id="v17-receipt-current"')&&src.indexOf('id="v17-receipt-current"')<src.indexOf('id="v17-receipt-history"')&&src.indexOf('id="v17-receipt-history"')<src.indexOf('id="v17-receipt-result"'));
 console.log('PASS inline receipt history, account isolation, legacy and new holdings, chronological rows and opening balance separation');
}


import {receiptBackupHistory,paintReceiptBackupHistory} from '../dashboard-unified-v17.mjs';
{
 const ledger='isa-us-distributions-krw-v1',row=(date,net,id='schd')=>({key:'r'+date,id,date,net,reinvest:0});
 const snapshot=rows=>JSON.stringify({data:{[ledger]:JSON.stringify(rows)}});
 const store=new Map([['isa-portfolio-sync-base-v1',snapshot([row('2026-12-01',200),row('2026-11-01',100)])],['isa-portfolio-sync-backup-v1',snapshot([row('2026-11-01',100),row('2026-10-01',50),row('2026-10-01',60),row('2026-11-02',300,'cony'),row('2027-01-01',99),row('2026-02-30',99)])]]);
 const win={localStorage:{getItem:k=>store.get(k)||null}};
 const before=JSON.stringify([...store]),now=new Date('2026-12-13T04:00:00Z');
 const rows=receiptBackupHistory(win,{market:'us',id:'schd'},[{date:'2026-12-01',net:200}],now);
 assert.deepEqual(rows.map(r=>r.net),[100,50,60]);
 assert.ok(rows.slice(1).every(r=>r.conflict));
 assert.equal(JSON.stringify([...store]),before);
 assert.deepEqual(receiptBackupHistory(win,{market:'kr',id:'kiwoom:reit'},[],now),[]);
 const node=tag=>({tag,textContent:'',children:[],style:{},append(...n){this.children.push(...n)}});
 const host=node('section');paintReceiptBackupHistory({createElement:node},host,rows);
 assert.match(host.children[1].textContent,/누적금에 추가하지 않음/);
 assert.match(host.children[2].textContent,/2026-11-01 · 100원/);
 console.log('PASS existing receipt backup view, account/date isolation, deduplication, conflict labels and no storage writes');
}


import {validateReceiptSource,readReceiptSource,importReceiptSource,paintReceiptSource} from '../dashboard-unified-v17.mjs';
{
 const source={v:1,months:{'us:schd':{'2026-09':123},'toss:treit':{'2026-11':456}},dates:{'us:cony':{'2026-11-30':789,'2026-12-04':100}}};
 const store=new Map(),win={location:{hash:'#receipt-reference='+encodeURIComponent(JSON.stringify(source)),pathname:'/',search:''},history:{replaceState(){win.location.hash='';}},localStorage:{getItem:k=>store.get(k)||null,setItem:(k,v)=>store.set(k,v)}};
 assert.match(importReceiptSource(win),/저장 완료/);
 assert.deepEqual(readReceiptSource(win),source);
 assert.equal(store.size,1);
 assert.equal(win.location.hash,'');
 assert.equal(validateReceiptSource({v:1,months:{'us:schd':{'2026-13':10}},dates:{}}),null);
 assert.equal(validateReceiptSource({v:1,months:{},dates:{'us:cony':{'2026-02-30':10}}}),null);
 const node=tag=>({tag,textContent:'',children:[],style:{},append(...n){this.children.push(...n)}});
 const doc={createElement:node},host=node('div');
 paintReceiptSource(doc,host,{market:'us',id:'cony'},source,[{date:'2026-12-04',net:100}],[]);
 assert.ok(host.children[0].children.some(n=>n.textContent.includes('2026-11-30')));
 assert.ok(!host.children[0].children.some(n=>n.textContent.includes('2026-12-04')));
 const monthHost=node('div');paintReceiptSource(doc,monthHost,{market:'us',id:'schd'},source);
 assert.ok(monthHost.children[0].children.some(n=>n.textContent==='2026-09 · 123원'));
 assert.ok(monthHost.children[0].children.some(n=>n.textContent.includes('실제 지급일 미확인')));
 assert.ok(!monthHost.children[0].children.some(n=>n.textContent.includes('456원')));
 win.location.hash='#receipt-reference='+encodeURIComponent(JSON.stringify({...source,months:{'us:schd':{'2026-09':999}}}));
 assert.match(importReceiptSource(win),/실패/);assert.deepEqual(readReceiptSource(win),source);
 console.log('PASS private reference import, account isolation, monthly precision, conflict protection and no ledger writes');
}


import {unifiedReceiptRows} from '../dashboard-unified-v17.mjs';
{
 const source={v:1,months:{'kiwoom:reit':{'2026-11':660,'2026-12':1980},'us:agnc':{'2026-12':100,'2026-11':90}},dates:{'us:cony':{'2026-11-30':250,'2026-12-04':300}}};
 const months=unifiedReceiptRows({market:'kr',id:'kiwoom:reit'},[],[],source);
 assert.deepEqual(months.map(r=>[r.date,r.net]),[['2026-12',1980],['2026-11',660]]);
 assert.ok(months.every(r=>r.month&&r.reinvest===null));
 const actual=[{date:'2026-12-04',net:300,reinvest:0}];
 const combined=unifiedReceiptRows({market:'us',id:'cony'},actual,[],source);
 assert.deepEqual(combined.map(r=>[r.date,r.net]),[['2026-12-04',300],['2026-11-30',250]]);
 assert.equal(combined[0].reinvest,0);
 assert.equal(combined[1].referenceLabel,'원본 확인');
 assert.equal(actual.length,1);
 const overlap=unifiedReceiptRows({market:'us',id:'agnc'},[{date:'2026-12-09',net:100,reinvest:null},{date:'2026-11-05',net:10,reinvest:null}],[],source);
 assert.equal(overlap.filter(r=>r.date==='2026-12').length,0);
 assert.equal(overlap.find(r=>r.date==='2026-11').overlap,true);
 const mismatch=unifiedReceiptRows({market:'us',id:'cony'},[{date:'2026-12-04',net:301,reinvest:0}],[],source);
 assert.ok(mismatch.some(r=>r.date==='2026-12-04'&&r.conflict));
 const backup=[{date:'2026-11-30',net:250,reinvest:null,source:'이전 백업'}];
 assert.equal(unifiedReceiptRows({market:'us',id:'cony'},actual,backup,source).length,2);
 assert.deepEqual(unifiedReceiptRows({market:'kr',id:'toss:treit'},[],[],source),[]);
 const node=tag=>({tag,textContent:'',children:[],style:{},append(...n){this.children.push(...n)},replaceChildren(){this.children=[]},setAttribute(){}});
 const host=node('section');paintReceiptHistory({createElement:node},host,months,{amount:2640});
 assert.equal(host.children[0].textContent,'날짜별 지급내역 · 0건 / 2개월');
 assert.equal(host.children.filter(n=>n.tag==='div').length,1);
 const src=read('dashboard-unified-v17.mjs');
 assert.ok(src.includes('paintReceiptHistory(doc,historyHost,unifiedReceiptRows('));
 assert.ok(!src.includes('paintReceiptSource(doc,historyHost,'));
 assert.ok(!src.includes('paintReceiptBackupHistory(doc,historyHost,'));
 console.log('PASS unified monthly and dated display, duplicate suppression, overlap warning and no ledger mutation');
}


{
 const src=read('us-signals.js'),html=read('index.html');
 const begin=src.indexOf('function displayDirection('),end=src.indexOf('function cardPriceBand(',begin);
 assert.ok(begin>=0&&end>begin);
 const band=new Function('valid','esc',src.slice(begin,end)+';return priceBand;')(n=>typeof n==='number'&&Number.isFinite(n)&&n>0,x=>x);
 const markup=band({price:69971,ma5:70204,ma20:71216,avg:70185,edges:[64095,67655,73353,74800],classify:p=>p<64095||p>=74800?'stop':p>=67655&&p<73353?'buy':'wait',date:'20261211'});
 const svg=markup.match(/<svg[^>]+>/)[0];
 assert.ok(svg.includes('width="100%"')&&svg.includes('height="144"')&&!svg.includes('viewBox'));
 const bars=[...markup.matchAll(/<rect x="([0-9.]+)%" y="[0-9.]+%" width="([0-9.]+)%"/g)];
 assert.equal(bars.length,5);
 assert.ok(Math.abs(bars.reduce((n,r)=>n+Number(r[2]),0)-98.125)<.001);
 assert.ok(markup.includes('67,655~73,352원')&&markup.includes('69,971원'));
 assert.match(html,/\.v17-price-band \.v17-responsive-price-svg\{width:100%;max-width:100%;height:105px/);
 assert.ok(html.includes('#v17-chart-hub .v17-price-band .v17-responsive-price-svg{height:144px}'));
 console.log('PASS responsive price band horizontal coordinates, fixed vertical dimensions and unchanged price ranges');
}


{
 const html=read('index.html');
 assert.ok(html.includes('#us-panel{width:100%;min-width:0;max-width:100%;padding:0;border:0;background:transparent;box-shadow:none}'));
 assert.ok(html.includes('#us-panel .us-cards{display:grid;width:100%;min-width:0;grid-template-columns:minmax(0,1fr);gap:10px'));
 assert.ok(html.includes('@media(min-width:561px){#us-panel .us-cards{grid-template-columns:repeat(2,minmax(0,1fr))}}'));
 assert.ok(html.includes('@media(max-width:560px){.funds{grid-template-columns:1fr}'));
 assert.ok(html.includes('main.v17-compact-cards #us-panel .us-card.us-list-row{padding:11px}'));
 assert.ok(html.includes('#us-panel .us-card .v17-price-band{width:100%;min-width:0;max-width:100%}'));
 assert.ok(html.includes('<section id="us-panel" class="panel">')&&html.includes('id="us-cards"'));
 assert.ok(html.includes('.v17-price-band .v17-responsive-price-svg{width:100%;max-width:100%;height:105px'));
 console.log('PASS US card grid outer-frame spacing, matching Korean responsive breakpoints, compact padding and unchanged graph height');
}


import {REMOVED_LIST_KEY,removedList,changeRemovedList,effectiveRemovedList} from '../registry-ui-preview.mjs';
import {removedCardSelectors} from '../dashboard-unified-v17.mjs';
{
 const store=new Map(),storage={getItem:k=>store.has(k)?store.get(k):null,setItem:(k,v)=>store.set(k,v)};
 const isa='kiwoom-isa|KR:KRX-ETF:329200',toss='toss-kr|KR:KRX-ETF:329200',us='toss-us|US:US:JEPQ',legacyUS='toss-us|US:US:SCHD';
 const oldLedger='isa-us-distributions-krw-v1';storage.setItem(oldLedger,'[{"key":"historical"}]');
 assert.throws(()=>changeRemovedList(storage,isa,true,2),/confirmed_zero_required/);
 assert.throws(()=>changeRemovedList(storage,isa,true,null),/confirmed_zero_required/);
 assert.throws(()=>changeRemovedList(storage,'invalid',true,0),/confirmed_zero_required/);
 changeRemovedList(storage,isa,true,0);changeRemovedList(storage,us,true,0);changeRemovedList(storage,legacyUS,true,0);
 assert.deepEqual([...removedList(storage)],[isa,us,legacyUS]);
 const result={registryConfirmed:true,legacyRevision:1,positionConfirmed:true,rows:[
 {id:isa,kind:'legacy',qty:0,cost:0,value:0},{id:toss,kind:'legacy',qty:0,cost:0,value:0},
 {id:us,kind:'new',qty:0,cost:0,value:0},{id:legacyUS,kind:'legacy',qty:1,cost:100,value:110}
 ]};
 assert.deepEqual([...effectiveRemovedList(result,storage)],[isa,us]);
 assert.deepEqual([...effectiveRemovedList({...result,positionConfirmed:false},storage)],[isa]);
 assert.deepEqual([...effectiveRemovedList({...result,legacyRevision:null},storage)],[us]);
 assert.equal(effectiveRemovedList({...result,registryConfirmed:false},storage).size,0);
 assert.equal(effectiveRemovedList({...result,ambiguous:true},storage).size,0);
 assert.ok(removedCardSelectors(new Set([isa])).some(s=>s.includes('data-id="reit"')));
 assert.ok(!removedCardSelectors(new Set([isa])).some(s=>s.includes('data-toss-div-card')));
 changeRemovedList(storage,isa,false,null);
 assert.ok(!removedList(storage).has(isa));assert.equal(storage.getItem(oldLedger),'[{"key":"historical"}]');
 assert.equal(store.size,2);assert.ok(store.has(REMOVED_LIST_KEY));
 const page=read('registry-preview-v17.html'),ui=read('registry-ui-page.mjs');
 assert.ok(page.includes('id="holding-remove-panel"')&&ui.includes('선택 종목 삭제')&&ui.includes('선택 종목 복원'));
 console.log('PASS reversible confirmed-zero list removal, account isolation, positive-balance guard, existing ledger preservation and restoration');
}


{
 const {completedKRHistoryPhase,receivedKRHistoryPhase,mergeVerifiedKRHistory,auditedKRChartSnapshot}=await import('../dashboard-unified-v17.mjs');
 const now=new Date('2026-12-16T16:27:00+09:00'),previous=completedKRHistoryPhase(now);
 assert.equal(previous.expected,'20261215');
 assert.equal(krHistorySessions(now,KR_REVIEWED_SCHEDULE_2026).confirmed,false);
 const symbols=['329200','0167B0','469070','0131V0','455030','278530'],ids=['reit','sol','robot','space','sofr','tr'];
 const rows={},old={},quotes={},byId={},basis={},items=[];
 for(const [i,symbol] of symbols.entries()){
  const history=previous.sessions.map((date,j)=>({code:symbol,date,open:9000,high:10200,low:8500,close:j===39?8800:9000,volume:100}));
  rows[symbol]=history;old[symbol]=history.slice(0,-1);basis[symbol]={qty:1,avgKRW:9500};
  quotes[symbol]={symbol,date:previous.expected,close:8800};byId['KR:KRX-ETF:'+symbol]=quotes[symbol];
  items.push({id:ids[i],code:symbol,ok:true,date:previous.expected,close:8800,bars:history});
 }
 // Include the 40th bar for the older date, so a stale Dec 14 replay would otherwise be available.
 const older=krHistorySessions(new Date('2026-12-14T18:00:00+09:00'),KR_REVIEWED_SCHEDULE_2026);
 for(const symbol of symbols)old[symbol]=older.sessions.map(date=>({code:symbol,date,open:9000,high:10200,low:8500,close:9000,volume:100}));
 const cache={schema:'kr-history-cache-v17',cachedOnly:true,bySymbol:old};
 const direct={officialConfirmed:true,source:'KRX OPEN API',latestExpected:previous.expected,fetchedAt:now.toISOString(),items};
 const merged=mergeVerifiedKRHistory(cache,direct,{byId},now);
 assert.equal(merged.bySymbol['0167B0'].at(-1).date,'20261215');
 assert.equal(cache.bySymbol['0167B0'].at(-1).date,'20261214');
 assert.equal(mergeVerifiedKRHistory(cache,{...direct,latestExpected:'20261216'},{byId},now),cache);
 const make=h=>{
  const current=dashboardKRPlan({now,history:h,quotes,basis,settings:rules,settingsConfirmed:true,signalOnly:true}).plan;
  return buildKRCardSignals({current,expected:current.phase.expected,now,history:h,quotes,basis,config:{settings:rules},confirmed:true,officialHistory:true,requireMatchingDate:true});
 };
 const blocked=make(old);
 for(const row of Object.values(blocked.rows)){assert.equal(row.type,'wait');assert.equal(row.prior,null);assert.equal(row.band,null);assert.equal(row.dateMismatch,true);}
 assert.match(blocked.rows.sol.reason,/20261215 종가 확보/);
 const repaired=make(merged.bySymbol);
 assert.equal(repaired.rows.sol.prior?.date,'20261215');
 assert.equal(repaired.rows.sol.band?.date,'20261215');
 assert.equal(repaired.rows.sol.band?.price,8800);
 const audited=auditedKRChartSnapshot(merged,{byId},(id,code,bars)=>({id,code,ok:true,date:bars.at(-1).date,close:bars.at(-1).close}),now);
 assert.equal(audited.expectedDate,'20261215');assert.equal(audited.items.length,6);
 assert.equal(completedKRHistoryPhase(new Date('2026-12-16T16:31:00+09:00')).expected,'20261216');
 // After 16:30, today's collection is due but yesterday's received close
 // remains the decision basis until a new independently confirmed close arrives.
 const evening=new Date('2026-12-16T17:30:00+09:00');
 assert.equal(receivedKRHistoryPhase('20261215',evening)?.expected,'20261215');
 assert.equal(receivedKRHistoryPhase('20261214',evening),null);
 assert.equal(receivedKRHistoryPhase('20261216',now),null);
 const afterGate=mergeVerifiedKRHistory(cache,direct,{byId},evening);
 assert.equal(afterGate.bySymbol['0167B0'].at(-1).date,'20261215');
 const lateDirect={...direct,latestExpected:'20261216'};
 assert.equal(mergeVerifiedKRHistory(cache,lateDirect,{byId},evening).bySymbol['0167B0'].at(-1).date,'20261215');
 const opts={now:evening,history:afterGate.bySymbol,quotes,basis,settings:rules,settingsConfirmed:true,signalOnly:true};
 const eveningCards=(h,q)=>{
  const current=dashboardKRPlan({...opts,history:h,quotes:q}).plan;
  return buildKRCardSignals({current,expected:current.phase.expected,now:evening,history:h,quotes:q,basis,config:{settings:rules},confirmed:true,officialHistory:true,requireMatchingDate:true});
 };
 const yesterday=eveningCards(afterGate.bySymbol,quotes);
 assert.ok(Object.values(yesterday.rows).every(r=>r.prior?.date==='20261215'&&r.band?.date==='20261215'&&r.band.price===8800));
 const todayQuotes=Object.fromEntries(symbols.map(symbol=>[symbol,{symbol,date:'20261216',close:8900}]));
 assert.ok(Object.values(eveningCards(afterGate.bySymbol,todayQuotes).rows).every(r=>r.type==='wait'&&!r.band&&!r.prior));
 const todayHistory=Object.fromEntries(symbols.map(symbol=>[symbol,[...afterGate.bySymbol[symbol],{...afterGate.bySymbol[symbol].at(-1),date:'20261216',close:8900}]]));
 const todayCards=eveningCards(todayHistory,todayQuotes);
 assert.ok(Object.values(todayCards.rows).every(r=>!r.prior&&r.band?.date==='20261216'&&r.band.price===8900));
 console.log('PASS received previous close remains eligible after close gate; automatic promotion only on exact new verified bar');
 assert.ok(read('dashboard-unified-v17.mjs').includes('requireMatchingDate:true'));
 console.log('PASS Dec 16 16:27 close-date alignment: prior-session repair, stale signal blocking, exact 15th quote and chart promotion, existing close gate preserved');
}

{
 const {krDisplayedBasisStatus}=await import('../dashboard-unified-v17.mjs');
 const ids=['reit','sol','robot','space','sofr','tr'];
 const rows=Object.fromEntries(ids.map(id=>[id,{type:'wait',band:{date:'20261215'}}]));
 assert.equal(krDisplayedBasisStatus({rows}),'그래프·투자판단 검증 기준 · 20261215 6/6종목');
 const mixed={...rows,robot:{type:'wait',dateMismatch:true,band:{date:'20261215'}},sol:{type:'buy',band:{date:'20261216'}}};
 assert.equal(krDisplayedBasisStatus({rows:mixed}),'그래프·투자판단 검증 기준 · 20261216 1/6종목 · 20261215 4/6종목 · 나머지 1종목 검증 대기');
 assert.match(krDisplayedBasisStatus(null),/확정 자료 검증 대기/);
 assert.ok(read('dashboard-unified-v17.mjs').includes("addHistoryLine('수집 목표 · '+dates.join(' · '))"));
 console.log('PASS separate collection target and verified card basis; mixed dates and blocked cards shown accurately');
}


{
 const {closeReadinessSummary}=await import('../dashboard-unified-v17.mjs');
 const instruments=['SCHD','AGNC','JEPQ','NEW'].map(symbol=>({id:'US:'+symbol,symbol,market:'US'}));
 const model={state:{catalog:Object.fromEntries(instruments.map(i=>[i.id,i])),holdings:Object.fromEntries(instruments.map(i=>[i.id,{instrumentId:i.id}]))}};
 const q=(symbol,date='20261224')=>({symbol,currency:'USD',date,close:50,source:'Alpaca SIP raw daily'});
 const daily={schema:'us-private-daily-v17',cachedOnly:true,expectedDate:'20261224',bySymbol:{JEPQ:q('JEPQ','20261223'),NEW:q('NEW')}};
 const referenceDaily={expectedDate:'20261224',bySymbol:{SCHD:q('SCHD'),AGNC:q('AGNC')}};
 const args={model,registryConfirmed:true,daily,referenceDaily,now:new Date('2026-12-25T11:29:00+09:00')};
 const row=closeReadinessSummary(args)[0];
 assert.equal(row.count,1);assert.equal(row.total,4);assert.equal(row.referenceCount,3);assert.equal(row.ready,false);
 assert.equal(closeReadinessSummary({...args,referenceDaily:{...referenceDaily,expectedDate:'20261223'}})[0].referenceCount,1);
 assert.equal(closeReadinessSummary({...args,referenceDaily:{...referenceDaily,bySymbol:{SCHD:{...q('SCHD'),close:-1},AGNC:q('AGNC','20261223')}}})[0].referenceCount,1);
 console.log('PASS Christmas US official readiness versus merged valuation coverage');
}

{
 const {closeReadinessSummary}=await import('../dashboard-unified-v17.mjs');
 const instruments=[{id:'KR:NEW',symbol:'123456',market:'KR'},...['SCHD','JEPQ','NEW','ARCHIVED'].map(symbol=>({id:'US:'+symbol,symbol,market:'US'}))];
 const catalog=Object.fromEntries(instruments.map(i=>[i.id,i]));
 const holdings={a:{instrumentId:'KR:NEW'},b:{instrumentId:'US:SCHD'},c:{instrumentId:'US:SCHD'},d:{instrumentId:'US:JEPQ'},e:{instrumentId:'US:NEW'},f:{instrumentId:'US:ARCHIVED',archived:true}};
 const q=(symbol,date='20261224')=>({symbol,currency:'USD',date,close:50,source:'Alpaca SIP raw daily'});
 const daily={schema:'us-private-daily-v17',cachedOnly:true,expectedDate:'20261224',bySymbol:{SCHD:q('SCHD'),JEPQ:q('JEPQ','20261223'),ARCHIVED:q('ARCHIVED')}};
 const args={model:{state:{catalog,holdings}},registryConfirmed:true,kr:{byId:{'KR:NEW':{symbol:'123456',date:'20261224',close:1000}}},daily,now:new Date('2026-12-26T12:00:00+09:00')};
 const [kr,us]=closeReadinessSummary(args);
 assert.equal(kr.total,1);assert.equal(kr.count,1);
 assert.equal(us.total,3);assert.equal(us.count,1);assert.equal(us.ready,false);
 const complete=closeReadinessSummary({...args,daily:{...daily,bySymbol:{SCHD:q('SCHD'),JEPQ:q('JEPQ'),NEW:q('NEW')}}})[1];
 assert.equal(complete.count,3);assert.equal(complete.total,3);assert.equal(complete.ready,true);
 assert.deepEqual(closeReadinessSummary({...args,registryConfirmed:false}),[]);
 console.log('PASS dynamic readiness: new KR/US, duplicate holdings, archived exclusion, stale and missing close, recovery and unconfirmed registry');
}

{
 const {resolveAnalysisProfile}=await import('../dashboard-unified-v17.mjs');
 const us=symbol=>resolveAnalysisProfile({account:'toss-us',market:'US',venue:'US',symbol});
 const kr=(account,symbol,venue='KRX-ETF')=>resolveAnalysisProfile({account,market:'KR',venue,symbol});
 assert.equal(us('SCHD').profile.id,us('SPYM').profile.id);
 assert.equal(us('AGNC').profile.id,'us-mortgage-reit');
 assert.equal(us('CONY').profile.replay,'paused');
 assert.equal(us('SPCX').profile.route,'reference');
 assert.equal(us('JEPQ').profile.route,'jepq');
 assert.equal(us('JEPQ').profile.replay,'not-supported');
 assert.equal(us('TEST').profile.route,'wait');
 for(const symbol of ['constructor','__proto__','schd',' SCHD',''])assert.equal(us(symbol).profile.route,'wait');
 assert.ok(Object.isFrozen(us('SCHD').profile));
 assert.equal(kr('kiwoom-isa','329200').profile.id,'kr-linked-reit');
 assert.equal(kr('kiwoom-isa','0167B0').profile.id,'kr-sol-technical');
 assert.equal(kr('kiwoom-isa','469070').profile.id,'kr-growth-technical');
 assert.equal(kr('kiwoom-isa','0131V0').profile.id,'kr-growth-technical');
 assert.equal(kr('kiwoom-isa','455030').profile.id,'kr-scheduled-sofr');
 assert.equal(kr('kiwoom-isa','278530').profile.id,'kr-target-tr');
 assert.equal(kr('kiwoom-isa','123456').profile.route,'wait');
 assert.equal(kr('kiwoom-isa','329200','KOSPI').profile.route,'wait');
 assert.equal(kr('toss-kr','329200').profile.route,'kr-review');
 assert.equal(kr('toss-kr','123456','KOSPI').accountPolicy,'confirmed-basis-review-only');
 assert.notEqual(kr('toss-kr','329200').accountPolicy,kr('kiwoom-isa','329200').accountPolicy);
 assert.equal(resolveAnalysisProfile({account:'kiwoom-isa',market:'US',venue:'US',symbol:'JEPQ'}).profile.route,'wait');
 assert.equal(resolveAnalysisProfile({account:'other',market:'US',venue:'US',symbol:'SCHD'}).accountPolicy,null);
 const at=new Date('2026-12-02T14:00:00Z'),fx={rate:1400,date:'20261202',observedAt:'2026-12-02T08:00:00Z',source:'reference'};
 let calls=[];
 const input={q:{date:'20261201',close:100},audit:{ok:true},basis:{qty:1,avgKRW:150000},config:{caps:{schd:200000,agnc:210000,spym:220000}},fx,now:at,engine:{evaluate(id,s,cap){calls.push([id,cap,s.qty,s.avg]);return {type:'sell',title:'매도 검토'};}}};
 for(const symbol of ['SCHD','AGNC','SPYM'])assert.deepEqual(savedUSScenario({...input,symbol}),{type:'sell',reason:'매도 검토',evaluated:true});
 assert.deepEqual(calls,[['schd',200000,1,150000],['agnc',210000,1,150000],['spym',220000,1,150000]]);
 for(const symbol of ['JEPQ','TEST','SPCX','CONY'])assert.equal(savedUSScenario({...input,symbol}).evaluated,false);
 assert.equal(calls.length,3);
 console.log('PASS strategy profiles: identity, account separation, US replay routing, unknown WAIT, no policy transfer');
}

{
 const {evaluateAnalysisShadow,replaySavedBars,jepqSavedDirection}=await import('../dashboard-unified-v17.mjs');
 const at=new Date('2026-12-12T06:00:00Z'),phase=krHistorySessions(at,KR_REVIEWED_SCHEDULE_2026),expected=closeContext(at).expected;
 let m=initialPreview();
 const add=(account,symbol,venue)=>{const r=previewAdd(m,{account,symbol,venue,name:symbol});m=r.model;return r.id;};
 const jepq=add('toss-us','JEPQ'),unknown=add('toss-us','NEWT'),unknownISA=add('kiwoom-isa','123456','KOSPI'),newKR=add('toss-kr','123456','KOSPI'),archived=add('toss-us','ARCH');
 m.state.holdings[archived].archived=true;
 const basis=Object.fromEntries(Object.values(m.state.holdings).filter(h=>!m.added.includes(h.id)).map(h=>[h.id,{qty:1,avgKRW:9500}]));
 basis['toss-kr|KR:KRX-ETF:329200']={qty:1,avgKRW:8000};
 const synced={revision:3,basis},newBasis={[jepq]:{qty:.1,avgKRW:150000},[unknown]:{qty:0},[unknownISA]:{qty:0},[newKR]:{qty:1,avgKRW:8000}};
 // Synthetic official close-shaped data, not actual market values.
 const kr={byId:{}},history={schema:'kr-history-cache-v17',cachedOnly:true,bySymbol:{}};
 for(const symbol of ['329200','0167B0','469070','0131V0','455030','278530']){
  const id='KR:KRX-ETF:'+symbol;
  history.bySymbol[symbol]=phase.sessions.map((date,j)=>({code:symbol,date,open:9000,high:10200,low:8500,close:j===39?8800:9000,volume:100}));
  kr.byId[id]={id,symbol,venue:'KRX-ETF',currency:'KRW',date:phase.expected,close:8800};
 }
 kr.byId['KR:KOSPI:123456']={id:'KR:KOSPI:123456',symbol:'123456',venue:'KOSPI',currency:'KRW',date:phase.expected,close:8800};
 const dates=[];
 for(let d=new Date(expected.slice(0,4)+'-'+expected.slice(4,6)+'-'+expected.slice(6)+'T00:00:00Z');dates.length<40;d.setUTCDate(d.getUTCDate()-1)){const k=d.toISOString().slice(0,10).replaceAll('-','');if(tradingDate(k))dates.unshift(k);}
 const bars=dates.map((date,j)=>({date,open:100-j*.1,high:102,low:90,close:100-j*.1,volume:100}));
 const daily={schema:'us-private-daily-v17',cachedOnly:true,expectedDate:expected,bySymbol:{}};
 for(const symbol of ['SCHD','AGNC','SPYM','JEPQ','NEWT']){
  const metrics=replaySavedBars({rows:bars,market:'US',symbol,expected})[0].metrics;
  daily.bySymbol[symbol]={symbol,date:expected,expectedDate:expected,barCount:40,currency:'USD',close:bars.at(-1).close,bars,source:'Alpaca SIP split daily',valuationSource:'Alpaca SIP raw daily',status:'ready',analysisVersion:3,low20:metrics.low20,high20:metrics.high20,ma5:metrics.ma5,ma20:metrics.ma20,trend:metrics};
 }
 const calls=[],engine={session:()=>({calendarKnown:true,open:false,expected}),evaluate(id,source,cap){
  calls.push([id,source.session.expected,cap]);assert.equal(source.x.date,expected);assert.equal(source.qty,1);
  // Even a mutating adapter cannot change the supplied packet.
  source.x.bars[0].close=1;
  return {type:id==='agnc'?'sell':'buy',title:'fixture '+id,qty:999,amountKRW:999};
 }};
 const settings={...rules,capMode:'manual',robotCap:10000,spaceCap:10000,solCap:10000};
 const input={model:m,registryConfirmed:true,legacy:synced,records:newBasis,positionConfirmed:true,kr,history,daily,krConfig:{revision:3,settings,signalOnly:true},usConfig:{revision:3,caps:{schd:200000,agnc:210000,spym:220000}},fx:{rate:1400,date:'20261212',observedAt:'2026-12-12T01:00:00Z',source:'fixture',manual:false},engine,now:at};
 const before=JSON.stringify(input),r=evaluateAnalysisShadow(input),byId=Object.fromEntries(r.rows.map(row=>[row.id,row]));
 const {evaluateFreeShadow}=await import('../research/free-shadow-adapter.mjs');
 const directCalls=calls.slice();
 calls.length=0;
 assert.deepEqual(evaluateFreeShadow({rightsConfirmed:true,verifiedData:true,analysis:input}),r);
 assert.deepEqual(calls,directCalls);
 assert.equal(JSON.stringify(input),before);
 console.log('PASS free shadow parity on existing multi-instrument synthetic fixture');
 // GA-07G32: reuse the same synthetic multi-instrument fixture for the owner-specific rights bridge.
 // A fixture record is not provider permission and never enables production rights.
 const {evaluateOwnerFreeShadow}=await import('../research/owner-free-shadow.mjs');
 const syntheticRights={provider:'synthetic-fixture',scope:'personal-analysis',allowed:true,reviewed:true,evidenceRef:'synthetic-only',validFrom:'2026-12-01T00:00:00Z',validUntil:'2027-01-01T00:00:00Z'};
 const ownerInput={scope:'owner-private',providers:['synthetic-fixture'],rightsRecords:[syntheticRights],verifiedData:true,analysis:input};
 calls.length=0;
 assert.deepEqual(evaluateOwnerFreeShadow(ownerInput),r);
 assert.deepEqual(calls,directCalls);
 assert.equal(JSON.stringify(input),before);
 for(const patch of [{rightsRecords:[]},{scope:'public'},{verifiedData:false},{rightsRecords:[{...syntheticRights,validUntil:'2026-12-11T00:00:00Z'}]}]){
  calls.length=0;
  const blocked=evaluateOwnerFreeShadow({...ownerInput,...patch});
  assert.equal(blocked.status,'blocked');
  assert.deepEqual(blocked.rows,[]);
  assert.equal(calls.length,0);
  assert.equal(JSON.stringify(input),before);
 }
 calls.push(...directCalls);
 console.log('PASS owner rights bridge: synthetic normal-data parity, blocked inputs never call engine, no mutation');
 const row=(account,symbol,venue=account==='toss-us'?'US':'KRX-ETF')=>byId[account+'|'+(account==='toss-us'?'US':'KR')+':'+venue+':'+symbol];
 assert.equal(r.schema,'ieum-analysis-shadow-v1');assert.equal(r.mode,'shadow');assert.equal(r.status,'evaluated');
 assert.equal(r.rows.length,Object.keys(m.state.holdings).length-1);assert.equal(byId[archived],undefined);
 assert.ok(r.rows.every(x=>x.reviewOnly&&!Object.hasOwn(x,'qty')&&!Object.hasOwn(x,'amountKRW')));
 assert.equal(row('toss-us','JEPQ').type,jepqSavedDirection({daily,basis:newBasis[jepq],confirmed:true,now:at}).type);
 assert.equal(row('toss-us','JEPQ').date,expected);assert.equal(row('toss-us','JEPQ').evidenceState,'verified');
 assert.equal(row('toss-us','SCHD').type,'buy');assert.equal(row('toss-us','AGNC').type,'sell');assert.equal(row('toss-us','SPYM').type,'buy');
 assert.deepEqual(calls.map(x=>x[0]).sort(),['agnc','schd','spym']);assert.equal(calls.find(x=>x[0]==='schd')[2],200000);
 assert.equal(row('toss-us','CONY').type,'stop');assert.equal(row('toss-us','CONY').evaluated,false);
 assert.equal(row('toss-us','SPCX').type,'wait');assert.equal(byId[unknown].evaluated,false);assert.equal(byId[unknownISA].type,'wait');
 assert.equal(row('kiwoom-isa','329200').type,'buy');assert.equal(row('kiwoom-isa','0167B0').type,'buy');
 assert.equal(row('toss-kr','329200').type,'sell');assert.equal(row('toss-kr','329200').evidenceKind,'close');
 assert.equal(byId[newKR].type,'sell');assert.equal(byId[newKR].evidenceKind,'close');assert.equal(history.bySymbol['123456'],undefined);
 assert.equal(JSON.stringify(input),before);
 console.log('PASS shadow integration: all routes, independent accounts, review-only sell, no quantities, no mutation');
 const run=patch=>Object.fromEntries(evaluateAnalysisShadow({...input,...patch}).rows.map(x=>[x.id,x]));
 const usId=symbol=>'toss-us|US:US:'+symbol,isaId=symbol=>'kiwoom-isa|KR:KRX-ETF:'+symbol;
 const missingRobot={...history,bySymbol:{...history.bySymbol,'469070':history.bySymbol['469070'].slice(1)}};
 let x=run({history:missingRobot});
 assert.equal(x[isaId('469070')].type,'wait');assert.equal(x[isaId('329200')].type,'wait');assert.equal(x[isaId('0167B0')].type,'buy');
 assert.equal(x[usId('SCHD')].type,'buy');
 const bad={...daily,bySymbol:{...daily.bySymbol,JEPQ:{...daily.bySymbol.JEPQ,trend:{...daily.bySymbol.JEPQ.trend,ma20:1}}}};
 x=run({daily:bad});assert.equal(x[jepq].type,'wait');assert.equal(x[jepq].evidenceState,'unavailable');assert.equal(x[usId('SCHD')].type,'buy');
 assert.equal(run({daily:{...daily,cachedOnly:false}})[usId('SCHD')].type,'wait');
 assert.equal(run({positionConfirmed:false})[jepq].evaluated,false);
 assert.equal(run({positionConfirmed:false})[newKR].evaluated,false);
 assert.equal(run({legacy:null})[usId('SCHD')].evaluated,false);
 assert.equal(run({legacy:null})[usId('CONY')].type,'stop');
 assert.equal(run({krConfig:{...input.krConfig,revision:4}})[isaId('0167B0')].type,'wait');
 assert.equal(run({usConfig:{...input.usConfig,revision:4}})[usId('SCHD')].type,'wait');
 assert.equal(run({usConfig:{...input.usConfig,caps:{schd:-1}}})[usId('SCHD')].type,'wait');
 assert.equal(run({fx:{...input.fx,manual:true}})[usId('SCHD')].type,'wait');
 assert.equal(run({fx:{...input.fx,observedAt:'2026-12-13T00:00:00Z'}})[usId('SCHD')].type,'wait');
 assert.equal(run({engine:{...engine,session:()=>({calendarKnown:true,open:true,expected})}})[usId('SCHD')].evaluated,false);
 assert.equal(run({engine:{...engine,session:()=>({calendarKnown:true,open:false,expected:'20261210'})}})[usId('SCHD')].evaluated,false);
 assert.equal(run({engine:{...engine,evaluate(){throw Error('adapter');}}})[usId('SCHD')].type,'wait');
 assert.equal(run({kr:{...kr,byId:{...kr.byId,'KR:KRX-ETF:329200':{...kr.byId['KR:KRX-ETF:329200'],venue:'KOSPI'}}}})[isaId('329200')].type,'wait');
 assert.equal(run({now:new Date('2026-12-11T02:00:00Z')})[isaId('0167B0')].type,'wait');
 const noReg=evaluateAnalysisShadow({...input,registryConfirmed:false});assert.equal(noReg.status,'blocked');assert.deepEqual(noReg.rows,[]);
 const duplicate=structuredClone(m);const duplicateId='KR:KOSPI:329200',duplicateHoldingId='kiwoom-isa|'+duplicateId;
 duplicate.state.catalog[duplicateId]={...m.state.catalog['KR:KRX-ETF:329200'],id:duplicateId,venue:'KOSPI'};
 duplicate.state.holdings[duplicateHoldingId]={id:duplicateHoldingId,account:'kiwoom-isa',instrumentId:duplicateId,archived:false};duplicate.added.push(duplicateHoldingId);
 assert.equal(evaluateAnalysisShadow({...input,model:duplicate}).reason,'registry_ambiguous');
 const forged=structuredClone(m);forged.state.holdings[jepq].account='kiwoom-isa';
 assert.equal(evaluateAnalysisShadow({...input,model:forged}).reason,'registry_identity');
 assert.equal(evaluateAnalysisShadow({...input,now:new Date(NaN)}).reason,'invalid_clock');
 assert.equal(JSON.stringify(input),before);
 console.log('PASS shadow safety: missing linked evidence, wrong identity, stale revision and data, open market, archive, exception isolation');

 // Stage 9: invoke the unmodified browser US engine in a read-only sandbox.
 // Fixed synthetic trading clock, no credential, storage write, DOM mount, or request.
 const vm=await import('node:vm');
 class FixedDate extends Date {
  constructor(...args){super(...(args.length?args:[+at]));}
  static now(){return +at;}
 }
 const denied=()=>{throw Error('parity fixture must not write, mount or fetch');};
 const sandbox={Date:FixedDate,window:{},document:{documentElement:{dataset:{v17Readonly:'true'}},getElementById:denied},localStorage:{getItem:()=>null,setItem:denied,removeItem:denied},fetch:denied};
 vm.runInNewContext(read('us-signals.js'),sandbox,{filename:'us-signals.js',timeout:2000});
 const oldUS=sandbox.window.ISA_US_SIGNAL;
 assert.equal(typeof oldUS.evaluate,'function');
 assert.equal(oldUS.session(at).expected,expected);assert.equal(oldUS.session(at).open,false);
 const {auditedUSCardSnapshot,dashboardKRPlan,buildKRCardSignals}=await import('../dashboard-unified-v17.mjs');
 const scenarios=[
  {name:'healthy rise',series:j=>90+j*.25,cap:null,avg:200000},
  {name:'range low',series:j=>j===39?94:100,cap:null,avg:200000},
  {name:'cap exceeded',series:j=>90+j*.25,cap:100000,avg:200000},
  {name:'range high',series:j=>j===39?115:100,cap:null,avg:100000},
  {name:'weak trend',series:j=>110-j*.7,cap:null,avg:200000},
  {name:'dead cross profit',series:j=>j===39?85:100+j*.05,cap:null,avg:100000},
  {name:'high-volume weakness',series:j=>110-j*.2,cap:null,avg:200000,volume:250},
  {name:'invalid cap',series:j=>90+j*.25,cap:-1,avg:200000},
  {name:'no holding',series:j=>90+j*.25,cap:null,avg:null,qty:0}
 ];
 const counts={buy:0,wait:0,stop:0,sell:0};
 let usCount=0,jepqCount=0;
 for(const scene of scenarios){
  const packet={...daily,bySymbol:{...daily.bySymbol}};
  const sceneBasis={...synced.basis},caps={};
  for(const symbol of ['SCHD','AGNC','SPYM','JEPQ']){
   const bb=dates.map((date,j)=>{const close=scene.series(j);return {date,open:close,high:close+1,low:close-1,close,volume:j===39?(scene.volume??100):100};});
   const metrics=replaySavedBars({rows:bb,market:'US',symbol,expected})[0].metrics;
   packet.bySymbol[symbol]={...daily.bySymbol[symbol],bars:bb,close:bb.at(-1).close,trend:metrics,low20:metrics.low20,high20:metrics.high20,ma5:metrics.ma5,ma20:metrics.ma20};
   if(symbol!=='JEPQ'){
    const id=symbol.toLowerCase();
    sceneBasis[usId(symbol)]={qty:scene.qty??1,avgKRW:scene.avg};
    if(scene.cap!==null)caps[id]=scene.cap;
   }
  }
  const shadowInput={...input,daily:packet,legacy:{...synced,basis:sceneBasis},usConfig:{revision:3,caps},engine:oldUS};
  const frozen=JSON.stringify(shadowInput);
  const shadow=Object.fromEntries(evaluateAnalysisShadow(shadowInput).rows.map(x=>[x.id,x]));
  // Independently drive the pre-existing audited legacy card packet and evaluate.
  const existing=auditedUSCardSnapshot(packet,at);
  for(const symbol of ['SCHD','AGNC','SPYM']){
   const id=symbol.toLowerCase(),q=existing.items.find(x=>x.ticker===symbol),b=sceneBasis[usId(symbol)];
   assert.ok(q,scene.name+' '+symbol+' existing audit');
   const assessed=oldUS.evaluate(id,{x:q,usdClose:q.close,usdPrice:q.close,krw:{amount:q.close*input.fx.rate,source:input.fx.source,manual:false},session:oldUS.session(at),qty:b.qty,avg:b.qty===0?null:b.avgKRW,priceKind:'usd-close'},scene.cap);
   const v=shadow[usId(symbol)];
   assert.equal(v.type,assessed.type,scene.name+' '+symbol+' type');
   // Shadow cap pre-validation is intentionally earlier than the legacy engine.
   if(scene.name==='invalid cap'){
    assert.equal(v.reason,'현재 상한 설정 오류');assert.equal(v.evaluated,false);
    assert.equal(assessed.title,'상한 설정 확인');
   }else{
    assert.equal(v.reason,assessed.title,scene.name+' '+symbol+' title');
    assert.equal(v.evaluated,true);
    assert.equal(v.date,assessed.sourceDate,scene.name+' '+symbol+' source date');
    assert.ok(assessed.reason,'legacy detailed reason exists; not yet carried by shadow');
   }
   assert.equal(v.reviewOnly,true);assert.equal(v.date,expected);
   assert.ok(!Object.hasOwn(v,'qty')&&!Object.hasOwn(v,'amountKRW'));
   counts[v.type]++;usCount++;
  }
  const directJ=jepqSavedDirection({daily:packet,basis:newBasis[jepq],confirmed:true,now:at});
  const j=shadow[jepq];
  assert.deepEqual([j.type,j.reason,j.date],[directJ.type,directJ.reason,directJ.date],scene.name+' JEPQ parity');
  jepqCount++;
  assert.equal(JSON.stringify(shadowInput),frozen);
 }
 assert.equal(usCount,27);assert.equal(jepqCount,9);
 for(const type of ['buy','stop','wait','sell'])assert.ok(counts[type]>0,'missing actual legacy '+type+' case');
 console.log('PASS stage9 actual US engine 27 + JEPQ 9 same-input comparisons (synthetic): '+JSON.stringify(counts));
 const krAliases={reit:'329200',sol:'0167B0',robot:'469070',space:'0131V0',sofr:'455030',tr:'278530'};
 const {krDecision}=await import('../kr-decision-v17.mjs');
 const {resolveKRCalendar,confirmKRCloseDate}=await import('../kr-calendar-v17.mjs');
 let isaCount=0,tossCount=0;
 for(const capMode of ['manual','ma','both']){
  for(const last of [8800,9600,10500]){
   const hp={...history,bySymbol:{}},kp={byId:{...kr.byId}},q={},b={};
   for(const symbol of Object.values(krAliases)){
    hp.bySymbol[symbol]=history.bySymbol[symbol].map((r,j)=>j===39?{...r,close:last,high:Math.max(r.high,last)}:{...r});
    const id='KR:KRX-ETF:'+symbol;
    kp.byId[id]={...kr.byId[id],close:last};q[symbol]={symbol,date:phase.expected,close:last};
    b[symbol]=basis[isaId(symbol)];
   }
   const settingsCase={...settings,capMode};
   const old=dashboardKRPlan({now:at,history:hp.bySymbol,quotes:q,basis:b,settings:settingsCase,settingsConfirmed:true,signalOnly:true}).plan;
   const cards=buildKRCardSignals({current:old,expected:phase.expected,now:at,history:hp.bySymbol,quotes:q,basis:b,config:{settings:settingsCase},confirmed:true,officialHistory:true,requireMatchingDate:true});
   const newRows=run({kr:kp,history:hp,krConfig:{revision:3,settings:settingsCase,signalOnly:true},engine:oldUS});
   for(const [id,symbol] of Object.entries(krAliases)){
    const v=newRows[isaId(symbol)];
    assert.deepEqual([v.type,v.reason,v.date],[old.rows[id].type,old.rows[id].reason,phase.expected],capMode+' '+last+' '+id);
    assert.deepEqual([v.type,v.reason],[cards.rows[id].type,cards.rows[id].reason],capMode+' '+last+' '+id+' card');
    assert.equal(v.evaluated,true);isaCount++;
    const tId='toss-kr|KR:KRX-ETF:'+symbol,t=newRows[tId];
    if(!t)continue;
    const calendar=resolveKRCalendar(at,KR_REVIEWED_SCHEDULE_2026),quote=kp.byId['KR:KRX-ETF:'+symbol];
    const prior=krDecision({account:'toss-kr',symbol,quote,basis:basis[tId],expected:calendar.expected,confirmed:confirmKRCloseDate(calendar,quote,symbol),calendarConfirmed:calendar.confirmed});
    assert.deepEqual([t.type,t.reason,t.date],[prior.label==='매도 검토'?'sell':'wait',prior.reason,phase.expected]);
    tossCount++;
   }
  }
 }
 assert.equal(isaCount,54);assert.ok(tossCount>0);
 console.log('PASS stage9 domestic existing ISA plan/cards '+isaCount+' and Toss recovery '+tossCount+' same-input comparisons (synthetic)');
 // Record intended stricter checks, not formula differences or reclassified signals.
 const actual=run({engine:oldUS});
 assert.equal(actual[usId('CONY')].evaluated,false);
 assert.equal(actual[usId('SPCX')].evaluated,false);
 assert.equal(actual[usId('CONY')].type,'stop');
 assert.equal(actual[usId('SPCX')].type,'wait');
 // They are existing policy/reference results, NOT verified technical conclusions.
 const splitBad=structuredClone(daily);splitBad.bySymbol.SCHD.trend.ma20=1;
 assert.equal(run({engine:oldUS,daily:splitBad})[usId('SCHD')].evidenceState,'unavailable');
 assert.equal(run({engine:oldUS,usConfig:{...input.usConfig,revision:4}})[usId('SCHD')].evaluated,false);
 assert.equal(run({engine:oldUS,fx:{...input.fx,manual:true}})[usId('SCHD')].evaluated,false);
 assert.equal(run({engine:oldUS,now:new Date('2026-12-11T16:00:00Z')})[usId('SCHD')].evaluated,false);
 console.log('PASS stage9 intentional safety differences, CONY policy/SPCX reference baseline (new technical signals still pending)');
}

import {krUnifiedAdvice,krSummaryCardView} from '../dashboard-unified-v17.mjs';
{
 // The verified V17 badge has precedence over an independent plan row,
 // including when the current trade day is a WAIT or older data are quarantined.
 const stalePlan={type:'buy',qty:2,reason:'old completed session buy'};
 for(const [label,historical] of [['보류',false],['보류',true],['중지 · 12/07 임시',false],['매수',false]]){
  const advice=krUnifiedAdvice({signalOnly:true,
   cardView:{label,reason:'원본 일봉 검증 대기',historical},planRow:stalePlan});
  assert.equal(advice.label,label+(historical?' (과거 참고)':''));
  assert.equal(advice.reason,'원본 일봉 검증 대기');
  if(label!=='매수')assert.doesNotMatch(advice.label,/^매수/);
 }
 const ordinary=krUnifiedAdvice({signalOnly:false,planRow:stalePlan});
 assert.equal(ordinary.label,'매수 검토');
 assert.match(ordinary.reason,/2주/);
 const safe=krUnifiedAdvice({signalOnly:true});
 assert.deepEqual(safe,{label:'보류',reason:'확정 자료 확인 대기'});
 console.log('PASS unified direction-only summary follows the same dated card decision; no stale plan promotion');
}

{
 const cross={type:'buy',qty:2,reason:'old plan'};
 const row={type:'wait',reason:'동일 거래일 공식 일봉 검증 대기',prior:null,dateMismatch:true};
 assert.deepEqual(krUnifiedAdvice({signalOnly:true,cardView:krSummaryCardView(row),planRow:cross}),{label:'보류',reason:row.reason});
 const prior={type:'wait',prior:{type:'stop',date:'20261224',reason:'참고',historyOnly:true}};
 assert.equal(krUnifiedAdvice({signalOnly:true,cardView:krSummaryCardView(prior),planRow:cross}).label,'중지 (20261224 기준) (과거 참고)');
 assert.match(read('dashboard-unified-v17.mjs'),/const advice=krUnifiedAdvice\(\{signalOnly,cardView,planRow,fallback:v\}\)/);
 console.log('PASS unified summary follows exact dated card and fail-closed mismatch, not stale plan');
}

{
 // Christmas closure is not a lost domestic trading day. Same-day verified
 // official bars produce all six price bands; missing bars remain pending.
 const now=new Date('2026-12-27T23:00:00+09:00');
 const phase=krHistorySessions(now,KR_REVIEWED_SCHEDULE_2026);
 assert.equal(phase.expected,'20261224');
 const symbols=['329200','0167B0','469070','0131V0','455030','278530'];
 const history={},quotes={},basis={};
 for(const symbol of symbols){
  history[symbol]=phase.sessions.map(date=>({code:symbol,date,open:9000,high:10200,low:8500,close:9000,volume:100}));
  quotes[symbol]={symbol,date:phase.expected,close:9000};
  basis[symbol]={qty:1,avgKRW:9500};
 }
 const build=h=>{
  const current=dashboardKRPlan({now,history:h,quotes,basis,settings:rules,settingsConfirmed:true,signalOnly:true}).plan;
  return buildKRCardSignals({current,expected:phase.expected,now,history:h,quotes,basis,config:{settings:rules},confirmed:true,officialHistory:true,requireMatchingDate:true});
 };
 const complete=build(history);
 assert.equal(Object.values(complete.rows).filter(r=>r.band?.date===phase.expected).length,6);
 const partial=build({...history,'0167B0':history['0167B0'].slice(0,-1)});
 assert.equal(partial.rows.sol.type,'wait');
 assert.equal(partial.rows.sol.band,null);
 assert.equal(partial.rows.reit.band,null);
 assert.ok(partial.rows.robot.band);
 console.log('PASS Dec 27 holiday-aligned six domestic bands and fail-closed missing-bar behavior');
}
