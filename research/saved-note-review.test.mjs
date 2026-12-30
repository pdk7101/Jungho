import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {openNoteSnapshotStore} from './invest-note-snapshot-store.mjs';
import {reviewSavedNote} from './saved-note-review.mjs';
function fixture(fn){
 const db=new DatabaseSync(':memory:');
 const store=openNoteSnapshotStore(db,{sandboxAuthorized:true});
 const instrumentId='KR:KOSPI:000001',currency='KRW',asOf='2026-12-30T07:00:00.000Z',basisId='fixture-no-split';
 const common={instrumentId,currency,syntheticOnly:true};
 const x={note:{id:'n1',category:'instrument',title:'fixture',body:'private fixture',createdAt:'2026-12-30T09:00:00.000Z',instrumentId},quote:{...common,asOf,close:'1000',final:true},position:{...common,asOf,accountId:'fixture',averagePrice:'900',quantity:'2'},decision:{...common,asOf,signal:'BUY',reason:'fixture',quoteAsOf:asOf}};
 const calendar=[];
 for(let t=Date.parse('2026-12-30');calendar.length<253;t+=86400000){const d=new Date(t);if(d.getUTCDay()%6!==0)calendar.push(d.toISOString().slice(0,10))}
 const cutoff=calendar[252],bar=(i,close)=>({...common,basisId,basis:'SPLIT_ADJUSTED',final:true,date:calendar[i],close});
 const distribution=(id,ex,paid,amount)=>({...common,basisId,id,exDate:calendar[ex],paidDate:calendar[paid],amount,basis:'SPLIT_ADJUSTED_PER_SHARE',gross:true});
 const args={id:'n1',revision:1,sandboxAuthorized:true,syntheticOnly:true,calendar,cutoff,bars:[bar(0,'1000'),bar(30,'1100'),bar(90,'900'),bar(252,'1200')],evidence:{...common,basisId,calendarReviewed:true,sessionDate:calendar[0],quoteAsOf:asOf,rawClose:'1000',noSplitThrough:cutoff},cash:{...common,basisId,completeThrough:cutoff,distributions:[distribution('d1',1,5,'20'),distribution('d2',31,40,'30')]}};
 try{assert.equal(store.save(x.note,0).status,'LOCAL_NOTE_SAVED');assert.equal(store.attach(x,1).status,'LOCAL_SNAPSHOT_SAVED');fn(db,args,store,x)}finally{db.close()}
}
test('stored decision, exact horizons, cumulative gross cash, no net claim',()=>fixture((db,a)=>{
 const r=reviewSavedNote(db,a);assert.equal(r.status,'SAVED_NOTE_REVIEW_READY');assert.equal(r.signal,'BUY');
 assert.deepEqual(r.results.map(x=>x.returnBasisPoints),['1000','-1000','2000']);
 assert.deepEqual(r.results.map(x=>x.grossCash.totalBasisPoints),['1200','-500','2500']);
 assert.ok(r.results.every(x=>x.netKRW.status==='WAIT'));assert.ok(!JSON.stringify(r).includes('private fixture'));
}));
test('later edit does not change original review; later revision blocked',()=>fixture((db,a,s,x)=>{s.save({...x.note,body:'changed'},1);assert.equal(reviewSavedNote(db,a).signal,'BUY');assert.equal(reviewSavedNote(db,{...a,revision:2}).reason,'FIRST_REVISION_ONLY')}));
test('missing or tampered snapshot blocked',()=>fixture((db,a)=>{assert.equal(reviewSavedNote(db,{...a,id:'missing'}).reason,'SNAPSHOT_MISSING');db.exec("UPDATE research_note_snapshots SET payload='{}'");assert.equal(reviewSavedNote(db,a).status,'WAIT')}));
test('price and basis and quote timestamp mismatches blocked',()=>fixture((db,a)=>{a.bars[0].close='1001';assert.equal(reviewSavedNote(db,a).reason,'BASELINE_PRICE_MISMATCH');a.bars[0].close='1000';a.bars[1].basisId='other';assert.equal(reviewSavedNote(db,a).reason,'BAR_SCOPE');a.evidence.quoteAsOf='wrong';assert.equal(reviewSavedNote(db,a).reason,'BASELINE_EVIDENCE')}));
test('wrong session or unreviewed calendar blocked',()=>fixture((db,a)=>{a.evidence.sessionDate=a.calendar[1];assert.equal(reviewSavedNote(db,a).reason,'BASELINE_SESSION');a.evidence.calendarReviewed=false;assert.equal(reviewSavedNote(db,a).reason,'BASELINE_EVIDENCE')}));
test('incomplete cash does not block price; never assume missing cash zero',()=>fixture((db,a)=>{a.cash.completeThrough=a.calendar[30];a.cash.distributions.pop();const r=reviewSavedNote(db,a);assert.equal(r.results[0].grossCash.totalBasisPoints,'1200');assert.equal(r.results[1].grossCash.status,'WAIT');assert.equal(r.results[1].returnBasisPoints,'-1000')}));
test('duplicate cash rejected globally',()=>fixture((db,a)=>{a.cash.distributions.push({...a.cash.distributions[0]});assert.ok(reviewSavedNote(db,a).results.every(r=>r.grossCash.status==='WAIT'))}));
test('missing price and future horizon stay distinct',()=>fixture((db,a)=>{a.cutoff=a.calendar[90];a.evidence.noSplitThrough=a.cutoff;a.bars=a.bars.slice(0,2);a.cash.completeThrough=a.cutoff;const r=reviewSavedNote(db,a);assert.deepEqual(r.results.map(x=>x.status),['READY','MISSING_PRICE','PENDING']);assert.deepEqual(r.results.map(x=>x.grossCash.status),['CASH_RETURN_READY','MISSING_PRICE','PENDING'])}));
test('read-only query leaves records unchanged and unauthorized access blocked',()=>fixture((db,a)=>{db.exec('PRAGMA query_only=ON');assert.equal(reviewSavedNote(db,a).status,'SAVED_NOTE_REVIEW_READY');assert.equal(reviewSavedNote(db,{...a,sandboxAuthorized:false}).reason,'SANDBOX');assert.equal(db.prepare('SELECT count(*) n FROM research_note_snapshots').get().n,1)}));
test('explicit complete empty distributions allows zero, missing evidence does not',()=>fixture((db,a)=>{a.cash.distributions=[];assert.equal(reviewSavedNote(db,a).results[0].grossCash.cashBasisPoints,'0');delete a.cash;assert.equal(reviewSavedNote(db,a).results[0].grossCash.status,'WAIT')}));
test('does not create tables on a blank database',()=>{const db=new DatabaseSync(':memory:');try{assert.equal(reviewSavedNote(db,{sandboxAuthorized:true,syntheticOnly:true,id:'n1',revision:1}).reason,'READ_BLOCKED');assert.equal(db.prepare("SELECT count(*) n FROM sqlite_master WHERE type='table'").get().n,0)}finally{db.close()}});
