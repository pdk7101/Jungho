import {createResearchRequestGate} from '../long-term-research-cost-guard-candidate-v17.mjs';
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
import {summarizeKRPriceResearch} from '../long-term-kr-price-research-candidate-v17.mjs';
// Source: https://kind.krx.co.kr/external/dst/notice/11637/ (2026 holiday schedule)
// KRX Open API terms: https://openapi.krx.co.kr/contents/OPP/INFO/OPPINFO002.jsp (10,000 requests/key/day ceiling; this run <=249).
// Bounded research calendar extension: KRX KIND 11637 specifies 9/24–27 and 10/3–5, 10/9–11 closures.
// Weekday planned sessions are checked against actual KRX dated rows; not independent actual-session proof.
const extra=[];
for(let t=Date.UTC(2026,7,24);t<Date.UTC(2026,8,28);t+=86400000){
 const d=new Date(t),k=d.toISOString().slice(0,10).replaceAll('-','');
 if(![0,6].includes(d.getUTCDay())&&!['20260924','20260925'].includes(k))extra.push(k);
}
const dates=[...extra,...Object.entries(KR_REVIEWED_SCHEDULE_2026.sessions).filter(([d,s])=>s!==null&&d<='20261222').map(([d])=>d)];
assert.equal(dates.length,83);
assert.equal(dates[0],'20260824');
const groups={ETF:['329200','0167B0','469070','0131V0','455030','278530','0229F0','228810','069500','229200'],KOSPI:['003280'],KOSDAQ:['321370']};
const gate=createResearchRequestGate({profile:'KRX',confirmedFree:process.env.RESEARCH_FREE_CONFIRMED==='true',requestBudget:Number(process.env.RESEARCH_REQUEST_BUDGET||0)});
const key=(process.env.KRX_AUTH_KEY||'').trim();
if(!key)throw Error('existing repository KRX credential unavailable; no new credentials requested');
const history=Object.fromEntries(Object.values(groups).flat().map(c=>[c,[]]));
let calls=0;const failures=[];
for(const date of dates){
 for(const [venue,codes] of Object.entries(groups)){
  calls=gate.take('KRX',venue+':'+date);
  // Existing official endpoints only; serialized requests, no retries, no raw prices or payload logging.
  const batch=await fetchKrxHistoryDate({venue,date,codes,key});
  for(const bar of batch.bars)history[bar.symbol].push(bar);
  if(batch.missing.length)failures.push({venue,date,missing:batch.missing,invalid:batch.invalid});
 }
}
const benchmarks={
 'KR:069500':{id:'KR:069500',symbol:'069500',market:'KR',supportedVenues:['KOSPI','KRX-ETF'],bars:history['069500']},
 'KR:229200':{id:'KR:229200',symbol:'229200',market:'KR',supportedVenues:['KOSDAQ','KRX-ETF'],bars:history['229200']}
};
// Proxy descriptions: https://www.samsungfund.com/etf/product/view.do?id=2ETF01 and https://kind.krx.co.kr/disclosure/etfisudetail.do?isuCd=KR7229200001&menuIndex=0&method=searchEftIsuDetail
// Proxy ETF, not index total return. Only an explicit hypothesis for the two stock samples and proxies themselves.
const policyFor={'003280':'KR:069500','321370':'KR:229200','069500':'KR:069500','229200':'KR:229200'};
const entries=Object.entries(groups).flatMap(([venue,codes])=>codes.map(symbol=>({
 instrument:{registered:true,symbol,market:'KR',currency:'KRW',assetType:venue==='ETF'?'ETF':'EQUITY',venue:venue==='ETF'?'KRX-ETF':venue},
 bars:history[symbol],...(symbol==='0229F0'?{listingEvidence:{instrumentId:'KR:0229F0',date:'20260901',reviewed:true,source:'https://securities.koreainvestment.com/pension/nwEtcinfo/Notice.jsp?cmd=A_NW_33030View&num=47729&subFlag=1'}}:{}),...(policyFor[symbol]?{policy:{benchmarkId:policyFor[symbol],rationale:'local market ETF proxy, not a total-return index',volatilityReference:.01}}:{})
})));
const result=summarizeKRPriceResearch({sessions:dates,entries,benchmarks});
console.log(JSON.stringify({calls,first:dates[0],last:dates.at(-1),sessions:dates.length,calendarStatus:'planned schedule cross-checked with actual rows',results:result,missingBatches:failures.length,missingCounts:Object.fromEntries(Object.keys(history).map(s=>[s,dates.length-history[s].length])),totalReturnBacktestReady:false,researchOnly:true}));
