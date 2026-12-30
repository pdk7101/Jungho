import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {auditActiveHistory} from './history-active-reuse.mjs';
const symbol='003280',id='KR:KOSPI:'+symbol;
const registry={schema:'watchlist-v17',catalog:{[id]:{market:'KR',venue:'KOSPI',symbol}},holdings:{['kiwoom-isa|'+id]:{instrumentId:id,archived:false}}};
const sessions=[];
for(let d=new Date('2025-01-01T00:00:00Z');sessions.length<252;d.setUTCDate(d.getUTCDate()+1)){
 if(![0,6].includes(d.getUTCDay()))sessions.push(d.toISOString().slice(0,10).replaceAll('-',''));
}
const expected=sessions.at(-1), reviewedAt=new Date('2026-01-01T12:00:00Z');
function context(rows){
 const bytes=new TextEncoder().encode(JSON.stringify(rows));
 return {market:'KR',mode:'synthetic',reviewedAt,calendar:{verified:true,expectedCompletedVerified:true,evidenceRef:'synthetic weekdays only',sessions,expected},instruments:[{symbol,listingVerified:true,listingDate:sessions[0],evidenceRef:'synthetic listing'}],artifacts:[{bytes,manifest:{reviewed:true,scopeReviewed:true,market:'KR',dataMode:'synthetic',format:'KR_D1_EXPORT',evidenceRef:'synthetic fixture',capturedAt:reviewedAt.toISOString(),sha256:createHash('sha256').update(bytes).digest('hex')}}]};
}
const row=trade_date=>({symbol,trade_date,open:100,high:110,low:90,close:105,volume:1000});
test('real inventory engine reuses 251 synthetic bars and reports one gap',()=>{
 const r=auditActiveHistory(registry,context(sessions.slice(0,-1).map(row)));
 assert.equal(r.status,'INVENTORY_REVIEW_READY');assert.equal(r.totalUnobserved,1);assert.equal(r.tasks[0].date,expected);assert.equal(r.executionAuthorized,false);assert.equal(r.providerCalls,0);
});
test('real inventory engine reports no gaps for complete synthetic coverage',()=>{
 const r=auditActiveHistory(registry,context(sessions.map(row)));
 assert.equal(r.status,'INVENTORY_REVIEW_READY');assert.equal(r.totalUnobserved,0);assert.deepEqual(r.tasks,[]);
});
test('real inventory rejects out-of-scope cached row',()=>{
 const r=auditActiveHistory(registry,context([{...row(expected),symbol:'005930'}]));
 assert.equal(r.status,'WAIT');assert.equal(r.executionAuthorized,false);assert.deepEqual(r.tasks,[]);
});
