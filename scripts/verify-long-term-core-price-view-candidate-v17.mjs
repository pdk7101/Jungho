import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {corePriceRows,paintCorePriceView,CORE_US} from '../long-term-core-price-view-v17.mjs';
import {auditSavedUS} from '../dashboard-unified-v17.mjs';
import {closeContext,tradingDate} from './us-close-calendar.mjs';
const now=new Date('2026-12-22T22:00:00Z'),expected=closeContext(now).expected;
assert.equal(expected,'20261222');
const dates=[];
for(let d=new Date('2026-12-22T12:00:00Z');dates.length<40;d.setUTCDate(d.getUTCDate()-1)){
 const s=d.toISOString().slice(0,10).replaceAll('-','');if(tradingDate(s))dates.unshift(s);
}
const fixture=(symbol,closes)=>{
 const bars=dates.map((date,i)=>({date,open:closes[i],high:closes[i]+1,low:closes[i]-1,close:closes[i],volume:100+i}));
 const mean=(a)=>a.reduce((s,n)=>s+n,0)/a.length;
 const ma5=mean(closes.slice(-5)),ma20=mean(closes.slice(-20)),old5=mean(closes.slice(-6,-1)),old20=mean(closes.slice(-21,-1));
 return {symbol,date:expected,expectedDate:expected,currency:'USD',status:'ready',analysisVersion:3,source:'Alpaca SIP split daily',valuationSource:'Alpaca SIP raw daily',barCount:40,bars,close:closes.at(-1),low20:Math.min(...bars.slice(-20).map(b=>b.low)),high20:Math.max(...bars.slice(-20).map(b=>b.high)),trend:{ma5,ma20,maRising:ma20>old20,deadCross:old5>=old20&&ma5<ma20,volume:bars.at(-1).volume,previousVolumeAverage:mean(bars.slice(-21,-1).map(b=>b.volume))}};
};
const up=Array.from({length:40},(_,i)=>100+i),down=Array.from({length:40},(_,i)=>140-i);
const daily={schema:'us-private-daily-v17',cachedOnly:true,expectedDate:expected,bySymbol:{SCHD:fixture('SCHD',up),AGNC:fixture('AGNC',down),JEPQ:fixture('JEPQ',Array(40).fill(100)),SPYM:fixture('SPYM',up)}};
const audit=(q,symbol)=>auditSavedUS(q,symbol,now),run=(packet=daily)=>corePriceRows({daily:packet,expected,audit});
assert.deepEqual(run().map(r=>r.symbol),CORE_US);
assert.ok(run().every(r=>r.status==='ready'));
const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-9);
const [schd,agnc,jepq]=run();close(schd.return20,(139/119-1)*100);assert.equal(schd.drawdown20,0);close(schd.maGap20,(139/129.5-1)*100);
close(agnc.return20,(101/121-1)*100);close(agnc.drawdown20,(101/120-1)*100);assert.equal(jepq.return20,0);assert.equal(jepq.drawdown20,0);assert.equal(jepq.maGap20,0);
const partial=structuredClone(daily);delete partial.bySymbol.SPYM;partial.bySymbol.SCHD.date=dates.at(-2);partial.bySymbol.AGNC.trend.ma20=1;
const rows=run(partial);assert.deepEqual(rows.map(r=>r.status),['stale','unverified','ready','unavailable']);
for(const r of rows.filter(r=>r.status!=='ready'))assert.equal(r.return20,null);
assert.ok(run({...daily,cachedOnly:false}).every(r=>r.status==='unavailable'));
const broken=structuredClone(daily);broken.bySymbol.JEPQ.bars[3].date=broken.bySymbol.JEPQ.bars[2].date;assert.equal(run(broken)[2].status,'unverified');
assert.ok(corePriceRows({daily,expected:null,audit}).every(r=>r.status==='unavailable'));
class Node{
 constructor(tag){this.tag=tag;this.children=[];this.style={};this.attrs={};this.textContent='';}
 append(...nodes){for(const n of nodes){this.children.push(n);n.parent=this;}}
 setAttribute(k,v){this.attrs[k]=v;}
 querySelector(sel){return this.children.find(n=>'#'+n.id===sel)||null;}
 replaceWith(node){const p=this.parent;p.children[p.children.indexOf(this)]=node;node.parent=p;}
 get text(){return this.textContent+this.children.map(n=>n.text).join(' ');}
}
const doc={createElement:tag=>new Node(tag)},host=new Node('div');
paintCorePriceView(doc,host,run());assert.match(host.text,/4\/4 확인/);assert.match(host.text,/\+16\.81%/);
paintCorePriceView(doc,host,rows);assert.equal(host.children.length,1);assert.match(host.text,/1\/4 확인/);assert.match(host.text,/자료 대기/);assert.match(host.text,/검증 대기/);assert.match(host.text,/지연/);assert.match(host.text,/실제 투자수익률 및 매수 신호 아님/);
const source=readFileSync(new URL('../dashboard-unified-v17.mjs',import.meta.url),'utf8');
assert.ok(source.includes('const usPriceRows=registeredUSPriceRows({model,registryConfirmed:researchRegistryConfirmed,excluded,daily,expected:closeContext(decisionNow).expected,audit:(q,symbol)=>auditSavedUS(q,symbol,decisionNow),includeSeries:true})'));
assert.ok(source.includes('paintRegisteredUSPriceView(doc,root,usPriceRows)'));
console.log('PASS core price view: actual saved-daily audit, four core instruments, price-only metrics, missing/stale/conflict, display and existing dashboard connection');
