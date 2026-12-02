import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {closeContext,tradingDate} from './us-close-calendar.mjs';
async function verifySchedule(file){
const source=await fs.readFile(new URL('../'+file,import.meta.url),'utf8');
const {default:worker}=await import('data:text/javascript;base64,'+Buffer.from(source).toString('base64'));
let calls=0;
const env={DB:{prepare(){calls++;throw Error('unexpected DB access')}},KRX_QUOTE_URL:'https://test-krx.pdk7101.workers.dev',KRX_QUOTE_TOKEN:'x'.repeat(40)};
const ctx={waitUntil(){throw Error('unexpected scheduling')}};
await worker.scheduled({scheduledTime:Date.parse('2026-11-30T09:00:00Z')},env,ctx);
await worker.scheduled({scheduledTime:Date.parse('2026-11-29T09:00:00Z')},{...env,KR_SCHEDULED_AUTHORIZED:'true'},ctx);
await worker.scheduled({scheduledTime:Date.parse('2026-11-30T09:01:00Z')},{...env,KR_SCHEDULED_AUTHORIZED:'true'},ctx);
assert.equal(calls,0);
console.log('PASS Korean scheduled refresh negative gates');

const now=Date.now(),date=new Date(now-86400000).toISOString().slice(0,10).replaceAll('-','');
let saved=null,requests=0,pending=null;
const db={prepare(sql){
 assert.ok(sql.includes('market_valuation'));assert.ok(!sql.includes('portfolio_sync'));
 return {bind(...args){return {async first(){return null},async run(){saved=args}}},async run(){}};
}};
await worker.scheduled({scheduledTime:Date.parse('2026-11-30T09:00:00Z')},{...env,DB:db,KR_SCHEDULED_AUTHORIZED:'true',KRX_SERVICE:{async fetch(req){
 requests++;assert.equal(new URL(req.url).pathname,'/api/krx-history');
 return Response.json({ok:true,page:0,latestExpected:date,rows:[{id:'reit',code:'329200',date,close:4000}]});
}}},{waitUntil(p){pending=p}});
assert.ok(pending);await pending;
assert.equal(requests,1);assert.equal(saved[0],'kr');assert.equal(JSON.parse(saved[2]).reit.amount,4000);
console.log('PASS Korean scheduled refresh writes only market cache');

const iid='KR:KRX-ETF:329200',tasks=[],writes=[],paths=[];
const db2={prepare(sql){
 assert.ok(sql.includes('market_valuation')||sql.includes('kr_dynamic_close_v17'));
 return {async run(){},bind(...args){return {async first(){return null},async run(){writes.push({sql,args})}}}};
}};
await worker.scheduled({scheduledTime:Date.parse('2026-11-30T09:00:00Z')},{...env,DB:db2,KR_SCHEDULED_AUTHORIZED:'true',KR_DYNAMIC_SCHEDULED_AUTHORIZED:'true',US_QUOTE_URL:'https://jungho-v17.pdk7101.workers.dev',US_QUOTE_TOKEN:'u'.repeat(40),US_SERVICE:{async fetch(req){
 assert.equal(new URL(req.url).pathname,'/watchlist');
 return Response.json({schema:'watchlist-v17',catalog:{[iid]:{market:'KR',venue:'KRX-ETF',symbol:'329200'}},holdings:{['kiwoom-isa|'+iid]:{instrumentId:iid,archived:false},['toss-kr|'+iid]:{instrumentId:iid,archived:false}}});
}},KRX_SERVICE:{async fetch(req){
 const path=new URL(req.url).pathname;paths.push(path);
 if(path==='/api/krx-history')return Response.json({ok:true,page:0,latestExpected:date,rows:[{id:'reit',code:'329200',date,close:4000}]});
 assert.equal(path,'/api/krx-dynamic-close');assert.equal(req.method,'POST');
 assert.deepEqual(await req.json(),{instruments:[{venue:'KRX-ETF',symbol:'329200'}]});
 return Response.json({schema:'krx-dynamic-close-v17',realTime:false,asOfCandidate:date,byId:{[iid]:{id:iid,venue:'KRX-ETF',symbol:'329200',date,close:4000,currency:'KRW',source:'KRX 공식 일별매매정보'}}});
}}},{waitUntil(p){tasks.push(p)}});
await Promise.all(tasks);
assert.equal(tasks.length,2);assert.equal(paths.length,2);
const dynamicWrite=writes.find(x=>x.sql.includes('INSERT INTO kr_dynamic_close_v17'));
assert.ok(dynamicWrite);assert.deepEqual(dynamicWrite.args.slice(0,3),[iid,date,4000]);
assert.ok(writes.some(x=>x.sql.includes('INSERT INTO market_valuation')));
console.log('PASS dynamic scheduled collection and isolated cache write');

for(const time of ['2026-11-29T23:29:00Z','2026-11-29T23:31:00Z','2026-11-28T23:30:00Z'])await worker.scheduled({scheduledTime:Date.parse(time)},{...env,KR_SCHEDULED_AUTHORIZED:'true'},ctx);
for(const time of ['2026-11-29T22:00:00Z','2026-11-29T23:30:00Z','2026-11-30T09:00:00Z','2026-11-30T11:00:00Z','2026-11-30T13:00:00Z']){
 let task;await worker.scheduled({scheduledTime:Date.parse(time)},{...env,DB:db,KR_SCHEDULED_AUTHORIZED:'true',KRX_SERVICE:{async fetch(){return Response.json({ok:true,page:0,latestExpected:date,rows:[{id:'reit',code:'329200',date,close:4000}]})}}},{waitUntil(p){task=p}});assert.ok(task,time);await task;
}
assert.equal(calls,0);
console.log('PASS five KST collection slots including 08:30 and weekend exclusion');

for(const mode of ['disabled','enabled','db-error']){
 const historyWrites=[],valuationWrites=[],pending=[];let requests=0;
 const historyDate='20261127';
 const db3={prepare(sql){
  assert.ok(sql.includes('market_valuation')||sql.includes('kr_daily_history_v17'));
  if(sql.includes('kr_daily_history_v17')&&mode==='db-error')throw Error('mock history DB failure');
  return {async run(){},bind(...args){return {sql,args,async first(){return null},async run(){valuationWrites.push({sql,args})}}}};
 },async batch(items){historyWrites.push(...items)}};
 await worker.scheduled({scheduledTime:Date.parse('2026-11-30T09:00:00Z')},{...env,DB:db3,KR_SCHEDULED_AUTHORIZED:'true',KR_HISTORY_SCHEDULED_AUTHORIZED:mode==='disabled'?'false':'true',KRX_SERVICE:{async fetch(req){
  requests++;assert.equal(new URL(req.url).pathname,'/api/krx-history');
  const bar={id:'reit',code:'329200',date:historyDate,open:4000,high:4100,low:3900,close:4000,volume:1000};
  return Response.json({ok:true,page:0,latestExpected:historyDate,rows:[bar,bar,{...bar,id:'robot'},{...bar,date:'20261128'}]});
 }}},{waitUntil(p){pending.push(p)}});
 await Promise.all(pending);
 assert.equal(requests,1);
 assert.equal(historyWrites.length,mode==='enabled'?1:0);
 if(mode==='enabled')assert.deepEqual(historyWrites[0].args,['329200',historyDate,4000,4100,3900,4000,1000]);
 assert.ok(valuationWrites.some(x=>x.sql.includes('INSERT INTO market_valuation')));
}
console.log('PASS scheduled history opt-in, one upstream call, isolated writes and failure containment');

for(const mode of ['needed','complete','partial']){
 const paths=[],marks=[],tasks=[],bars=[],date='20261127';
 const db={prepare(sql){return {async run(){},bind(...args){return {async first(){return null},async all(){return {results:sql.includes('COUNT(*)')?['329200','0167B0','469070','0131V0','455030','278530'].map(symbol=>({symbol,n:mode==='complete'?40:14})):[]}},async run(){if(sql.includes('INSERT OR IGNORE INTO kr_history_backfill_v17'))marks.push(args)}}}}},async batch(items){bars.push(...items)}};
 await worker.scheduled({scheduledTime:Date.parse('2026-11-30T09:00:00Z')},{...env,DB:db,KR_SCHEDULED_AUTHORIZED:'true',KR_HISTORY_SCHEDULED_AUTHORIZED:'true',KR_HISTORY_BACKFILL_AUTHORIZED:'true',KRX_SERVICE:{async fetch(req){const page=Number(new URL(req.url).searchParams.get('page'));paths.push(page);return Response.json({ok:true,page,latestExpected:date,errors:mode==='partial'&&page?[{day:'20261105'}]:[],rows:[{id:'reit',code:'329200',date:page?'20261105':date,open:4000,high:4100,low:3900,close:4000,volume:1000}]})}}},{waitUntil(p){tasks.push(p)}});
 await Promise.all(tasks);
 assert.deepEqual(paths,mode==='complete'?[0]:[0,1]);
 assert.equal(marks.length,mode==='needed'?1:0);
 assert.equal(bars.length,mode==='complete'?1:2);
}
console.log('PASS backfill bounded requests, sufficient history stop and partial retry');

 // US refresh uses existing morning slots independently of KRX and never writes portfolio data.
 const usOriginalFetch=globalThis.fetch;
 const usDate=closeContext(new Date()).expected;
 const usISO=usDate.slice(0,4)+'-'+usDate.slice(4,6)+'-'+usDate.slice(6);
 const usBars=[];
 for(let time=Date.parse(usISO);usBars.length<40;time-=86400000){
  const date=new Date(time).toISOString().slice(0,10).replaceAll('-','');
  if(tradingDate(date))usBars.unshift({date,open:10,high:10,low:10,close:10});
 }
 const usBody={market:'US',currency:'USD',isRealtime:false,fetchedAt:new Date().toISOString(),calendarKnown:true,expectedDate:usDate,fx:{ok:true,usdKrw:1400,observedAt:new Date(Date.now()-3600000).toISOString()},items:[{id:'schd',ticker:'SCHD',currency:'USD',ok:true,date:usDate,expectedDate:usDate,closeStatus:'current',close:10,bars:usBars}]};
 try{
  for(const mode of ['disabled','evening','success','http-error','bad-bars','duplicate-bars','stale-date','stale-fx','future-fx','duplicate-symbol','unknown-calendar','legacy-success','legacy-stale-publication','legacy-stale-item','legacy-partial-schema','future-publication','older']){
   let requests=0;const tasks=[],writes=[];
   const prior=mode==='older'?{schd:{usd:12,date:new Date().toISOString().slice(0,10),amount:16800,fxRate:1400,fxAt:usBody.fx.observedAt,source:'미국 확정 일봉 × 공통 참고환율'}}:{};
   const mockDB={prepare(sql){
    assert.ok(sql.includes('market_valuation'));assert.ok(!sql.includes('portfolio_sync'));
    return {async run(){},bind(...args){assert.equal(args[0],'us');return {async first(){return {slot:-1,payload:JSON.stringify(prior)}},async run(){writes.push(args)}}}};
   }};
   globalThis.fetch=async (url,options)=>{requests++;assert.equal(url,'https://pdk7101.github.io/Jungho/us-quotes.json');assert.equal(options.redirect,'error');assert.ok(!options.headers.Authorization);
    if(mode==='http-error')return new Response('',{status:502});
    const q=usBody.items[0];
    const {calendarKnown,expectedDate,...legacyBody}=usBody;
    const {expectedDate:itemExpected,closeStatus,...legacyItem}=q;
    return Response.json(mode==='bad-bars'?{...usBody,items:[{...q,bars:[]}]}:
     mode==='duplicate-bars'?{...usBody,items:[{...q,bars:[usBars[1],...usBars.slice(1)]}]}:
     mode==='stale-date'?{...usBody,expectedDate:usBars.at(-2).date}:
     mode==='stale-fx'?{...usBody,fx:{...usBody.fx,observedAt:new Date(Date.now()-4*86400000).toISOString()}}:
     mode==='future-fx'?{...usBody,fx:{...usBody.fx,observedAt:new Date(Date.now()+86400000).toISOString()}}:
     mode==='duplicate-symbol'?{...usBody,items:[q,q]}:
     mode==='unknown-calendar'?{...usBody,calendarKnown:false}:
     mode==='legacy-success'?{...legacyBody,items:[legacyItem]}:
     mode==='legacy-stale-publication'?{...legacyBody,fetchedAt:new Date(Date.now()-7*86400000).toISOString(),items:[legacyItem]}:
     mode==='legacy-stale-item'?{...legacyBody,items:[{...legacyItem,date:usBars.at(-2).date}]}:
     mode==='legacy-partial-schema'?{...legacyBody,calendarKnown:true,items:[legacyItem]}:
     mode==='future-publication'?{...usBody,fetchedAt:new Date(Date.now()+86400000).toISOString()}:usBody);
   };
   const messages=[],originalLog=console.log;
   try{
    console.log=(...args)=>messages.push(args);
    await worker.scheduled({scheduledTime:Date.parse(mode==='evening'?'2026-11-30T09:00:00Z':'2026-11-30T22:00:00Z')},{DB:mockDB,US_VALUATION_SCHEDULED_AUTHORIZED:mode==='disabled'?'false':'true'},{waitUntil(p){tasks.push(p)}});
    await Promise.all(tasks);
   }finally{console.log=originalLog;}
   if(file==='private-portfolio-sync-worker.js'){
    const expectedErrors={'http-error':'published_http','bad-bars':'published_empty','duplicate-bars':'published_empty','stale-date':'published_schema','stale-fx':'published_fx','future-fx':'published_fx','duplicate-symbol':'published_empty','unknown-calendar':'published_schema','legacy-stale-publication':'published_date','legacy-stale-item':'published_empty','legacy-partial-schema':'published_schema','future-publication':'published_date'};
    const errors=messages.filter(x=>x[0]==='US_VALUATION_SCHEDULED_ERROR');
    assert.deepEqual(errors,expectedErrors[mode]?[['US_VALUATION_SCHEDULED_ERROR',expectedErrors[mode],usDate]]:[],mode);
   }
   assert.equal(requests,['disabled','evening'].includes(mode)?0:1,mode);
   assert.equal(writes.length,['success','legacy-success'].includes(mode)?1:0,mode);
   if(['success','legacy-success'].includes(mode)){const data=JSON.parse(writes[0][2]);assert.equal(data.schd.date,usISO);assert.equal(data.schd.amount,14000);}
  }
 }finally{globalThis.fetch=usOriginalFetch;}
 console.log('PASS opt-in independent US morning valuation, dated cache, no portfolio writes, failure and stale preservation');

// Check the embedded deployment calendar against the existing shared calendar.
const embedded=new Function(source.replace('export default {','const worker={')+'\nreturn scheduledUSCalendar;')();
for(let t=Date.parse('2026-01-01T00:00:00Z');t<Date.parse('2029-01-02T00:00:00Z');t+=6*3600000){
 const d=new Date(t);assert.deepEqual(embedded.closeContext(d),closeContext(d));
}
assert.equal(embedded.consecutiveBars(usBars),true);
assert.equal(embedded.consecutiveBars([usBars[1],...usBars.slice(1)]),false);
console.log('PASS embedded US calendar parity including holidays, early closes, DST and unknown calendar');

}
await verifySchedule('private-portfolio-sync-worker.js');
await verifySchedule('private-portfolio-sync-us-only-candidate-v17.js');

 // Regression from the actual 2026-12-02 08:30 upstream timeout.
 // Existing unified opt-in must save verified latest closes BEFORE the recent
 // history request. A failed page cannot discard those closes or the prior cache.
{
 const src=await fs.readFile(new URL('../private-portfolio-sync-worker.js',import.meta.url),'utf8');
 const {default:worker}=await import('data:text/javascript;base64,'+Buffer.from(src).toString('base64'));
 let d=new Date(Date.now()-86400000);while([0,6].includes(d.getUTCDay()))d.setUTCDate(d.getUTCDate()-1);
 const date=d.toISOString().slice(0,10).replaceAll('-','');
 const iid='KR:KRX-ETF:329200',bar={id:'reit',code:'329200',date,open:4000,high:4100,low:3900,close:4000,volume:1000};
 const prior={robot:{amount:9999,date:d.toISOString().slice(0,10),source:'KRX 공식 확정 종가'}};
 for(const mode of ['502','success']){
  const order=[],writes=[],history=[],tasks=[],logs=[],original=console.log;
  const DB={prepare(sql){
   assert.ok(sql.includes('market_valuation')||sql.includes('kr_dynamic_close_v17')||sql.includes('kr_daily_history_v17')||sql.includes('kr_history_backfill_v17')||sql.includes('kr_history_attempt_v17'));
   return {async run(){},bind(...args){return {sql,args,async first(){return {slot:-1,payload:JSON.stringify(prior)}},async all(){return {results:sql.includes('COUNT(*)')?['329200','0167B0','469070','0131V0','455030','278530'].map(symbol=>({symbol,n:40})):[]}},async run(){if(sql.includes('INSERT INTO market_valuation')){order.push('valuation');writes.push(args)}}}}};
  },async batch(items){history.push(...items)}};
  const env={DB,KR_SCHEDULED_AUTHORIZED:'true',KR_DYNAMIC_SCHEDULED_AUTHORIZED:'true',KR_UNIFIED_SCHEDULED_AUTHORIZED:'true',KR_HISTORY_SCHEDULED_AUTHORIZED:'true',KR_HISTORY_BACKFILL_AUTHORIZED:'true',
   KRX_QUOTE_URL:'https://test-krx.pdk7101.workers.dev',KRX_QUOTE_TOKEN:'x'.repeat(40),
   US_QUOTE_URL:'https://jungho-v17.pdk7101.workers.dev',US_QUOTE_TOKEN:'u'.repeat(40),
   US_SERVICE:{async fetch(){return Response.json({schema:'watchlist-v17',catalog:{[iid]:{market:'KR',venue:'KRX-ETF',symbol:'329200'}},holdings:{['kiwoom-isa|'+iid]:{instrumentId:iid,archived:false}}})}},
   KRX_SERVICE:{async fetch(req){
    const path=new URL(req.url).pathname;
    if(path==='/api/krx-dynamic-close'){
     order.push('dynamic');
     const input=await req.json();assert.equal(input.instruments.length,10);
     return Response.json({schema:'krx-dynamic-close-v17',realTime:false,asOfCandidate:date,errors:[],historyRows:[bar],byId:{[iid]:{id:iid,symbol:'329200',venue:'KRX-ETF',date,close:4000,currency:'KRW',source:'KRX 공식 일별매매정보'}}});
    }
    assert.equal(path,'/api/krx-history');order.push('history');
    return mode==='502'?new Response('',{status:502}):Response.json({ok:true,page:0,latestExpected:date,rows:[bar],errors:[]});
   }}};
  try{console.log=(...x)=>logs.push(x);await worker.scheduled({scheduledTime:Date.parse('2026-11-30T23:30:00Z')},env,{waitUntil(p){tasks.push(p)}});await Promise.all(tasks);}
  finally{console.log=original;}
  assert.deepEqual(order,['dynamic','valuation','history'],mode);
  assert.equal(writes.length,1);const saved=JSON.parse(writes[0][2]);
  assert.equal(saved.reit.amount,4000);assert.deepEqual(saved.robot,prior.robot);
  assert.equal(history.length,mode==='502'?1:2);
  assert.ok(logs.some(x=>x[0]==='KR_HISTORY_PAGE0_FETCH'&&x[1]===(mode==='502'?502:200)));
 }
 console.log('PASS unified latest valuation survives historical page HTTP 502 and preserves prior prices');
}

{
 const src=await fs.readFile(new URL('../private-portfolio-sync-worker.js',import.meta.url),'utf8');
 const classify=new Function(src.replace('export default {','const worker={')+'\nreturn usValuationFailureCode;')();
 assert.equal(classify(new Error('published_date')),'published_date');
 assert.equal(classify({name:'TimeoutError',message:'synthetic secret not logged'}),'timeout');
 assert.equal(classify(new Error('synthetic private provider response')),'network_or_storage');
 console.log('PASS sanitized US scheduled error classifications without provider text');
}

 // The public source is preferred. Reuse only authorized private cache with
 // independently validated raw valuation provenance and dated common FX.
{
 const src=await fs.readFile(new URL('../private-portfolio-sync-worker.js',import.meta.url),'utf8');
 const api=new Function(src.replace('export default {','const worker={')+'\nreturn {scheduledUSWithFallback,privateUSItems,privateUSFx};')();
 const now=Date.parse('2026-12-02T00:00:00Z'),expected='20261201',bars=[];
 for(let d=Date.parse('2026-12-01');bars.length<40;d-=86400000){
  const date=new Date(d).toISOString().slice(0,10).replaceAll('-','');
  if(tradingDate(date))bars.unshift({date,open:10,high:11,low:9,close:10});
 }
 const q={symbol:'SCHD',currency:'USD',date:expected,expectedDate:expected,status:'ready',barCount:40,bars,close:10,analysisVersion:3,source:'Alpaca SIP split daily',valuationSource:'Alpaca SIP raw daily'};
 const cache={schema:'us-private-daily-v17',cachedOnly:true,expectedDate:expected,bySymbol:{SCHD:q}};
 const fxAt='2026-11-30T12:00:00Z',prior={schd:{usd:9,date:'2026-11-30',amount:12600,fxRate:1400,fxAt,source:'미국 확정 일봉 × 공통 참고환율'},agnc:{usd:8,date:'2026-11-30',amount:11200,fxRate:1400,fxAt,source:'미국 확정 일봉 × 공통 참고환율'}};
 assert.equal(api.privateUSItems(cache,expected,prior).length,1);
 assert.equal(api.privateUSItems({...cache,bySymbol:{SCHD:{...q,analysisVersion:2,source:'Alpaca SIP raw daily'}}},expected,prior).length,1);
 for(const patch of [{valuationSource:'unknown'},{source:'Yahoo Finance 비공식 일봉'},{date:'20261130'},{close:11},{barCount:39},{bars:bars.slice(1)},{symbol:'AGNC'},{currency:'KRW'},{status:'history_incomplete'}])
  assert.equal(api.privateUSItems({...cache,bySymbol:{SCHD:{...q,...patch}}},expected,prior).length,0);
 assert.equal(api.privateUSItems({...cache,cachedOnly:false},expected,prior).length,0);
 assert.equal(api.privateUSItems(cache,expected,{schd:{date:'2026-12-01',usd:99}}).length,0);
 assert.equal(api.privateUSFx({...prior,agnc:{...prior.agnc,fxRate:1500}},now),null);
 const original=globalThis.fetch;
 try{
  for(const mode of ['success','disabled','stale-fx','wrong-cache','http-error','public-ready','newer-slot']){
   const writes=[];let calls=0,published=0;
   const data=mode==='stale-fx'?Object.fromEntries(Object.entries(prior).map(([k,v])=>[k,{...v,fxAt:'2026-11-20T00:00:00Z'}])):prior;
   const DB={prepare(sql){assert.ok(sql.includes('market_valuation'));return {async run(){},bind(...args){assert.equal(args[0],'us');return {async first(){return {slot:mode==='newer-slot'?Math.floor(now/300000):-1,payload:JSON.stringify(data)}},async run(){writes.push(args)}}}}}};
   globalThis.fetch=async(url,opts)=>{
    published++;assert.equal(url,'https://pdk7101.github.io/Jungho/us-quotes.json');assert.ok(!opts.headers.Authorization);
    if(mode==='public-ready')return Response.json({market:'US',currency:'USD',isRealtime:false,fetchedAt:new Date(now).toISOString(),fx:{ok:true,usdKrw:1400,observedAt:fxAt},items:[{id:'schd',ticker:'SCHD',ok:true,currency:'USD',date:expected,close:10,bars}]});
    return Response.json({market:'US',currency:'USD',isRealtime:false,fetchedAt:'2026-11-30T22:00:00Z',items:[]});
   };
   const env={DB,US_PRIVATE_DAILY_VALUATION_AUTHORIZED:mode==='disabled'?'false':'true',US_QUOTE_URL:'https://jungho-v17.pdk7101.workers.dev',US_QUOTE_TOKEN:'u'.repeat(40),US_SERVICE:{async fetch(req){calls++;assert.equal(req.method,'GET');assert.equal(new URL(req.url).pathname,'/daily');return mode==='http-error'?new Response('',{status:503}):Response.json(mode==='wrong-cache'?{...cache,expectedDate:'20261130'}:cache);}}};
   if(['success','public-ready'].includes(mode))await api.scheduledUSWithFallback(env,now);
   else await assert.rejects(api.scheduledUSWithFallback(env,now),/published_date/);
   assert.equal(published,1);assert.equal(calls,['success','wrong-cache','http-error'].includes(mode)?1:0,mode);
   assert.equal(writes.length,['success','public-ready'].includes(mode)?1:0,mode);
   if(writes.length){const v=JSON.parse(writes[0][2]);assert.equal(v.schd.amount,14000);assert.equal(v.schd.date,'2026-12-01');assert.equal(v.agnc.date,'2026-11-30');if(mode==='success')assert.match(v.schd.source,/Alpaca 원시/);}
  }
 }finally{globalThis.fetch=original;}
 console.log('PASS private US cache fallback: authorized, raw provenance, FX freshness, no extra provider calls, prior preservation');
}

// Unified fallback history must preserve earlier official bars without turning
// them into current valuation prices or today's freshness proof.
{
 const src=await fs.readFile(new URL('../private-portfolio-sync-worker.js',import.meta.url),'utf8');
 const api=new Function(src.replace('export default {','const worker={')+'\nreturn {unifiedKRHistory,krValuation};')();
 const expected='20261202',prior='20261201',bar={id:'reit',code:'329200',date:prior,open:4000,high:4100,low:3900,close:4000,volume:100};
 const b=api.unifiedKRHistory({asOfCandidate:expected,historyRows:[bar,{...bar,date:'20261203'},{...bar,id:'robot'}],byId:{'KR:KRX-ETF:329200':{id:'KR:KRX-ETF:329200',symbol:'329200',venue:'KRX-ETF',currency:'KRW',source:'KRX 공식 일별매매정보',date:prior,close:4000}}});
 assert.deepEqual(b.rows,[bar]);assert.equal(b.extraQuotes.length,0);assert.equal(b.rows.filter(q=>q.date===expected).length,0);
 assert.deepEqual(api.krValuation({...b,rows:b.rows.filter(q=>q.date===expected)},{},Date.parse('2026-12-02T12:00:00Z')),{});
}
console.log('PASS preserve dated fallback OHLCV without promoting stale prices');
