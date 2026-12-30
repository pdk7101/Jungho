import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {openTimedNoteStore} from './timed-note-revision.mjs';
import {reviewSavedNote} from './saved-note-review.mjs';
function use(fn,{us=false,quantity='2',stalePosition=false}={}){
 const db=new DatabaseSync(':memory:');
 const instrumentId=us?'US:US:FIXTURE':'KR:KOSPI:000001',currency=us?'USD':'KRW',basisId='fixture',accountId='fixture';
 const common={instrumentId,currency,syntheticOnly:true},scope={...common,accountId,quantity};
 const asOf=us?'2026-12-28T21:00:00.000Z':'2026-12-28T07:00:00.000Z',observedAt=us?'2026-12-28T22:00:00.000Z':'2026-12-28T08:00:00.000Z';
 const calendar=[];
 for(let t=Date.parse('2026-12-28');calendar.length<253;t+=86400000){const d=new Date(t);if(d.getUTCDay()%6!==0)calendar.push(d.toISOString().slice(0,10))}
 const cutoff=calendar[252],bar=(i,close)=>({...common,basisId,basis:'SPLIT_ADJUSTED',final:true,date:calendar[i],close});
 const d=(id,ex,paid,amount)=>({...common,basisId,id,exDate:calendar[ex],paidDate:calendar[paid],amount,basis:'SPLIT_ADJUSTED_PER_SHARE',gross:true});
 const x={syntheticOnly:true,observedAt,note:{id:'n1',category:'instrument',title:'fixture',body:'fixture only',createdAt:observedAt,instrumentId},quote:{...common,asOf,close:us?'100':'1000',final:true},position:{...scope,asOf:stalePosition?'2026-12-25T07:00:00.000Z':asOf,averagePrice:'800'},decision:{...common,asOf,signal:'BUY',reason:'fixture',quoteAsOf:asOf}};
 const flow=(i,fx,fee,tax)=>({...scope,date:calendar[i],fx,fee,tax});
 const args={sandboxAuthorized:true,syntheticOnly:true,timedRevision:true,id:'n1',revision:1,calendar,cutoff,bars:[bar(0,x.quote.close),bar(30,us?'110':'1100'),bar(90,us?'90':'900'),bar(252,us?'120':'1200')],evidence:{...common,basisId,calendarReviewed:true,sessionDate:calendar[0],quoteAsOf:asOf,rawClose:x.quote.close,noSplitThrough:cutoff},cash:{...common,basisId,completeThrough:cutoff,distributions:[d('d1',1,5,us?'2':'20'),d('d2',31,40,us?'3':'30')]},netEvidence:{...scope,basisId,noteId:'n1',revision:1,fixedHolding:true,completeThrough:cutoff,unchangedQuantityThrough:cutoff,entry:flow(0,us?'1000':'1',us?'1':'10'),exits:[flow(30,us?'1100':'1',us?'1':'10',us?'2':'20'),flow(90,us?'1100':'1',us?'1':'10',us?'2':'20'),flow(252,us?'1100':'1',us?'1':'10',us?'2':'20')],cash:[{...flow(5,us?'1050':'1',us?'0':'1',us?'1':'5'),id:'d1'},{...flow(40,us?'1050':'1','0',us?'1':'6'),id:'d2'}]}};
 try{assert.equal(openTimedNoteStore(db,{sandboxAuthorized:true}).save(x,0).status,'TIMED_NOTE_SAVED');fn(db,args)}finally{db.close()}
}
const r=(db,a)=>reviewSavedNote(db,a).results;
test('KRW baseline close times saved quantity, fees and cash exact',()=>use((db,a)=>{const p=r(db,a);assert.equal(p[0].netKRW.returnBasisPoints,'965');assert.equal(p[1].netKRW.returnBasisPoints,'-756');assert.equal(p[0].netKRW.actualAccountPerformance,false);assert.equal(p[0].grossCash.totalBasisPoints,'1200')}));
test('USD dated FX conversion and withholding',()=>use((db,a)=>{assert.equal(r(db,a)[0].netKRW.returnBasisPoints,'2032')},{us:true}));
test('account, quantity, basis and revision mismatches block independently',()=>use((db,a)=>{for(const [k,v] of Object.entries({accountId:'other',quantity:'3',basisId:'wrong',revision:2})){const b={...a,netEvidence:{...a.netEvidence,[k]:v}};assert.equal(r(db,b)[0].netKRW.reason,'ACCOUNT_SCOPE')}}));
test('stale snapshot quantity evidence blocked',()=>use((db,a)=>assert.equal(r(db,a)[0].netKRW.reason,'HOLDING_COVERAGE'),{stalePosition:true}));
test('incomplete holding coverage stops only unsupported horizons',()=>use((db,a)=>{a.netEvidence.unchangedQuantityThrough=a.calendar[30];const p=r(db,a);assert.equal(p[0].netKRW.status,'NET_RETURN_READY');assert.equal(p[1].netKRW.reason,'HOLDING_COVERAGE');assert.equal(p[1].grossCash.status,'CASH_RETURN_READY')}));
test('missing fee or tax cannot be silently zero',()=>use((db,a)=>{delete a.netEvidence.exits[0].tax;assert.equal(r(db,a)[0].netKRW.status,'WAIT');delete a.netEvidence.cash[0].fee;assert.equal(r(db,a)[1].netKRW.status,'WAIT')}));
test('duplicate and unexpected cash ids rejected',()=>use((db,a)=>{const c=a.netEvidence.cash[0];a.netEvidence.cash.push({...c});assert.equal(r(db,a)[0].netKRW.reason,'CASH_SCOPE');a.netEvidence.cash.pop();a.netEvidence.cash.push({...c,id:'extra'});assert.equal(r(db,a)[0].netKRW.reason,'CASH_LINK')}));
test('cash payment date mismatch and absent row rejected',()=>use((db,a)=>{a.netEvidence.cash[0].date=a.calendar[6];assert.equal(r(db,a)[0].netKRW.reason,'CASH_LINK');a.netEvidence.cash.shift();assert.equal(r(db,a)[0].netKRW.reason,'CASH_LINK')}));
test('gross cash coverage is a prerequisite',()=>use((db,a)=>{delete a.cash;const p=r(db,a)[0];assert.equal(p.status,'READY');assert.equal(p.netKRW.reason,'GROSS_CASH_REQUIRED')}));
test('missing target exit and duplicate exit date rejected',()=>use((db,a)=>{const e=a.netEvidence.exits.shift();assert.equal(r(db,a)[0].netKRW.reason,'EXIT_MISSING');a.netEvidence.exits=[e,e,a.netEvidence.exits[0]];assert.equal(r(db,a)[0].netKRW.reason,'EXIT_SCOPE')}));
test('sub-precision gross blocked rather than rounded',()=>use((db,a)=>{assert.equal(r(db,a)[0].netKRW.reason,'AMOUNT_PRECISION')},{quantity:'0.000000000001'}));
test('read-only review and missing net data remains WAIT',()=>use((db,a)=>{db.exec('PRAGMA query_only=ON');assert.equal(r(db,a)[0].netKRW.status,'NET_RETURN_READY');delete a.netEvidence;assert.equal(r(db,a)[0].netKRW.reason,'ACCOUNT_FLOW_LINK_REQUIRED')}));
test('KRW nonidentity FX and changing holding are rejected',()=>use((db,a)=>{a.netEvidence.entry.fx='1000';assert.equal(r(db,a)[0].netKRW.status,'WAIT');a.netEvidence.entry.fx='1';a.netEvidence.fixedHolding=false;assert.equal(r(db,a)[0].netKRW.reason,'ACCOUNT_SCOPE')}));
test('pending and missing prices propagate to net',()=>use((db,a)=>{a.bars=a.bars.slice(0,2);a.cutoff=a.calendar[90];a.evidence.noSplitThrough=a.cutoff;a.cash.completeThrough=a.cutoff;a.netEvidence.completeThrough=a.cutoff;a.netEvidence.unchangedQuantityThrough=a.cutoff;a.netEvidence.exits.pop();const p=r(db,a);assert.deepEqual(p.map(x=>x.netKRW.status),['NET_RETURN_READY','MISSING_PRICE','PENDING'])}));
