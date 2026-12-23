import assert from 'node:assert/strict';
import {parseKrxHistoryDate,fetchKrxHistoryDate} from '../long-term-krx-history-adapter-candidate-v17.mjs';
import {KR_REVIEWED_SCHEDULE_2026} from '../kr-calendar-v17.mjs';
// Exact-date, duplicate and OHLCV validation; synthetic, not provider data.
const req={venue:'ETF',date:'20261202',codes:['0167B0','329200']};
const row={BAS_DD:'20261202',ISU_SRT_CD:'A0167B0',TDD_OPNPRC:'1,000',TDD_HGPRC:'1,100',TDD_LWPRC:'900',TDD_CLSPRC:'1,050',ACC_TRDVOL:'123'};
const parse=rows=>parseKrxHistoryDate({...req,payload:{OutBlock_1:rows}});
assert.equal(parse([row]).bars[0].open,1000);
assert.equal(parse([row]).bars[0].verified,true);
assert.deepEqual(parse([row]).missing,['329200']);
assert.equal(parse([{...row,BAS_DD:'20261201'}]).bars.length,0);
assert.equal(parse([row,{...row,TDD_CLSPRC:'1020'}]).bars.length,0);
assert.equal(parse([{...row,TDD_HGPRC:'900'}]).bars.length,0);
assert.equal(parse([row,row]).bars.length,1);
assert.equal(parse([row]).recordsVerified,false);
console.log('PASS KRX adapter 8 synthetic checks');
const key=(process.env.KRX_AUTH_KEY||'').trim();
if(!key)throw Error('existing repository KRX credential unavailable; no new credentials requested');
const dates=Object.entries(KR_REVIEWED_SCHEDULE_2026.sessions).filter(([d,s])=>s!==null&&d<='20261222').map(([d])=>d).slice(-22);
assert.equal(dates.length,22);
const codes=['329200','0167B0','469070','0131V0','455030','278530','0229F0','228810','069500'];
const counts=Object.fromEntries(codes.map(c=>[c,0]));
let calls=0;
// No retries; at most 24 requests, no raw prices, credentials, or response bodies logged or persisted.
for(const date of dates){
 calls++;
 const batch=await fetchKrxHistoryDate({venue:'ETF',date,codes,key});
 for(const bar of batch.bars)counts[bar.symbol]++;
 console.log(JSON.stringify({venue:'ETF',date,validated:batch.bars.length,expected:codes.length,invalid:batch.invalid.length}));
}
for(const [venue,code] of [['KOSPI','003280'],['KOSDAQ','321370']]){
 calls++;
 const batch=await fetchKrxHistoryDate({venue,date:dates.at(-1),codes:[code],key});
 console.log(JSON.stringify({venue,date:dates.at(-1),validated:batch.bars.length,expected:1,invalid:batch.invalid.length}));
}
console.log(JSON.stringify({calls,first:dates[0],last:dates.at(-1),sessions:dates.length,coverage:counts,complete:Object.values(counts).filter(n=>n===dates.length).length,expected:codes.length,backtestReady:false,reason:'dividend and split coverage not independently verified; benchmark candidate not approved'}));
