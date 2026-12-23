import {createResearchRequestGate} from '../long-term-research-cost-guard-candidate-v17.mjs';
import assert from 'node:assert/strict';
import {runExperiment,marketAllocationSchedule} from '../long-term-experiment-candidate-v17.mjs';
import {normalizeDividends} from '../long-term-corporate-actions-candidate-v17.mjs';
// Synthetic causality and regime checks before requesting history.
const up=Array.from({length:61},(_,i)=>({close:100+i,verified:true}));
const down=Array.from({length:61},(_,i)=>({close:200-i,verified:true}));
assert.equal(marketAllocationSchedule(up).at(-1),100);
assert.equal(marketAllocationSchedule(down).at(-1),60);
assert.equal(marketAllocationSchedule([...up.slice(0,59),{close:1,verified:true},up[60]]).at(-1),80);
assert.ok(marketAllocationSchedule(down).slice(0,60).every(x=>x===100));
assert.deepEqual(marketAllocationSchedule([...down,{close:10000,verified:true}]).slice(0,61),marketAllocationSchedule(down));
assert.equal(marketAllocationSchedule([...down.slice(0,60),{close:10000,verified:true}]).at(-1),60);
assert.throws(()=>marketAllocationSchedule([{close:1,verified:false}]));
console.log('dynamic schedule: 7 synthetic checks passed');
const gate=createResearchRequestGate({profile:'US_HISTORY',confirmedFree:process.env.RESEARCH_FREE_CONFIRMED==='true',requestBudget:Number(process.env.RESEARCH_REQUEST_BUDGET||0)});
if(!process.env.ALPACA_API_KEY||!process.env.ALPACA_SECRET_KEY)throw Error('existing Alpaca credentials unavailable');
const headers={'APCA-API-KEY-ID':process.env.ALPACA_API_KEY,'APCA-API-SECRET-KEY':process.env.ALPACA_SECRET_KEY};
const start='2022-05-04',end='2026-12-22';
async function get(path,params){
 const u=new URL(path,'https://data.alpaca.markets');
 for(const [k,v] of Object.entries(params))u.searchParams.set(k,v);
 gate.take('ALPACA',u.href);
 const r=await fetch(u,{headers,redirect:'error',signal:AbortSignal.timeout(20000)});
 if(!r.ok)throw Error('market data HTTP '+r.status);
 const j=await r.json();if(j.next_page_token)throw Error('unexpected pagination');return j;
}
const date=s=>s.slice(0,10).replaceAll('-','');
const datasets={};let sessions;
for(const symbol of ['SCHD','AGNC','JEPQ','SPYM']){
 const j=await get('/v2/stocks/bars',{symbols:symbol,start,end:end+'T23:59:59Z',timeframe:'1Day',adjustment:'split',feed:'sip',limit:10000,asof:end});
 const bars=j.bars[symbol].map(b=>({date:date(b.t),open:b.o,close:b.c,verified:true}));
 if(bars.length!==1164||bars[0].date!==date(start)||bars.at(-1).date!==date(end))throw Error('unexpected coverage '+symbol);
 sessions??=bars.map(b=>b.date);
 const records=[];
 for(const alias of symbol==='SPYM'?['SPYM','SPLG']:[symbol]){
 const a=(await get('/v1/corporate-actions',{symbols:alias,types:'cash_dividend,forward_split,reverse_split',start,end,limit:1000})).corporate_actions;
 if((a.reverse_splits||[]).length||(a.forward_splits||[]).length!==(symbol==='SCHD'?1:0))throw Error('unexpected split '+alias);
 if(symbol==='SCHD'&&(!a.forward_splits.some(s=>s.ex_date==='2024-10-11'&&s.new_rate===3&&s.old_rate===1)||!a.cash_dividends.some(r=>r.ex_date==='2022-06-22'&&r.rate===0.7038)))throw Error('split basis mismatch');
 for(const r of a.cash_dividends||[])records.push({symbol:r.symbol,exDate:date(r.ex_date),payDate:date(r.payable_date),perShare:r.rate,verified:true});
 }
 datasets[symbol]={bars,records:normalizeDividends({symbol,records,amountBasis:'raw'}),splitConsistent:true};
 console.log(symbol,'bars',bars.length,'dividends',datasets[symbol].records.length);
}
gate.take('FRED','DEXKOUS');
const r=await fetch('https://fred.stlouisfed.org/graph/fredgraph.csv?id=DEXKOUS&cosd=2022-04-25&coed='+end,{signal:AbortSignal.timeout(20000)});
if(!r.ok)throw Error('FX HTTP '+r.status);
const observations=(await r.text()).trim().split(/\r?\n/).slice(1).map(x=>x.split(',')).filter(([d,v])=>/^\d{4}-\d{2}-\d{2}$/.test(d)&&Number(v)>=700&&Number(v)<=3000).map(([d,v])=>({date:date(d),rate:Number(v),verified:true}));
console.log('EXPLORATORY ONLY: calendar agreement not independent; dividend completeness and FX vintage unverified; baseline zero fees, assumed 15% withholding; sensitivity fees 0/0.1/0.25%, withholding 0/15/30%; hypothetical rates only');
const windows=[['full','20220504','20261222'],['early','20220504','20231229'],['middle','20240101','20251231'],['recent','20260101','20261222']];
for(const [window,from,to] of windows){
 const selected=sessions.filter(d=>d>=from&&d<=to);
 const subset=Object.fromEntries(Object.entries(datasets).map(([s,d])=>[s,{...d,bars:d.bars.filter(b=>b.date>=from&&b.date<=to),records:d.records.filter(r=>r.exDate>=from&&r.exDate<=to)}]));
 for(const scenario of ['A','B','C']){
 const assumptions=(window==='full'||window==='recent')
  ?[0,0.001,0.0025].flatMap(feeRate=>[0,0.15,0.30].map(withholdingRate=>({feeRate,withholdingRate})))
  :[{feeRate:0,withholdingRate:0.15}];
 for(const {feeRate,withholdingRate} of assumptions){
  const includeDynamic=true;
  // Preregistered common 1% daily absolute-return reference; no fitting to the test sample.
  const volatilityReferenceBySymbol={SCHD:.01,AGNC:.01,JEPQ:.01,SPYM:.01};
  const result=runExperiment({datasets:subset,sessions:selected,observations,scenario,feeRate,withholdingRate,includeDynamic,volatilityReferenceBySymbol});
  if(result.portfolio.length!==6||result.results.length!==24||result.results.some(p=>!Number.isFinite(p.finalValue)||!Number.isFinite(p.maxDrawdown))||result.portfolio.some(p=>!Number.isFinite(p.finalValue)||!Number.isFinite(p.maxDrawdown)||p.invested!==12000*selected.length))throw Error('invalid sensitivity result');
  console.log(JSON.stringify({window,first:selected[0],last:selected.at(-1),sessions:selected.length,scenario,feeRate,withholdingRate,portfolio:result.portfolio,regimeSessions:result.regimeSessions,benchmark:result.benchmark,volatilityReferenceBySymbol,...(feeRate===0&&withholdingRate===0.15?{symbols:result.results}:{}),researchOnly:true}));
 }
 }
}
