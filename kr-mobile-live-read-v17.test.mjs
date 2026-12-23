import test from 'node:test';
import assert from 'node:assert/strict';
import {inspectCandidate,SQL} from './scripts/inspect-v17-live-candidate.mjs';
const env={V17_CF_ACCOUNT_ID:'a'.repeat(32),V17_CF_D1_ID:'12345678-1234-1234-1234-123456789abc',V17_CF_D1_READ_TOKEN:'synthetic_token_not_a_real_credential'};
const day='20261223',row={trade_date:day,symbols:6,verified:0,received_at:'2026-12-23T10:00:00.000Z'};
const response=(results,meta={changed_db:false,changes:0,rows_written:0})=>Response.json({success:true,result:[{success:true,results,meta}]});
test('fixed parameterized SELECT, one HTTPS call and no data promotion',async()=>{
 let calls=0;
 const p=await inspectCandidate(env,day,async(url,q)=>{
  calls++;assert.equal(new URL(url).origin,'https://api.cloudflare.com');assert.equal(q.method,'POST');assert.equal(q.redirect,'error');assert.equal(q.headers.Authorization,'Bearer '+env.V17_CF_D1_READ_TOKEN);assert.deepEqual(JSON.parse(q.body),{sql:SQL,params:[day]});assert.match(SQL,/^SELECT /);
  return response([row]);
 });
 assert.equal(calls,1);assert.deepEqual(p,{tradeDate:day,automaticUploadConfirmed:false,independentKRXVerified:false,signalEligible:false,state:'stored_candidate',symbols:6,receivedKst:'2026-12-23T19:00:00.000+09:00'});
 assert.ok(!JSON.stringify(p).includes(env.V17_CF_D1_READ_TOKEN));
});
test('missing row is not success or automated collection proof',async()=>{
 const p=await inspectCandidate(env,day,async()=>response([]));assert.equal(p.state,'not_stored');assert.equal(p.automaticUploadConfirmed,false);
});
test('bad credentials or dates never call network',async()=>{
 for(const [e,d] of [[{},day],[env,'20260230'],[env,"20261223'"]]){
  await assert.rejects(()=>inspectCandidate(e,d,async()=>assert.fail('network')));
 }
});
test('auth failures, malformed responses, unexpected rows and write metadata fail closed',async()=>{
 for(const [r,err] of [[new Response('',{status:403}),/read_permission_denied/],[new Response('secret upstream body',{status:500}),/api_http_failed/],[Response.json({success:false}),/invalid_api_result/],[response([row,row]),/unexpected_result_count/],[response([{...row,symbols:5}]),/unexpected_candidate_metadata/],[response([{...row,verified:1}]),/unexpected_candidate_metadata/],[response([row],{changed_db:true}),/unexpected_write_metadata/]]) {
  let calls=0;await assert.rejects(()=>inspectCandidate(env,day,async()=>{calls++;return r;}),err);assert.equal(calls,1);
 }
});
