import assert from 'node:assert/strict';
import {registeredKRPriceRows,registeredUSPriceRows} from '../long-term-core-price-view-v17.mjs';
import {accumulationResearchRows,hypotheticalBudgetSplit,paintAccumulationResearch} from '../long-term-accumulation-view-v17.mjs';
import {completedKRHistoryPhase,auditSavedUS} from '../dashboard-unified-v17.mjs';
import {addHolding,instrument,holdingId} from '../instrument-registry.mjs';
import {closeContext,tradingDate} from './us-close-calendar.mjs';
const now=new Date('2026-12-23T09:00:00Z'),krPhase=completedKRHistoryPhase(now),expected=closeContext(now).expected;
const kr1=instrument({market:'KR',venue:'KRX-ETF',symbol:'469070',name:'fixture ETF'}),kr2=instrument({market:'KR',venue:'KOSDAQ',symbol:'123456',name:'fixture new KR'});
const us1=instrument({market:'US',venue:'US',symbol:'SCHD',name:'SCHD'}),us2=instrument({market:'US',venue:'US',symbol:'TEST',name:'fixture new US'}),paused=instrument({market:'US',venue:'US',symbol:'CONY',name:'CONY'});
let state={catalog:{},holdings:{}};
for(const [account,i] of [['kiwoom-isa',kr1],['toss-kr',kr1],['toss-kr',kr2],['toss-us',us1],['toss-us',us2],['toss-us',paused]])state=addHolding(state,account,i);
const model={state},registryConfirmed=true,opts={model,registryConfirmed,includeSeries:true};
const bars=(i,down=false)=>krPhase.sessions.map((date,n)=>{const close=down?140-n:100+n;return {code:i.symbol,date,open:close,high:close+1,low:close-1,close,volume:10};});
const history={schema:'kr-history-cache-v17',cachedOnly:true,bySymbol:{[kr1.symbol]:bars(kr1)},byId:{[kr2.id]:bars(kr2,true)}};
const quotes={byId:Object.fromEntries([kr1,kr2].map(i=>[i.id,{id:i.id,symbol:i.symbol,venue:i.venue,currency:'KRW',date:krPhase.expected,close:(history.byId[i.id]||history.bySymbol[i.symbol]).at(-1).close}]))};
const krRows=registeredKRPriceRows({...opts,history,quotes,phase:krPhase});
assert.equal(krRows.length,2);
const oldHistory={schema:history.schema,cachedOnly:true,bySymbol:{...history.bySymbol,[kr2.symbol]:bars(kr2,true)}};
const old=registeredKRPriceRows({...opts,history:oldHistory,quotes,phase:krPhase});
assert.equal(old[1].status,'ready');assert.equal(old[1].series,undefined);
const dates=[];const end=new Date(expected.slice(0,4)+'-'+expected.slice(4,6)+'-'+expected.slice(6)+'T12:00:00Z');
for(let d=end;dates.length<40;d.setUTCDate(d.getUTCDate()-1)){const k=d.toISOString().slice(0,10).replaceAll('-','');if(tradingDate(k))dates.unshift(k);}
const ubar=dates.map((date,i)=>({date,open:100+i,high:101+i,low:99+i,close:100+i,volume:10}));
const daily={schema:'us-private-daily-v17',cachedOnly:true,expectedDate:expected,bySymbol:Object.fromEntries([us1,us2,paused].map(i=>[i.symbol,{symbol:i.symbol,date:expected,expectedDate:expected,currency:'USD',status:'ready',analysisVersion:3,source:'Alpaca SIP split daily',valuationSource:'Alpaca SIP raw daily',barCount:40,bars:ubar,close:139,low20:119,high20:140,trend:{ma5:137,ma20:129.5,maRising:true,deadCross:false,volume:10,previousVolumeAverage:10}}]))};
const usRows=registeredUSPriceRows({...opts,daily,expected,audit:(q,s)=>auditSavedUS(q,s,now)});
const rows=accumulationResearchRows({krRows,usRows,krPhase,now:+now,fx:{verified:true,rate:1400,date:'20261223'}});
assert.equal(rows.length,5);assert.equal(rows.find(r=>r.id===kr1.id).band.lower,120);assert.equal(rows.find(r=>r.id===kr1.id).band.upper,129.5);
assert.equal(rows.find(r=>r.id===kr2.id).band.upper,101);assert.equal(rows.find(r=>r.id===kr2.id).nextSession,krPhase.nextSession);
assert.equal(rows.find(r=>r.id===us2.id).band.upper,129.5);assert.equal(rows.find(r=>r.id===us2.id).fxRate,1400);
assert.equal(rows.find(r=>r.id===paused.id).excluded,true);assert.equal(rows.find(r=>r.id===paused.id).band,null);
assert.ok(rows.every(r=>r.actualOrder===false&&r.actualAllocationKRW===null&&['보류','중지'].includes(r.actualDirection)));
assert.equal(accumulationResearchRows({krRows:old,krPhase,now:+now})[1].band,null);
assert.ok(accumulationResearchRows({krRows,krPhase:{...krPhase,nextSession:null},now:+now}).every(r=>r.band===null));
assert.equal(accumulationResearchRows({usRows,now:+now,fx:{verified:true,rate:1400,date:'20261201'}})[0].fxRate,null);
const invalid=structuredClone(usRows);invalid[0].series[10].date=invalid[0].series[9].date;assert.equal(accumulationResearchRows({usRows:invalid,now:+now})[0].band,null);
const scenarios=hypotheticalBudgetSplit(10001);assert.deepEqual(scenarios.map(v=>[v.baseKRW,v.reserveKRW]),[[10001,0],[8000,2001],[7000,3001],[6000,4001]]);
assert.ok(scenarios.every(v=>v.baseKRW+v.reserveKRW===10001&&v.selected===false));for(const n of [null,0,-1,1.2,Infinity,Number.MAX_SAFE_INTEGER+1])assert.deepEqual(hypotheticalBudgetSplit(n),[]);
class Node{
 constructor(tag){this.tag=tag;this.children=[];this.style={};this.textContent='';this.value='';this.listeners={};}
 append(x){this.children.push(x);x.parent=this;}setAttribute(){}replaceChildren(){this.children=[];}addEventListener(e,fn){this.listeners[e]=fn;}
 querySelector(sel){return this.children.find(n=>'#'+n.id===sel)||null;}replaceWith(n){this.parent.children[this.parent.children.indexOf(this)]=n;n.parent=this.parent;}
 get text(){return this.textContent+this.children.map(n=>n.text).join(' ');}
}
const doc={createElement:tag=>new Node(tag)},host=new Node('root'),ui={};
let panel=paintAccumulationResearch(doc,host,rows,ui);
assert.match(panel.text,/종목을 선택하세요/);
const controls=panel.children.find(n=>n.tag==='div'),select=controls.children[0].children[0],amount=controls.children[1].children[0];select.value=kr1.id;amount.value='10001';select.listeners.change();
assert.match(panel.text,/7,000원/);assert.match(panel.text,/3,001원/);assert.match(panel.text,/실제 매수 판단 보류/);
assert.equal(ui.instrumentId,kr1.id);panel=paintAccumulationResearch(doc,host,rows,ui);assert.equal(host.children.length,1);assert.match(panel.text,/7,000원/);
console.log('PASS registered accumulation view: KR/US/new symbols, verified calendar and ID series, paused exclusions, reference-only prices, exact hypothetical budget math, no orders, UI selection retained');
