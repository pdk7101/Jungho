import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {auditV17Reuse as audit} from '../research/history-v17-reuse-inventory.mjs';
// Synthetic dates and invented prices only; no actual account or exchange evidence.
const sessions=[];
for(let i=0;sessions.length<252;i++){const d=new Date(Date.UTC(2026,11,24)-i*86400000);if(d.getUTCDay()!==0&&d.getUTCDay()!==6)sessions.unshift(d.toISOString().slice(0,10).replaceAll('-',''));}
const expected=sessions.at(-1),reviewedAt=new Date('2026-12-29T09:00:00.000Z'),capture='2026-12-29T08:00:00.000Z';
const bar=date=>({date,open:100,high:102,low:98,close:101,volume:20});
const symbol='003280',krRows=sessions.slice(-44).map(date=>({symbol,trade_date:date,open:100,high:102,low:98,close:101,volume:20}));
const instrument=symbol=>({symbol,listingDate:sessions[0],listingVerified:true,evidenceRef:'fixture listing'});
const calendar={verified:true,expectedCompletedVerified:true,evidenceRef:'fixture sessions',sessions,expected};
function artifact(format,data,market='KR',patch={}){const bytes=new TextEncoder().encode(JSON.stringify(data));return {bytes,manifest:{format,market,dataMode:'synthetic',reviewed:true,scopeReviewed:true,evidenceRef:'fixture artifact',capturedAt:capture,sha256:createHash('sha256').update(bytes).digest('hex'),...patch}};}
const d1=artifact('KR_D1_EXPORT',krRows);
const krCache={officialConfirmed:true,status:'ok',source:'KRX fixture',fetchedAt:capture,items:[{code:symbol,ok:true,date:expected,close:101,bars:sessions.slice(-40).map(bar)}]};
const browser=artifact('KR_BROWSER_DATA',krCache);
const input={market:'KR',mode:'synthetic',reviewedAt,calendar,instruments:[instrument(symbol)],artifacts:[d1],maxTasks:5};
let count=0;
function locks(r){assert.equal(r.providerCalls,0);assert.equal(r.executionAuthorized,false);assert.equal(r.storageAuthorized,false);assert.equal(r.backtestReady,false);assert.deepEqual(r.orders,[]);assert(!('rows' in r));}
function test(name,patch,fn){const r=audit({...input,...patch});locks(r);fn(r);count++;console.log('PASS '+name);}
function blocked(name,patch,reason){test(name,patch,r=>{assert.equal(r.status,'WAIT');assert.equal(r.reason,reason);assert.equal(r.totalUnobserved,null);});}
test('D1 44 present 208 unobserved, tasks capped',{},r=>{assert.equal(r.status,'INVENTORY_REVIEW_READY');assert.equal(r.inventory[0].observed,44);assert.equal(r.totalUnobserved,208);assert.equal(r.tasks.length,5);assert.equal(r.tasks[0].date,sessions.at(-45));});
test('browser overlapping dates never double-counted',{artifacts:[d1,browser]},r=>{assert.equal(r.totalUnobserved,208);assert.equal(r.inventory[0].observed,44);assert.equal(r.inventory[0].mixedBasis.length,40);assert.equal(r.inventory[0].structuralCandidates,4);});
test('new cache dates reused, gaps shrink',{artifacts:[artifact('KR_D1_EXPORT',krRows.slice(0,-2)),browser]},r=>{assert.equal(r.totalUnobserved,208);assert.equal(r.inventory[0].observed,44);});
const conflict=structuredClone(krCache);conflict.items[0].bars.at(-2).close=100;
test('conflicting date quarantined, not recollected',{artifacts:[d1,artifact('KR_BROWSER_DATA',conflict)]},r=>{assert.deepEqual(r.inventory[0].conflicts,[sessions.at(-2)]);assert.equal(r.totalUnobserved,208);assert(!r.tasks.some(t=>t.date===sessions.at(-2)));});
test('short listing avoids prelisting false gaps',{instruments:[{...instrument(symbol),listingDate:sessions.at(-44)}]},r=>{assert.equal(r.totalUnobserved,0);assert.equal(r.inventory[0].shortListing,true);assert.equal(r.inventory[0].required,44);});
blocked('no raw artifacts', {artifacts:[]},'ARTIFACT_REQUIRED');
blocked('unverified calendar',{calendar:{...calendar,verified:false}},'CONTEXT_UNVERIFIED');
blocked('expected session not confirmed',{calendar:{...calendar,expectedCompletedVerified:false}},'CONTEXT_UNVERIFIED');
blocked('historical mode cannot use synthetic manifest',{mode:'historical'},'ARTIFACT_MANIFEST_UNVERIFIED');
blocked('hash mismatch',{artifacts:[{...d1,bytes:new TextEncoder().encode('[]')}]},'ARTIFACT_HASH_MISMATCH');
blocked('duplicate artifact',{artifacts:[d1,d1]},'ARTIFACT_MANIFEST_UNVERIFIED');
blocked('unreviewed export scope',{artifacts:[artifact('KR_D1_EXPORT',krRows,'KR',{scopeReviewed:false})]},'ARTIFACT_MANIFEST_UNVERIFIED');
blocked('unrelated symbol',{artifacts:[artifact('KR_D1_EXPORT',[{...krRows[0],symbol:'329200'}])]},'INVALID_ARTIFACT_ROWS');
blocked('future bar',{artifacts:[artifact('KR_D1_EXPORT',[{...krRows[0],trade_date:'20261229'}])]},'INVALID_ARTIFACT_ROWS');
blocked('invalid OHLC',{artifacts:[artifact('KR_D1_EXPORT',[{...krRows[0],high:90}])]},'INVALID_ARTIFACT_ROWS');
blocked('browser connection wrapper not accepted',{artifacts:[artifact('KR_BROWSER_DATA',{version:1,worker:'omitted',data:krCache})]},'CAPTURE_TIME_MISMATCH');
blocked('capture time contradiction',{artifacts:[artifact('KR_BROWSER_DATA',krCache,'KR',{capturedAt:'2026-12-28T08:00:00.000Z'})]},'CAPTURE_TIME_MISMATCH');
const us='SCHD',q={symbol:us,currency:'USD',status:'ready',date:expected,expectedDate:expected,analysisVersion:2,source:'Alpaca SIP raw daily',close:101,bars:sessions.slice(-40).map(bar)};
const usD1=artifact('US_D1_EXPORT',[{symbol:us,expected,payload:JSON.stringify(q)}],'US');
const usInput={market:'US',instruments:[instrument(us)],artifacts:[usD1]};
test('US stored 40-day payload, not 252 archive',usInput,r=>{assert.equal(r.inventory[0].observed,40);assert.equal(r.totalUnobserved,212);assert.equal(r.backtestReady,false);});
const usCache=artifact('US_BROWSER_DATA',{schema:'us-private-daily-v17',cachedOnly:true,expectedDate:expected,bySymbol:{[us]:{...q,source:'Alpaca SIP split daily',analysisVersion:3,valuationSource:'Alpaca SIP raw daily'}}},'US');
test('raw and split versions kept distinct',{...usInput,artifacts:[usD1,usCache]},r=>{assert.equal(r.inventory[0].mixedBasis.length,40);assert.equal(r.inventory[0].structuralCandidates,0);assert.equal(r.totalUnobserved,212);});
blocked('US incomplete cache not promoted',{...usInput,artifacts:[artifact('US_D1_EXPORT',[{symbol:us,expected,payload:JSON.stringify({...q,bars:q.bars.slice(-20)})}],'US')]},'INVALID_ARTIFACT_ROWS');
blocked('US null volume not fabricated',{...usInput,artifacts:[artifact('US_D1_EXPORT',[{symbol:us,expected,payload:JSON.stringify({...q,bars:[{...q.bars[0],volume:null},...q.bars.slice(1)]})}],'US')]},'INVALID_ARTIFACT_ROWS');
console.log(count+' new V17 cached inventory checks passed; no network or database operations');
