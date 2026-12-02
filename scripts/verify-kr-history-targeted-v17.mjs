import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {KR_REVIEWED_SCHEDULE_2026} from '../kr-calendar-v17.mjs';
const src=await fs.readFile(new URL('../private-portfolio-sync-worker.js',import.meta.url),'utf8');
const api=new Function(src.replace('export default {','const worker={')+'\nreturn {worker,repairSessions,missingRepairDates,targetedKRHistory};')();
const upstream=await fs.readFile(new URL('../private-krx-etf-worker.js',import.meta.url),'utf8');
const krx=new Function(upstream.replace('export default {','const worker={')+'\nreturn {worker,repairDates,repairHistory,candidateDays};')();
const symbols=['329200','0167B0','469070','0131V0','455030','278530'];
const expected='20261202',sessions=api.repairSessions(expected);
for(const day of Object.keys(KR_REVIEWED_SCHEDULE_2026.sessions)){
 const a=Object.entries(KR_REVIEWED_SCHEDULE_2026.sessions).filter(([d,v])=>d<=day&&v).map(([d])=>d).slice(-40);
 assert.deepEqual(api.repairSessions(day),a.length===40&&a.at(-1)===day?a:null,day);
}
assert.equal(api.repairSessions('20270104'),null);
const full=sessions.flatMap(trade_date=>symbols.map(symbol=>({symbol,trade_date})));
assert.deepEqual(api.missingRepairDates(sessions,full),{missing:[],request:[]});
const last=sessions.at(-2),older=sessions.at(-3);
const stored=full.filter(x=>!(x.symbol==='329200'&&[expected,last,older].includes(x.trade_date)));
assert.deepEqual(api.missingRepairDates(sessions,stored),{missing:[older,last,expected],request:[last,older]});
assert.deepEqual(api.missingRepairDates(sessions,full.filter(x=>x.trade_date!==expected)).request,[]);
assert.deepEqual(krx.repairDates(last+','+older,expected),[last,older]);
for(const bad of [expected,last+','+last,'20261129','20260230','20260801',last+','+older+',20261127'])assert.equal(krx.repairDates(bad,expected),null);
const row=date=>({id:'reit',code:'329200',date,open:100,high:110,low:90,close:105,volume:10});
const partial=await krx.repairHistory([last,older],'synthetic',async d=>{if(d===older)throw new DOMException('private','TimeoutError');return [row(d)];});
assert.deepEqual(partial.rows,[row(last)]);
assert.deepEqual(partial.errors,[{day:older,reason:'timeout'}]);
let attempts=0;
await krx.repairHistory([last,older],'synthetic',async()=>{attempts++;throw Error('KRX HTTP 429');});
assert.equal(attempts,1);
const authEnv={KRX_VIEW_TOKEN:'synthetic-test-token-long',KRX_AUTH_KEY:'synthetic',KRX_DYNAMIC_ENABLED:'true'};
const req=(q,token=authEnv.KRX_VIEW_TOKEN)=>new Request('https://test.invalid/api/krx-history-dates?'+q,{headers:{Origin:'https://pdk7101.github.io',Authorization:'Bearer '+token}});
assert.equal((await krx.worker.fetch(req('dates='+last,'bad'),authEnv)).status,401);
assert.equal((await krx.worker.fetch(req('dates='+last+'&dates='+older),authEnv)).status,400);
assert.equal((await krx.worker.fetch(req('dates='+last),{...authEnv,KRX_DYNAMIC_ENABLED:'false'})).status,503);
// Actual route handler with synthetic provider response, no real network.
const orig=globalThis.fetch;
try{
 const day=krx.candidateDays()[1];let calls=0;
 globalThis.fetch=async url=>{calls++;assert.equal(new URL(url).searchParams.get('basDd'),day);return Response.json({OutBlock_1:[{ISU_SRT_CD:'329200',BAS_DD:day,TDD_OPNPRC:100,TDD_HGPRC:110,TDD_LWPRC:90,TDD_CLSPRC:105,ACC_TRDVOL:10}]});};
 const result=await krx.worker.fetch(req('dates='+day),authEnv);
 assert.equal(result.status,200);assert.equal((await result.json()).rows.length,1);assert.equal(calls,1);
}finally{globalThis.fetch=orig;}
// D1 and service binding mocks: no requests for complete history, save only
// requested dated rows after partial provider failure, never mutate portfolios.
for(const mode of ['complete','only-current','partial']){
 let calls=0;const writes=[];
 const DB={prepare(sql){assert.match(sql,/kr_daily_history_v17/);return {async run(){},bind(...args){return {sql,args,async all(){return {results:mode==='complete'?full:mode==='only-current'?full.filter(x=>x.trade_date!==expected):stored}}}}};},async batch(items){writes.push(...items);}};
 await api.targetedKRHistory({DB,KRX_QUOTE_URL:'https://test-krx.pdk7101.workers.dev',KRX_QUOTE_TOKEN:'x'.repeat(40),KRX_SERVICE:{async fetch(req){calls++;assert.equal(new URL(req.url).pathname,'/api/krx-history-dates');assert.equal(new URL(req.url).searchParams.get('dates'),last+','+older);return Response.json({...partial,rows:[...partial.rows,row(expected),{...row(last),id:'robot'}]});}}},expected,sessions);
 assert.equal(calls,mode==='partial'?1:0);assert.equal(writes.length,mode==='partial'?1:0);
 if(writes.length)assert.deepEqual(writes[0].args,['329200',last,100,110,90,105,10]);
}
console.log('PASS reviewed calendar parity, exact missing-date repair, partial preservation, current-day guard, auth and rate-limit stop');
