import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {openSessionStore} from './history-session-store.mjs';
const r={instrumentId:'KR:KOSPI:000001',date:'2026-12-28'},s={...r,date:'2026-12-29'};
function use(fn){const db=new DatabaseSync(':memory:');try{fn(openSessionStore(db,{sandboxAuthorized:true}),db)}finally{db.close()}}
test('explicit sandbox',()=>use((q,db)=>assert.throws(()=>openSessionStore(db))));
test('duplicate reservation is idempotent',()=>use(q=>{assert.equal(q.reserve([r]).added,1);assert.equal(q.reserve([r]).overlap,1);assert.equal(q.count(),1)}));
test('partial overlap',()=>use(q=>{q.reserve([r]);const x=q.reserve([r,s]);assert.equal(x.added,1);assert.equal(x.overlap,1);assert.equal(q.count(),2)}));
test('invalid batch leaves no rows',()=>use(q=>{assert.equal(q.reserve([r,{...s,date:'2026-12-27'}]).status,'WAIT');assert.equal(q.count(),0)}));
test('duplicate batch rejected',()=>use(q=>{assert.equal(q.reserve([r,r]).status,'WAIT');assert.equal(q.count(),0)}));
test('insert failure rolls back entire batch',()=>use((q,db)=>{db.exec("CREATE TRIGGER fail_second BEFORE INSERT ON research_session_reservation WHEN NEW.session_date='2026-12-29' BEGIN SELECT RAISE(ABORT,'test'); END");assert.equal(q.reserve([r,s]).status,'WAIT');assert.equal(q.count(),0)}));
test('two connections share reservations and restart retains them',()=>{const dir=mkdtempSync(join(tmpdir(),'ieum-session-'));let a,b;try{const file=join(dir,'q.sqlite');a=new DatabaseSync(file);b=new DatabaseSync(file);const x=openSessionStore(a,{sandboxAuthorized:true}),y=openSessionStore(b,{sandboxAuthorized:true});assert.equal(x.reserve([r]).added,1);assert.equal(y.reserve([r]).overlap,1);a.close();a=new DatabaseSync(file);assert.equal(openSessionStore(a,{sandboxAuthorized:true}).count(),1)}finally{a?.close();b?.close();rmSync(dir,{recursive:true,force:true})}});
test('busy writer fails closed',()=>{const dir=mkdtempSync(join(tmpdir(),'ieum-lock-'));let a,b;try{const file=join(dir,'q.sqlite');a=new DatabaseSync(file);b=new DatabaseSync(file);const x=openSessionStore(a,{sandboxAuthorized:true}),y=openSessionStore(b,{sandboxAuthorized:true});b.exec('PRAGMA busy_timeout=0');a.exec('BEGIN IMMEDIATE');assert.equal(y.reserve([r]).status,'WAIT');a.exec('ROLLBACK');assert.equal(x.count(),0);assert.equal(y.reserve([r]).added,1)}finally{a?.close();b?.close();rmSync(dir,{recursive:true,force:true})}});
test('locked outputs',()=>use(q=>{const x=q.reserve([r]);assert.equal(x.dispatchAuthorized,false);assert.equal(x.storageAuthorized,false);assert.equal(x.providerCalls,0)}));
