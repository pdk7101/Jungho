import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {mkdtempSync,rmSync,mkdirSync,writeFileSync,readFileSync,existsSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {exportLocalV17Prices as run} from './export-v17-local-price-archive.mjs';
import {auditV17Reuse} from '../research/history-v17-reuse-inventory.mjs';
const dir=mkdtempSync(join(tmpdir(),'ieum-v17-export-'));let count=0;
const symbol='003280',dates=[];
for(let i=0;dates.length<252;i++){const d=new Date(Date.UTC(2025,11,24)-i*86400000);if(d.getUTCDay()!==0&&d.getUTCDay()!==6)dates.unshift(d.toISOString().slice(0,10).replaceAll('-',''));}
const safeCapture='2025-12-29T08:00:00.000Z'; // invented past fixture
const base={market:'KR',mode:'synthetic',symbols:[symbol],from:dates[0],to:dates.at(-1),capturedAt:safeCapture};
function dbCreate(path,sql){const db=new DatabaseSync(path);try{db.exec(sql);}finally{db.close();}}
function scenario(name,fn){const p=join(dir,'case'+count);mkdirSync(p);fn(p);count++;console.log('PASS '+name);}
function kr(p){const path=join(p,'backup.sqlite');const db=new DatabaseSync(path);db.exec("CREATE TABLE kr_daily_history_v17(symbol TEXT,trade_date TEXT,open REAL,high REAL,low REAL,close REAL,volume INTEGER,extra TEXT); CREATE TABLE portfolio_sync(private TEXT); INSERT INTO portfolio_sync VALUES('PRIVATE_SENTINEL')");const add=db.prepare('INSERT INTO kr_daily_history_v17 VALUES(?,?,?,?,?,?,?,?)');for(const date of dates.slice(-44))add.run(symbol,date,100,102,98,101,20,'PRIVATE_SENTINEL');add.run('329200',dates.at(-1),100,102,98,101,20,'PRIVATE_SENTINEL');db.close();return path;}
function opts(p,input,patch={}){return {...base,input,out:join(p,'out'),...patch};}
function output(p){return JSON.parse(readFileSync(join(p,'out','prices.json'),'utf8'));}
function manifest(p){return JSON.parse(readFileSync(join(p,'out','manifest.draft.json'),'utf8'));}
const locked=r=>{assert.equal(r.providerCalls,0);assert.equal(r.productionWrites,0);assert.equal(r.reviewed,false);assert.equal(r.scopeReviewed,false);assert.equal(r.backtestReady,false);};
try{
 scenario('KR scoped price-only export and source unchanged',p=>{const input=kr(p),before=readFileSync(input);const r=run(opts(p,input));locked(r);assert.equal(r.bars,44);assert.deepEqual(readFileSync(input),before);assert(!readFileSync(join(p,'out','prices.json'),'utf8').includes('PRIVATE_SENTINEL'));assert.equal(output(p)[0].symbol,symbol);assert.equal(manifest(p).sha256,createHash('sha256').update(readFileSync(join(p,'out','prices.json'))).digest('hex'));});
 scenario('draft does not authorize inventory until independent review',p=>{const input=kr(p);run(opts(p,input));const m=manifest(p),bytes=readFileSync(join(p,'out','prices.json'));const args={market:'KR',mode:'synthetic',reviewedAt:new Date(Date.parse(safeCapture)+1000),calendar:{verified:true,expectedCompletedVerified:true,evidenceRef:'fixture',sessions:dates,expected:dates.at(-1)},instruments:[{symbol,listingVerified:true,listingDate:dates[0],evidenceRef:'fixture'}],artifacts:[{bytes,manifest:m}]};assert.equal(auditV17Reuse(args).reason,'ARTIFACT_MANIFEST_UNVERIFIED');const r=auditV17Reuse({...args,artifacts:[{bytes,manifest:{...m,reviewed:true,scopeReviewed:true,evidenceRef:'synthetic fixture review'}}]});assert.equal(r.totalUnobserved,208);assert.equal(r.backtestReady,false);});
 scenario('no overwriting private output',p=>{const input=kr(p);run(opts(p,input));const before=readFileSync(join(p,'out','prices.json'));assert.throws(()=>run(opts(p,input)),/NEW_PRIVATE_OUTPUT_REQUIRED/);assert.deepEqual(readFileSync(join(p,'out','prices.json')),before);});
 scenario('reject view instead of price table',p=>{const input=join(p,'backup.sqlite');dbCreate(input,"CREATE TABLE private_data(symbol TEXT,trade_date TEXT,open REAL,high REAL,low REAL,close REAL,volume INTEGER); CREATE VIEW kr_daily_history_v17 AS SELECT * FROM private_data;");assert.throws(()=>run(opts(p,input)),/EXPECTED_PHYSICAL_PRICE_TABLE_REQUIRED/);assert(!existsSync(join(p,'out')));});
 scenario('reject raw SQL dump',p=>{const input=join(p,'backup.sql');writeFileSync(input,'CREATE TABLE private_data(x);');assert.throws(()=>run(opts(p,input)));assert(!existsSync(join(p,'out')));});
 scenario('reject active journal sidecar',p=>{const input=kr(p);writeFileSync(input+'-wal','test');assert.throws(()=>run(opts(p,input)),/BACKUP_NOT_CLOSED/);});
 scenario('reject git output',p=>{const input=kr(p);mkdirSync(join(p,'.git'));assert.throws(()=>run(opts(p,input)),/OUTPUT_OUTSIDE_GIT_REQUIRED/);});
 scenario('missing requested symbol reported without fabricating data',p=>{const input=kr(p);const r=run(opts(p,input,{symbols:[symbol,'111111']}));locked(r);assert.deepEqual(r.symbolsWithoutExport,['111111']);});
 scenario('US cache only allowlisted fields and actual 40 bars',p=>{const input=join(p,'backup.sqlite');const db=new DatabaseSync(input);db.exec('CREATE TABLE us_daily_v17(symbol TEXT,expected TEXT,payload TEXT,error TEXT)');const bars=dates.slice(-40).map(date=>({date,open:100,high:102,low:98,close:101,volume:20,token:'PRIVATE_SENTINEL'}));const q={symbol:'SCHD',date:dates.at(-1),expectedDate:dates.at(-1),currency:'USD',status:'ready',close:101,source:'Alpaca SIP raw daily',analysisVersion:2,bars,token:'PRIVATE_SENTINEL'};db.prepare('INSERT INTO us_daily_v17 VALUES(?,?,?,?)').run('SCHD',q.date,JSON.stringify(q),'PRIVATE_SENTINEL');db.close();const r=run(opts(p,input,{market:'US',symbols:['SCHD']}));locked(r);assert.equal(r.bars,40);assert(!readFileSync(join(p,'out','prices.json'),'utf8').includes('PRIVATE_SENTINEL'));assert.equal(JSON.parse(output(p)[0].payload).bars.length,40);});
 scenario('CLI actual process exports only summary',p=>{const input=kr(p);const args=['--input',input,'--out',join(p,'out'),'--market','KR','--mode','synthetic','--symbols',symbol,'--from',dates[0],'--to',dates.at(-1),'--captured-at',safeCapture];const child=spawnSync(process.execPath,[fileURLToPath(new URL('./export-v17-local-price-archive.mjs',import.meta.url)),...args],{encoding:'utf8',timeout:10000});assert.equal(child.status,0,child.stderr);const r=JSON.parse(child.stdout);locked(r);assert.equal(r.bars,44);assert(!child.stdout.includes('PRIVATE_SENTINEL'));});
 console.log(count+' new local archive export scenarios passed; zero network/production operations');
}finally{rmSync(dir,{recursive:true,force:true});}
