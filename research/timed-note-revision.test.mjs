import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {openTimedNoteStore,readTimedNoteRevision} from './timed-note-revision.mjs';
import {openNoteSnapshotStore} from './invest-note-snapshot-store.mjs';
import {reviewSavedNote} from './saved-note-review.mjs';

const instrumentId='KR:KOSPI:000001',currency='KRW',createdAt='2026-12-28T08:00:00.000Z';
const common={instrumentId,currency,syntheticOnly:true};
const input=(day='28',signal='BUY',close='1000')=>{
 const asOf='2026-12-'+day+'T07:00:00.000Z',observedAt='2026-12-'+day+'T08:00:00.000Z';
 return {syntheticOnly:true,observedAt,note:{id:'n1',category:'instrument',title:'fixture',body:'version '+day,createdAt,instrumentId},quote:{...common,asOf,close,final:true},position:{...common,asOf,accountId:'fixture',averagePrice:'900',quantity:'2'},decision:{...common,asOf,signal,reason:'fixture',quoteAsOf:asOf}};
};
const read=(db,revision)=>readTimedNoteRevision(db,{sandboxAuthorized:true,syntheticOnly:true,id:'n1',revision});
function use(fn){const db=new DatabaseSync(':memory:');try{const store=openTimedNoteStore(db,{sandboxAuthorized:true});fn(db,store)}finally{db.close()}}
const first=(s)=>assert.equal(s.save(input(),0).status,'TIMED_NOTE_SAVED');
const second=(s)=>assert.equal(s.save(input('29','HOLD','1200'),1).status,'TIMED_NOTE_SAVED');

test('atomic first and second record preserve original creation and separate timestamps',()=>use((db,s)=>{
 first(s);second(s);
 assert.equal(read(db,1).snapshot.decision.signal,'BUY');assert.equal(read(db,2).snapshot.decision.signal,'HOLD');
 assert.equal(read(db,2).observedAt,'2026-12-29T08:00:00.000Z');
 const note=JSON.parse(db.prepare('SELECT payload FROM research_notes WHERE id=?').get('n1').payload);assert.equal(note.createdAt,createdAt);
 assert.equal(db.prepare('SELECT count(*) n FROM research_note_history').get().n,2);
}));
test('stale revision and duplicate timestamps cannot overwrite',()=>use((db,s)=>{first(s);second(s);assert.equal(s.save(input('30'),1).status,'WAIT');assert.equal(s.save(input('29'),2).status,'WAIT');assert.equal(read(db,2).snapshot.quote.close,'1200')}));
test('no backdated observation or reused old decision',()=>use((db,s)=>{first(s);const x=input('29');x.decision={...input().decision};x.quote={...input().quote};assert.equal(s.save(x,1).status,'WAIT');x.observedAt='2026-12-27T08:00:00.000Z';assert.equal(s.save(x,1).status,'WAIT')}));
test('first observation must equal original creation; future quote denied',()=>use((db,s)=>{assert.equal(s.save(input('29'),0).status,'WAIT');const x=input();x.quote.asOf='2026-12-29T07:00:00.000Z';assert.equal(s.save(x,0).status,'WAIT');assert.equal(db.prepare('SELECT count(*) n FROM research_notes').get().n,0)}));
test('failed timed insertion rolls back note and history together',()=>use((db,s)=>{first(s);db.exec("CREATE TRIGGER fail_timed BEFORE INSERT ON research_timed_note_snapshots BEGIN SELECT RAISE(ABORT,'fixture'); END");assert.equal(s.save(input('29'),1).status,'WAIT');assert.equal(db.prepare('SELECT revision FROM research_notes').get().revision,1);assert.equal(db.prepare('SELECT count(*) n FROM research_note_history').get().n,1);assert.equal(read(db,2).status,'WAIT')}));
test('legacy untimed revision is not backfilled or continued by guessing',()=>use((db,s)=>{const old=openNoteSnapshotStore(db,{sandboxAuthorized:true});const x=input();assert.equal(old.save(x.note,0).status,'LOCAL_NOTE_SAVED');assert.equal(old.attach(x,1).status,'LOCAL_SNAPSHOT_SAVED');assert.equal(s.save(input('29'),1).status,'WAIT');assert.equal(read(db,1).status,'WAIT');assert.equal(old.read('n1',1).status,'LOCAL_SNAPSHOT_FOUND')}));
test('changed history payload detected; no private note text returned',()=>use((db,s)=>{first(s);assert.ok(!JSON.stringify(read(db,1)).includes('version 28'));db.exec("UPDATE research_note_history SET payload=json_set(payload,'$.body','altered')");assert.equal(read(db,1).reason,'TIMED_REVISION_INVALID')}));
test('read works in query-only mode; authorization needed',()=>use((db,s)=>{first(s);db.exec('PRAGMA query_only=ON');assert.equal(read(db,1).status,'TIMED_REVISION_FOUND');assert.equal(readTimedNoteRevision(db,{syntheticOnly:true,id:'n1',revision:1}).reason,'SANDBOX')}));
test('changed instrument or creation time blocked',()=>use((db,s)=>{first(s);const x=input('29');x.note.createdAt='2026-12-29T08:00:00.000Z';assert.equal(s.save(x,1).status,'WAIT');const y=input('29');for(const k of ['note','quote','position','decision'])y[k].instrumentId='KR:KOSPI:000002';assert.equal(s.save(y,1).status,'WAIT')}));
test('second revision reviews its own price and decision, not the first',()=>use((db,s)=>{
 first(s);second(s);
 const calendar=[];
 for(let t=Date.parse('2026-12-29');calendar.length<253;t+=86400000){const d=new Date(t);if(d.getUTCDay()%6!==0)calendar.push(d.toISOString().slice(0,10))}
 const cutoff=calendar[252],basisId='fixture',bar=(i,close)=>({...common,basisId,basis:'SPLIT_ADJUSTED',final:true,date:calendar[i],close});
 const a={sandboxAuthorized:true,syntheticOnly:true,timedRevision:true,id:'n1',revision:2,calendar,cutoff,bars:[bar(0,'1200'),bar(30,'1320')],evidence:{...common,basisId,calendarReviewed:true,sessionDate:calendar[0],quoteAsOf:input('29').quote.asOf,rawClose:'1200',noSplitThrough:cutoff}};
 const r=reviewSavedNote(db,a);assert.equal(r.status,'SAVED_NOTE_REVIEW_READY');assert.equal(r.observedAt,input('29').observedAt);assert.equal(r.signal,'HOLD');assert.equal(r.results[0].returnBasisPoints,'1000');
 assert.equal(reviewSavedNote(db,{...a,timedRevision:false}).status,'WAIT');
 a.evidence.rawClose='1000';assert.equal(reviewSavedNote(db,a).reason,'BASELINE_EVIDENCE');
}));
