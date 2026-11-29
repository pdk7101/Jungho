import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
const source=await fs.readFile(new URL('../private-portfolio-sync-worker.js',import.meta.url),'utf8');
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
