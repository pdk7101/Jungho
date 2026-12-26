import assert from 'node:assert/strict';
import fs from 'node:fs';
import {DatabaseSync} from 'node:sqlite';
import {webcrypto} from 'node:crypto';
const code=fs.readFileSync(new URL('../private-us-scheduled-worker-v17.js',import.meta.url),'utf8');
const api=new Function('crypto',code.replace('export default {','const worker={')+'\nreturn {worker,dailyContext,dailyTradingDate,analyzeDaily,dailyStore,collectDaily,dailyPayload,yahooDaily,alpacaDaily,pairedAlpacaDaily,seedRegistry,appendWatch,activeUS};')(webcrypto);
const now=Date.parse('2026-11-27T19:00:00Z'),expected='20261127';
assert.equal(api.dailyContext(now),expected);
assert.equal(api.dailyContext(Date.parse('2026-11-27T18:29:00Z')),'20261125');
assert.equal(api.dailyContext(Date.parse('2026-11-26T21:00:00Z')),'20261125');
assert.equal(api.dailyContext(Date.parse('2029-01-03T21:00:00Z')),null);
const raw=[];
for(let d=new Date('2026-11-27T12:00:00Z');raw.length<40;d.setUTCDate(d.getUTCDate()-1)){
 const date=d.toISOString().slice(0,10).replaceAll('-','');
 if(api.dailyTradingDate(date))raw.unshift({date,open:10,high:12,low:9,close:11});
}
const current=api.analyzeDaily('QQQM',raw,expected);
assert.equal(current.status,'ready');assert.equal(current.ma5,11);assert.equal(current.ma20,11);assert.equal(current.low20,9);assert.equal(current.high20,12);assert.equal(current.signal,'wait');
assert.equal(api.analyzeDaily('QQQM',raw.slice(1),expected).status,'history_incomplete');
assert.equal(api.analyzeDaily('QQQM',raw.filter((_,i)=>i!==20),expected).ma20,null);
assert.equal(api.analyzeDaily('QQQM',raw.slice(0,-1),expected).status,'stale');
assert.equal(api.analyzeDaily('QQQM',[...raw,{date:'20261130',open:10,high:12,low:9,close:11}],expected).date,expected);
assert.equal(api.analyzeDaily('QQQM',[...raw,{...raw.at(-1),close:10}],expected).status,'stale');
assert.equal(api.analyzeDaily('SPCX',[{date:'20260611',open:10,high:12,low:9,close:11}],expected),null);
const db=new DatabaseSync(':memory:');
const DB={async batch(stmts){db.exec('BEGIN');try{const out=[];for(const stmt of stmts)out.push(await stmt.run());db.exec('COMMIT');return out;}catch(e){db.exec('ROLLBACK');throw e;}},prepare(sql){let args=[];return {bind(...v){args=v;return this},async run(){return {meta:{changes:Number(db.prepare(sql).run(...args).changes)}}},async first(){return db.prepare(sql).get(...args)||null},async all(){return {results:db.prepare(sql).all(...args)}}}}};
const store=api.dailyStore(DB);
let calls=0;
const fetchDaily=async()=>{calls++;return {status:200,rows:raw}};
assert.equal((await api.collectDaily({symbols:['QQQM','VTI'],store,fetchDaily,now})).attempted,2);
assert.equal(calls,2);
assert.equal((await api.collectDaily({symbols:['QQQM','VTI'],store,fetchDaily,now:now+60000})).attempted,0);
assert.equal(api.dailyPayload(['QQQM'],await store.load(),now).bySymbol.QQQM.status,'ready');
assert.equal(api.dailyPayload(['QQQM'],await store.load(),Date.parse('2026-11-30T22:00:00Z')).bySymbol.QQQM.ma20,null);
assert.equal((await api.collectDaily({symbols:['VOO','DIA'],store,fetchDaily:async()=>({status:429}),now:now+180000})).attempted,1);
assert.equal((await api.collectDaily({symbols:['VOO','DIA'],store,fetchDaily,now:now+360000})).attempted,0);
const env={DB,VIEW_TOKEN:'synthetic-test-token-long-enough'};
const req=token=>new Request('https://example.invalid/daily',{headers:{Origin:'https://pdk7101.github.io',Authorization:'Bearer '+token}});
assert.equal((await api.worker.fetch(req('wrong'),env)).status,401);
assert.equal((await api.worker.fetch(req(env.VIEW_TOKEN),env)).status,503);
assert.equal((await api.worker.fetch(req(env.VIEW_TOKEN),{...env,US_DAILY_AUTHORIZED:'true'})).status,200);
const wrongSource=api.yahooDaily(async()=>({ok:true,json:async()=>({chart:{result:[{meta:{symbol:'WRONG',currency:'USD'},indicators:{quote:[{}]},timestamp:[]}]}})}));
await assert.rejects(wrongSource('QQQM'));
console.log('PASS: dynamic US daily session, contiguous history, stale analysis guard, SQLite gate, rate limit and authorized cache route');

let requested=false;
const adapter=api.alpacaDaily('synthetic-key','synthetic-secret',async(url,opts)=>{
 requested=true;
 assert.equal(url.hostname,'data.alpaca.markets');
 assert.equal(url.searchParams.get('feed'),'sip');
 assert.equal(url.searchParams.get('adjustment'),'raw');
 assert.equal(url.searchParams.get('end'),'2026-11-27T19:00:00Z');
 assert.equal(opts.headers['APCA-API-KEY-ID'],'synthetic-key');
 assert.equal(opts.headers['APCA-API-SECRET-KEY'],'synthetic-secret');
 return {ok:true,json:async()=>({symbol:'QQQM',bars:raw.map(b=>({t:b.date.slice(0,4)+'-'+b.date.slice(4,6)+'-'+b.date.slice(6,8)+'T12:00:00Z',o:b.open,h:b.high,l:b.low,c:b.close})),next_page_token:null})};
});
const result=await adapter('QQQM',expected);
assert.equal(requested,true);
assert.equal(result.rows.length,40);
assert.equal(result.source,'Alpaca SIP raw daily');
assert.equal(api.analyzeDaily('QQQM',result.rows,expected).status,'ready');
const denied=api.alpacaDaily('k','s',async()=>({ok:false,status:403}));
assert.equal((await denied('QQQM',expected)).status,403);
const wrong=api.alpacaDaily('k','s',async()=>({ok:true,json:async()=>({symbol:'WRONG',bars:[]})}));
await assert.rejects(wrong('QQQM',expected));
console.log('PASS: Alpaca SIP adapter request, identity, date mapping and HTTP denial');

const splitRows=raw.map(b=>({...b,volume:1000}));
const rawRows=splitRows.map((b,i)=>i<39?{...b,open:b.open/10,high:b.high/10,low:b.low/10,close:b.close/10,volume:10000}:b);
const rawFetch=async()=>({status:200,source:'Alpaca SIP raw daily',rows:rawRows});
const splitFetch=async()=>({status:200,source:'Alpaca SIP split daily',rows:splitRows});
const paired=await api.pairedAlpacaDaily('QQQM',expected,rawFetch,splitFetch);
assert.equal(paired.ok,true);assert.equal(paired.valuation.close,11);assert.equal(paired.analysis.ma20,11);assert.equal(paired.analysis.analysisVersion,3);
assert.equal((await api.pairedAlpacaDaily('QQQM',expected,rawFetch,async()=>({status:429}))).status,429);
assert.equal((await api.pairedAlpacaDaily('QQQM',expected,rawFetch,async()=>({...await splitFetch(),rows:splitRows.slice(1)}))).ok,false);
assert.equal((await api.pairedAlpacaDaily('QQQM',expected,rawFetch,async()=>({...await splitFetch(),rows:splitRows.map((b,i)=>i===39?{...b,close:10}:b)}))).ok,false);
const splitAdapter=api.alpacaDaily('k','s',async url=>{assert.equal(url.searchParams.get('adjustment'),'split');return {ok:true,json:async()=>({symbol:'QQQM',bars:[]})}},'split');
assert.equal((await splitAdapter('QQQM',expected)).source,'Alpaca SIP split daily');
console.log('PASS paired Alpaca history, split request, rate limit and mismatch rejection');

const pairedStore=api.dailyStore(DB);
await pairedStore.prepareSplit(expected);
assert.equal((await pairedStore.load()).QQQM.attempts,0);
assert.equal((await pairedStore.load()).QQQM.q.analysisVersion,2);
const later=now+3600000;
assert.equal((await api.collectDaily({symbols:['SPLT'],store:pairedStore,fetchDaily:rawFetch,fetchSplit:splitFetch,now:later})).attempted,1);
const saved=(await pairedStore.load()).SPLT.q;
assert.equal(saved.analysisVersion,3);assert.equal(saved.close,11);assert.equal(saved.valuationSource,'Alpaca SIP raw daily');
assert.equal((await api.collectDaily({symbols:['SPLT'],store:pairedStore,fetchDaily:rawFetch,fetchSplit:splitFetch,now:later+180000})).attempted,0);
assert.equal((await api.collectDaily({symbols:['FAIL'],store:pairedStore,fetchDaily:rawFetch,fetchSplit:async()=>({status:429}),now:later+360000})).attempted,1);
assert.equal((await pairedStore.load()).FAIL.error,'rate_limited');
assert.equal((await pairedStore.load()).FAIL.q,null);
console.log('PASS scheduled paired collection, versioned cache and rate limit');

await pairedStore.prepareSplit(expected);
const before=(await pairedStore.load()).QQQM;
assert.equal(before.attempts,0);
assert.equal(before.q.analysisVersion,2);
await pairedStore.reserve('QQQM',expected,now+7200000);
await pairedStore.prepareSplit(expected);
assert.equal((await pairedStore.load()).QQQM.attempts,1);
assert.equal((await pairedStore.load()).QQQM.q.analysisVersion,2);
console.log('PASS one-time raw cache migration preserves valuation and retry limits');

 // December 24 early close / Christmas / weekend, synthetic data only.
 const holidayNow=Date.parse('2026-12-26T00:00:00Z'),holidayDate='20261224';
 assert.equal(api.dailyContext(holidayNow),holidayDate);
 const registry=api.seedRegistry();
 api.appendWatch(registry,{account:'toss-us',venue:'US',symbol:'JEPQ',name:'JEPQ'});
 const symbols=api.activeUS(registry.catalog,registry.holdings);
 assert.ok(symbols.includes('JEPQ'));
 const holidayRows=[];
 for(let d=new Date('2026-12-24T12:00:00Z');holidayRows.length<40;d.setUTCDate(d.getUTCDate()-1)){
  const date=d.toISOString().slice(0,10).replaceAll('-','');
  if(api.dailyTradingDate(date))holidayRows.unshift({date,open:10,high:12,low:9,close:11,volume:1000});
 }
 const requestedSymbols=[];
 const holidayFetch=async symbol=>{requestedSymbols.push(symbol);return {status:200,source:'Alpaca SIP raw daily',rows:holidayRows}};
 for(let i=0;i<Math.ceil(symbols.length/3);i++){
  const run=await api.collectDaily({symbols,store,fetchDaily:holidayFetch,now:holidayNow+i*180000});
  assert.ok(run.attempted>0&&run.attempted<=3);
 }
 assert.equal(new Set(requestedSymbols).size,symbols.length);
 const holidayPayload=api.dailyPayload(symbols,await store.load(),holidayNow);
 assert.equal(holidayPayload.bySymbol.JEPQ.date,holidayDate);
 assert.equal(holidayPayload.bySymbol.JEPQ.status,'ready');
 assert.ok(symbols.every(s=>holidayPayload.bySymbol[s].status==='ready'));
 console.log('PASS synthetic Christmas weekend collection and newly registered JEPQ');
