import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import {schema} from './d1-storage.mjs';
test('installation matches storage contract and preserves existing tables',()=>{
 const sql=readFileSync(new URL('./install-candidate.sql',import.meta.url),'utf8');
 assert.deepEqual(sql.split('\n').filter(x=>x.startsWith('CREATE TABLE ')).map(x=>x.slice(0,-1)),schema);
 const db=new DatabaseSync(':memory:');
 try {
 const names=['_cf_KV','kr_daily_history_v17','kr_dynamic_close_v17','kr_history_attempt_v17','kr_history_backfill_v17','kr_history_supplement_v17','kr_supplement_reservation_v17','market_valuation','portfolio_sync'];
 for(const n of names)db.exec('CREATE TABLE '+n+' (value TEXT); INSERT INTO '+n+" VALUES ('fixture');");
 db.exec(sql);
 assert.equal(db.prepare("SELECT count(*) AS n FROM sqlite_master WHERE type='table'").get().n,13);
 for(const n of names)assert.equal(db.prepare('SELECT value FROM '+n).get().value,'fixture');
 assert.throws(()=>db.exec(sql));
 }finally{db.close()}
});
