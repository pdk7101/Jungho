import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {KR_REVIEWED_SCHEDULE_2026} from '../kr-calendar-v17.mjs';
const src=await fs.readFile(new URL('../private-portfolio-sync-worker.js',import.meta.url),'utf8');
const api=new Function(src.replace('export default {','const worker={')+'\nreturn {worker,repairSessions,missingRepairDates,targetedKRHistory};')();
const upstream=await fs.readFile(new URL('../private-krx-etf-worker.js',import.meta.url),'utf8');
const krx=new Function(upstream.replace('export default {','const worker={')+'\nreturn {worker,repairDates,repairHistory,candidateDays,dynamicCloses};')();
const symbols=['329200','0167B0','469070','0131V0','455030','278530'];
const expected='20261202',sessions=api.repairSessions(expected);
for(const day of Object.keys(KR_REVIEWED_SCHEDULE_2026.sessions)){
 const a=Object.entries(KR_REVIEWED_SCHEDULE_2026.sessions).filter(([d,v])=>d<=day&&v).map(([d])=>d).slice(-40);
 assert.deepEqual(api.repairSessions(day),a.length===40&&a.at(-1)===day?a:null,day);
}
assert.equal(api.repairSessions('20270104').at(-1),'20270104');
assert.equal(api.repairSessions('20270101'),null);
assert.equal(api.repairSessions('20270104').includes('20270101'),false);
assert.equal(api.repairSessions('20270201'),null);
const full=sessions.flatMap(trade_date=>symbols.map(symbol=>({symbol,trade_date})));
assert.deepEqual(api.missingRepairDates(sessions,full),{missing:[],request:[]});
const last=sessions.at(-2),older=sessions.at(-3);
const stored=full.filter(x=>!(x.symbol==='329200'&&[expected,last,older].includes(x.trade_date)));
assert.deepEqual(api.missingRepairDates(sessions,stored),{missing:[older,last,expected],request:[expected,last]});
assert.deepEqual(api.missingRepairDates(sessions,full.filter(x=>x.trade_date!==expected)).request,[expected]);
assert.deepEqual(krx.repairDates(last+','+older,expected),[last,older]);
assert.deepEqual(krx.repairDates(expected+','+last,expected),[expected,last]);
assert.equal(krx.repairDates('20261203',expected),null);
for(const bad of [last+','+last,'20261129','20260230','20260801',last+','+older+',20261127'])assert.equal(krx.repairDates(bad,expected),null);
const row=date=>({id:'reit',code:'329200',date,open:100,high:110,low:90,close:105,volume:10});
const partial=await krx.repairHistory([last,older],'synthetic',async d=>{if(d===older)throw new DOMException('private','TimeoutError');return [row(d)];});
assert.deepEqual(partial.rows,[row(last)]);
assert.deepEqual(partial.errors,[{day:older,reason:'timeout'}]);
let attempts=0;
await krx.repairHistory([last,older],'synthetic',async()=>{attempts++;throw Error('KRX HTTP 429');});
assert.equal(attempts,1);
// Timeout-only retry, one additional call maximum across the two-date request.
{
 const calls=[];
 const got=await krx.repairHistory([expected,last],'synthetic',async(d,key,ms)=>{
  calls.push([d,ms]);
  if(calls.length===1)throw new DOMException('private','TimeoutError');
  if(d===last)throw new DOMException('private','TimeoutError');
  return [row(d)];
 });
 assert.deepEqual(calls,[[expected,12000],[expected,25000],[last,12000]]);
 assert.deepEqual(got.rows,[row(expected)]);
 assert.deepEqual(got.errors,[{day:last,reason:'timeout'}]);
 for(const [failure,reason] of [[Error('KRX HTTP 401'),'http_401'],[Error('KRX HTTP 403'),'http_403'],[Error('KRX HTTP 429'),'http_429'],[Error('schema'),'unavailable']]){
  let n=0;const failed=await krx.repairHistory([expected],'synthetic',async()=>{n++;throw failure});
  assert.equal(n,1);assert.equal(failed.errors[0].reason,reason);
 }
 let n=0;const empty=await krx.repairHistory([expected],'synthetic',async()=>{n++;return []});
 assert.equal(n,1);assert.equal(empty.errors[0].reason,'empty');
 n=0;const exhausted=await krx.repairHistory([expected],'synthetic',async()=>{n++;throw new DOMException('private','TimeoutError')});
 assert.equal(n,2);assert.deepEqual(exhausted.rows,[]);assert.equal(exhausted.errors[0].reason,'timeout');
 console.log('PASS bounded exact-date timeout retry, no extra requests on empty/auth/rate-limit/schema failure');
}
// Reproduce the observed Dec 7 timeout with synthetic provider responses only.
// Diagnostic must report precise per-day attempt count even when an upstream call fails.
{
 const oldLog=console.log,seen=[],attempts=[];
 try{
  console.log=(...args)=>seen.push(args);
  for(const [mode,expectedCalls,retryFlag,count,reason] of [
   ['double-timeout',[12000,25000],1,0,'timeout'],
   ['retry-success',[12000,25000],1,1,'ok'],
   ['normal-success',[12000],0,1,'ok'],
   ['rate-limit',[12000],0,0,'http_429']
  ]){
   const logsAt=seen.length,calls=[];
   const mock=async(d,key,ms)=>{
    calls.push(ms);
    if(mode==='normal-success')return [row(d)];
    if(mode==='rate-limit')throw Error('KRX HTTP 429');
    if(mode==='retry-success'&&calls.length===2)return [row(d)];
    throw new DOMException('synthetic failure','TimeoutError');
   };
   const result=await krx.repairHistory([expected],'synthetic',mock);
   assert.deepEqual(calls,expectedCalls,mode);
   assert.deepEqual(seen.slice(logsAt).filter(x=>x[0]==='KRX_HISTORY_REPAIR_OUTCOME'),[
    ['KRX_HISTORY_REPAIR_OUTCOME',expected,expectedCalls.length,retryFlag,count,reason]
   ],mode);
   assert.equal(seen.slice(logsAt).filter(x=>x[0]==='KRX_HISTORY_REPAIR_RETRY').length,retryFlag,mode);
   assert.equal(result.rows.length,count,mode);
   assert.equal(result.errors.length,reason==='ok'?0:1,mode);
  }
 }finally{console.log=oldLog;}
 console.log('PASS KRX repair outcome diagnostics: single/retried, success/timeout/rate limit, no payload or credential logging');
}
// Verify the exact incident class: one genuine official response yields a
// valid dated close, while OHLCV is accepted only if full fields validate.
{
 const oldLog=console.log,captured=[];
 try{
  console.log=(...args)=>captured.push(args);
  const tradeDay='20261207';
  const bar={ISU_SRT_CD:'329200',BAS_DD:tradeDay,TDD_OPNPRC:100,TDD_HGPRC:110,TDD_LWPRC:90,TDD_CLSPRC:105,ACC_TRDVOL:10};
  for(const valid of [true,false]){
   captured.length=0;
   let calls=0;
   const body={OutBlock_1:[valid?bar:{...bar,TDD_HGPRC:null}]};
   const result=await krx.dynamicCloses({
    groups:[{venue:'KRX-ETF',codes:['329200']}],days:[tradeDay],key:'synthetic',
    fetchImpl:async()=>{calls++;return Response.json(body);}
   });
   assert.equal(calls,1);
   assert.equal(result.byId['KR:KRX-ETF:329200'].close,105);
   assert.equal(result.historyRows.length,valid?1:0);
   const diag=captured.filter(x=>x[0]==='KRX_OHLCV_EXTRACT_DIAG');
   assert.deepEqual(diag,[['KRX_OHLCV_EXTRACT_DIAG',tradeDay,1,1,valid?1:0]]);
   assert.ok(!diag.some(x=>x.includes(105)),'never log prices');
  }
 }finally{console.log=oldLog;}
 console.log('PASS one official KRX fetch: valid close independent of OHLCV; diagnostic counts with no extra fetch');
}
const authEnv={KRX_VIEW_TOKEN:'synthetic-test-token-long',KRX_AUTH_KEY:'synthetic',KRX_DYNAMIC_ENABLED:'true'};
const req=(q,token=authEnv.KRX_VIEW_TOKEN)=>new Request('https://test.invalid/api/krx-history-dates?'+q,{headers:{Origin:'https://pdk7101.github.io',Authorization:'Bearer '+token}});
assert.equal((await krx.worker.fetch(req('dates='+last,'bad'),authEnv)).status,401);
assert.equal((await krx.worker.fetch(req('dates='+last+'&dates='+older),authEnv)).status,400);
assert.equal((await krx.worker.fetch(req('dates='+last),{...authEnv,KRX_DYNAMIC_ENABLED:'false'})).status,503);
// Actual route handler with synthetic provider response, no real network.
const orig=globalThis.fetch;
try{
 const day=krx.candidateDays()[0];let calls=0;
 globalThis.fetch=async url=>{calls++;assert.equal(new URL(url).searchParams.get('basDd'),day);return Response.json({OutBlock_1:[{ISU_SRT_CD:'329200',BAS_DD:day,TDD_OPNPRC:100,TDD_HGPRC:110,TDD_LWPRC:90,TDD_CLSPRC:105,ACC_TRDVOL:10}]});};
 const result=await krx.worker.fetch(req('dates='+day),authEnv);
 assert.equal(result.status,200);assert.equal((await result.json()).rows.length,1);assert.equal(calls,1);
}finally{globalThis.fetch=orig;}
// D1 and service binding mocks: no requests for complete history, save only
// requested dated rows after partial provider failure, never mutate portfolios.
for(const mode of ['complete','only-current','partial']){
 let calls=0;const writes=[];
 const DB={prepare(sql){assert.match(sql,/kr_daily_history_v17/);return {async run(){},bind(...args){return {sql,args,async all(){return {results:mode==='complete'?full:mode==='only-current'?full.filter(x=>x.trade_date!==expected):stored}}}}};},async batch(items){writes.push(...items);}};
 await api.targetedKRHistory({DB,KRX_QUOTE_URL:'https://test-krx.pdk7101.workers.dev',KRX_QUOTE_TOKEN:'x'.repeat(40),KRX_SERVICE:{async fetch(req){calls++;assert.equal(new URL(req.url).pathname,'/api/krx-history-dates');const dates=mode==='only-current'?[expected]:[expected,last];assert.equal(new URL(req.url).searchParams.get('dates'),dates.join(','));return Response.json({schema:'krx-history-dates-v17',dates,rows:[row(expected),row(older),{...row(last),id:'robot'}],errors:[]});}}},expected,sessions);
 assert.equal(calls,mode==='complete'?0:1);assert.equal(writes.length,mode==='complete'?0:1);
 if(writes.length)assert.deepEqual(writes[0].args,['329200',expected,100,110,90,105,10]);
}
console.log('PASS reviewed calendar parity, exact missing-date repair, partial preservation, current-day guard, auth and rate-limit stop');

 // Actual weekend scheduled handler: only missing verified dates, no
// portfolio writes or provider calls once the 40-session inventory is full.
{
 const weekend=new Function(src.replace('export default {','const worker={')+'\nreturn {worker,weekendKRRepairSession};')();
 const day='20261204',dates=api.repairSessions(day),all=dates.flatMap(trade_date=>symbols.map(symbol=>({symbol,trade_date})));
 for(const slot of ['2026-12-05T07:00:00+09:00','2026-12-05T08:30:00+09:00','2026-12-05T18:00:00+09:00','2026-12-06T07:00:00+09:00','2026-12-06T22:00:00+09:00']){
  assert.deepEqual(weekend.weekendKRRepairSession(Date.parse(slot)),{expected:day,sessions:dates});
 }
 assert.equal(weekend.weekendKRRepairSession(Date.parse('2026-12-26T08:30:00+09:00')).expected,'20261224');
 assert.equal(weekend.weekendKRRepairSession(Date.parse('2027-01-02T08:30:00+09:00')).expected,'20261230');
 assert.equal(weekend.weekendKRRepairSession(Date.parse('2027-02-06T08:30:00+09:00')),null);
 assert.equal(weekend.weekendKRRepairSession(Date.parse('2026-12-07T08:30:00+09:00')),null);
 for(const mode of ['missing','complete','disabled','wrong-slot','empty','rate-limit']){
  let calls=0,reads=0;const writes=[],tasks=[],logs=[],oldLog=console.log;
  const DB={prepare(sql){assert.match(sql,/kr_daily_history_v17/);return {async run(){},bind(...args){return {sql,args,async all(){reads++;return {results:mode==='complete'?all:all.filter(x=>x.trade_date!==day)}}}}};},async batch(items){writes.push(...items);}};
  const env={DB,KR_SCHEDULED_AUTHORIZED:'true',KR_HISTORY_SCHEDULED_AUTHORIZED:'true',KR_HISTORY_BACKFILL_AUTHORIZED:mode==='disabled'?'false':'true',KR_DYNAMIC_SCHEDULED_AUTHORIZED:'true',KR_UNIFIED_SCHEDULED_AUTHORIZED:'true',KRX_QUOTE_URL:'https://test-krx.pdk7101.workers.dev',KRX_QUOTE_TOKEN:'x'.repeat(40),KRX_SERVICE:{async fetch(req){calls++;const url=new URL(req.url);assert.equal(url.pathname,'/api/krx-history-dates');assert.equal(url.searchParams.get('dates'),day);return Response.json({schema:'krx-history-dates-v17',dates:[day],rows:mode==='missing'?[row(day)]:[],errors:mode==='empty'?[{day,reason:'empty'}]:mode==='rate-limit'?[{day,reason:'http_429'}]:[]});}}};
  try{console.log=(...x)=>logs.push(x);await weekend.worker.scheduled({scheduledTime:Date.parse(mode==='wrong-slot'?'2026-12-05T08:31:00+09:00':'2026-12-05T08:30:00+09:00')},env,{waitUntil(p){tasks.push(p)}});await Promise.all(tasks);}
  finally{console.log=oldLog;}
  assert.equal(reads,['disabled','wrong-slot'].includes(mode)?0:1,mode);
  assert.equal(calls,['missing','empty','rate-limit'].includes(mode)?1:0,mode);
  assert.equal(writes.length,mode==='missing'?1:0,mode);
  if(mode==='empty'||mode==='rate-limit')assert.ok(logs.some(x=>x[0]==='KR_HISTORY_TARGETED_REASON'&&x[1]===day&&x[2]===(mode==='empty'?'empty':'http_429')));
 }
 // Independently exercise the Saturday US refresh gate; failing upstream
 // must not cause any portfolio or valuation write.
 const oldFetch=globalThis.fetch,oldLog=console.log;
 try{
  for(const [slot,expectedCalls] of [['2026-12-05T07:00:00+09:00',1],['2026-12-05T08:30:00+09:00',1],['2026-12-05T18:00:00+09:00',0],['2026-12-06T07:00:00+09:00',0]]){
   let calls=0;const tasks=[];
   globalThis.fetch=async url=>{calls++;assert.equal(url,'https://pdk7101.github.io/Jungho/us-quotes.json');return new Response('',{status:503});};
   console.log=()=>{};
   await weekend.worker.scheduled({scheduledTime:Date.parse(slot)},{DB:{prepare(){throw Error('unexpected DB write')}},US_VALUATION_SCHEDULED_AUTHORIZED:'true'},{waitUntil(p){tasks.push(p)}});
   await Promise.all(tasks);
   assert.equal(calls,expectedCalls,slot);
  }
 }finally{globalThis.fetch=oldFetch;console.log=oldLog;}
 console.log('PASS weekend bounded missing-only official history repair, holiday/date/authorization gates and sanitized failure reasons');
}
 
 // One-day recovery is private, exact-date, no orders, no portfolio writes.
 {
 const source=await fs.readFile(new URL('../private-portfolio-sync-recovery-candidate-v17.js',import.meta.url),'utf8');
 const original=await fs.readFile(new URL('../private-portfolio-sync-worker.js',import.meta.url),'utf8');
 const withoutRecovery=source.replace("\n if(request.method==='OPTIONS'&&path==='/maintenance/kr-close-recovery')return new Response(null,{status:204,headers:{'Access-Control-Allow-Origin':ORIGIN,'Access-Control-Allow-Methods':'POST, OPTIONS','Access-Control-Allow-Headers':'Authorization','Access-Control-Max-Age':'0','Vary':'Origin'}});",'').replace(/\/\/ One-day owner-only recovery[\s\S]*?(?=export default \{async scheduled)/,'').replace(",'\/maintenance\/kr-close-recovery'",'').replace(/\n if\(path==='\/maintenance\/kr-close-recovery'\)\{[\s\S]*?\n \}/,'');
 // Historical one-day recovery is frozen: its inverse must match the pinned
 // pre-owner Worker, not the evolving integration Worker. Current routes and
 // embedded storage are exercised separately in this and other regressions.
 const {createHash}=await import('node:crypto');
 assert.equal(createHash('sha1').update('blob '+Buffer.byteLength(withoutRecovery)+'\0').update(withoutRecovery).digest('hex'),'5e0e66640d7bc9b48525bebf0e768ce5eb82e542','historical recovery inverse matches pinned base');
 const x=new Function(source.replace('export default {','const worker={')+'\nreturn {worker,krRecoveryWindow,exactKRRecoveryData,recoverKRCloseOnce,unifiedKRPlan,KR_CODES,emptyKRRecoveryBody};')();
 const now=Date.parse('2026-12-03T02:10:00Z'),day='20261202',plan=x.unifiedKRPlan({instruments:[]});
 assert.equal(x.krRecoveryWindow(now),true);
 assert.equal(x.krRecoveryWindow(Date.parse('2026-12-03T07:30:00Z')),false);
 assert.equal(x.krRecoveryWindow(Date.parse('2026-12-04T02:10:00Z')),false);
 const byId=Object.fromEntries(plan.instruments.map(i=>{const id='KR:'+i.venue+':'+i.symbol;return [id,{id,...i,date:day,close:100,currency:'KRW',source:'KRX 공식 일별매매정보'}];}));
 const provider={schema:'krx-dynamic-close-v17',realTime:false,asOfCandidate:day,byId,errors:[],historyRows:symbols.map(code=>({id:Object.keys(x.KR_CODES).find(k=>x.KR_CODES[k]===code),code,date:day,open:100,high:110,low:90,close:100,volume:1}))};
 assert.equal(x.exactKRRecoveryData(provider,plan,day).bars.length,6);
 assert.equal(x.exactKRRecoveryData({...provider,asOfCandidate:'20261201'},plan,day),null);
 assert.equal(x.exactKRRecoveryData({...provider,historyRows:provider.historyRows.slice(1)},plan,day),null);
 assert.equal(x.exactKRRecoveryData({...provider,historyRows:[...provider.historyRows,{...provider.historyRows[0],volume:2}]},plan,day),null);
 for(const mode of ['success','partial','conflict','disabled','expired']){
  let calls=0,batches=0,market={slot:1,payload:JSON.stringify({reit:{date:'2026-12-01',amount:90}})},dynamic=[],history=mode==='conflict'?[{symbol:'329200',date:day,open:100,high:110,low:90,close:100,volume:2}]:[];
  const DB={prepare(sql){assert.ok(!sql.includes('portfolio_sync'));return {async all(){assert.ok(sql.includes('kr_dynamic_close_v17'));return {results:dynamic}},bind(...args){return {sql,args,async first(){return market},async all(){return {results:sql.includes('kr_dynamic_close_v17')?dynamic:history}}}}}},async batch(items){
   batches++;assert.equal(items.length,17);
   for(const {sql,args} of items){if(sql.startsWith('INSERT INTO kr_dynamic'))dynamic.push({id:args[0],trade_date:args[1],close:args[2]});else if(sql.startsWith('INSERT INTO kr_daily'))history.push({symbol:args[0],date:args[1],open:args[2],high:args[3],low:args[4],close:args[5],volume:args[6]});else market={slot:args[0],payload:args[1]};}
  }};
  const env={DB,KR_SCHEDULED_AUTHORIZED:'true',KR_DYNAMIC_SCHEDULED_AUTHORIZED:'true',KR_UNIFIED_SCHEDULED_AUTHORIZED:'true',KR_HISTORY_SCHEDULED_AUTHORIZED:mode==='disabled'?'false':'true',KRX_QUOTE_URL:'https://test-krx.pdk7101.workers.dev',KRX_QUOTE_TOKEN:'x'.repeat(40),KRX_SERVICE:{async fetch(req){calls++;assert.deepEqual(await req.json(),plan);return Response.json(mode==='partial'?{...provider,historyRows:provider.historyRows.slice(1)}:provider);}}};
  const result=await x.recoverKRCloseOnce(env,mode==='expired'?Date.parse('2026-12-04T02:00:00Z'):now);
  assert.equal(result.body.ok,mode==='success',mode+' '+JSON.stringify(result.body));assert.equal(batches,mode==='success'?1:0);
  assert.equal(calls,['disabled','expired'].includes(mode)?0:1);
  if(mode==='success'){
   assert.deepEqual([result.body.closes,result.body.history,result.body.matched],[10,6,6]);
   assert.equal((await x.recoverKRCloseOnce(env,now)).body.alreadyComplete,true);assert.equal(calls,1);assert.equal(batches,1);
  }
 }
 const req=(origin,token,method='POST')=>new Request('https://test.invalid/maintenance/kr-close-recovery',{method,headers:{Origin:origin,Authorization:'Bearer '+token}});
 const env={PORTFOLIO_SYNC_TOKEN:'x'.repeat(40),V17_PREVIEW_READ_TOKEN:'y'.repeat(40),V17_PREVIEW_READ_ENABLED:'true'};
 assert.equal((await x.worker.fetch(req('https://pdk7101.github.io','bad'),env)).status,401);
 assert.equal((await x.worker.fetch(req('https://jungho-v17-preview.pages.dev','y'.repeat(40)),env)).status,404);
 assert.equal((await x.worker.fetch(req('https://pdk7101.github.io','x'.repeat(40),'GET'),env)).status,405);
 const preflight=await x.worker.fetch(new Request('https://test.invalid/maintenance/kr-close-recovery',{method:'OPTIONS',headers:{Origin:'https://pdk7101.github.io','Access-Control-Request-Method':'POST','Access-Control-Request-Headers':'authorization'}}),env);
 assert.equal(preflight.status,204);assert.equal(preflight.headers.get('Access-Control-Allow-Methods'),'POST, OPTIONS');
 assert.equal((await x.worker.fetch(req('https://wrong.invalid','x'.repeat(40)),env)).status,403);
 assert.equal((await x.worker.fetch(new Request('https://test.invalid/maintenance/kr-close-recovery',{method:'POST',headers:{Origin:'https://pdk7101.github.io',Authorization:'Bearer '+'x'.repeat(40)},body:'{}'}),env)).status,405);
 const makeBody=(body,headers={})=>new Request('https://test.invalid/maintenance/kr-close-recovery',{method:'POST',headers:{Origin:'https://pdk7101.github.io',Authorization:'Bearer '+'x'.repeat(40),...headers},body,duplex:'half'});
 const stream=(...chunks)=>new ReadableStream({start(c){for(const a of chunks)c.enqueue(new Uint8Array(a));c.close();}});
 assert.equal(await x.emptyKRRecoveryBody(makeBody(null)),true);
 assert.equal(await x.emptyKRRecoveryBody(makeBody('',{'Content-Length':'0'})),true);
 assert.equal(await x.emptyKRRecoveryBody(makeBody(stream())),true);
 assert.equal(await x.emptyKRRecoveryBody(makeBody(stream([]))),true);
 assert.equal(await x.emptyKRRecoveryBody(makeBody(stream([1]),{'Content-Length':'0'})),false);
 assert.equal(await x.emptyKRRecoveryBody(makeBody(stream([],[1]))),false);
 assert.equal(await x.emptyKRRecoveryBody(makeBody(stream([],[],[],[],[]))),false);
 assert.equal(await x.emptyKRRecoveryBody(makeBody('',{'Content-Length':'1'})),false);
 const accepted=await x.worker.fetch(makeBody(stream()),env);
 assert.ok([410,503].includes(accepted.status),'empty stream reaches dated recovery gate');
 assert.equal((await x.worker.fetch(makeBody(stream([1])),env)).status,405);
 assert.equal((await x.worker.fetch(makeBody(stream(),{Authorization:'Bearer invalid'}),env)).status,401);
 console.log('PASS empty streamed POST accepted, nonempty/invalid body rejected, auth unchanged');
 console.log('PASS date-limited owner-only recovery, full quote/OHLCV gate, conflict preservation and idempotent verification');
 }

 // SQLite-backed storage regression: malformed rows cannot abort a valid batch;
 // repeated/conflicting upstream data cannot replace previously stored OHLCV.
 {
  const {DatabaseSync}=await import('node:sqlite');
  const standalone=await import('../kr-history-store-v17.mjs');
  const embedded=new Function(src.replace('export default {','const worker={')+'\nreturn {validateKRBar,storeKRHistory};')();
  for(const storage of [standalone,embedded]){
   const db=new DatabaseSync(':memory:');
   const DB={prepare(sql){let args=[];return {bind(...v){args=v;return this},async run(){return {meta:{changes:Number(db.prepare(sql).run(...args).changes)}}}}},async batch(stmts){db.exec('BEGIN');try{const out=[];for(const stmt of stmts)out.push(await stmt.run());db.exec('COMMIT');return out;}catch(e){db.exec('ROLLBACK');throw e;}}};
   const base=row(expected);
   assert.equal(storage.validateKRBar({...base,date:Number(expected)},expected),null);
   assert.equal(storage.validateKRBar(base,'20261299'),null);
   assert.equal(storage.validateKRBar({...base,date:'20261129'},expected),null);
   assert.equal(storage.validateKRBar({...base,date:'20261203'},expected),null);
   assert.deepEqual(await storage.storeKRHistory(DB,[{...base,date:Number(expected)},base,base],expected),{accepted:1,conflicts:0,inserted:1,alreadyStored:0});
   assert.deepEqual(await storage.storeKRHistory(DB,[{...base,close:106}],expected),{accepted:1,conflicts:0,inserted:0,alreadyStored:1});
   assert.deepEqual(await storage.storeKRHistory(DB,[row(last),{...row(last),close:106}],expected),{accepted:0,conflicts:1,inserted:0,alreadyStored:0});
   assert.equal(db.prepare('SELECT COUNT(*) AS n FROM kr_daily_history_v17').get().n,1);
   assert.equal(db.prepare('SELECT close FROM kr_daily_history_v17').get().close,105);
   db.close();
  }
  console.log('PASS KR historical storage: strict dates, malformed-row isolation, duplicate accounting and immutable confirmed OHLCV');
 }
