// IEUM INVEST — Owner: 박정호; AI assistance: 이음.
// Read-only local artifact inventory. No fetch, DB, filesystem, credentials or orders.
// Presence is not provenance: no inferred price basis, FX, rights or backtest readiness.
import {createHash} from 'node:crypto';
import {validateKRBar} from '../kr-history-store-v17.mjs';
import {planHistoryGaps} from './history-gap-plan.mjs';
const locked={researchOnly:true,executionAuthorized:false,storageAuthorized:false,backtestReady:false,analysisReady:false,providerCalls:0,orders:Object.freeze([])};
const wait=reason=>({...locked,status:'WAIT',reason,inventory:[],tasks:[],totalUnobserved:null});
const validDay=d=>typeof d==='string'&&/^\d{8}$/.test(d)&&Number.isFinite(Date.parse(d.slice(0,4)+'-'+d.slice(4,6)+'-'+d.slice(6)))&&new Date(d.slice(0,4)+'-'+d.slice(4,6)+'-'+d.slice(6)).toISOString().slice(0,10).replaceAll('-','')===d;
const weekday=d=>validDay(d)&&![0,6].includes(new Date(d.slice(0,4)+'-'+d.slice(4,6)+'-'+d.slice(6)+'T00:00:00Z').getUTCDay());
const stamp=s=>typeof s==='string'&&/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(s)&&Number.isFinite(Date.parse(s))&&new Date(s).toISOString()===s;
const text=s=>typeof s==='string'&&!!s.trim();
const fields=['open','high','low','close','volume'];
const formats={KR:new Set(['KR_D1_EXPORT','KR_BROWSER_DATA']),US:new Set(['US_D1_EXPORT','US_BROWSER_DATA'])};
const dateIn=(t,market)=>new Intl.DateTimeFormat('sv-SE',{timeZone:market==='KR'?'Asia/Seoul':'America/New_York',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(t)).replaceAll('-','');
const fail=()=>{throw Error('INVALID_ARTIFACT_ROWS');};
const hash=b=>createHash('sha256').update(b).digest('hex');
function price(row){
 if(!row||!fields.slice(0,4).every(k=>typeof row[k]==='number'&&Number.isFinite(row[k])&&row[k]>0)||
    row.high<Math.max(row.open,row.close)||row.low>Math.min(row.open,row.close)||row.high<row.low||
    !Number.isSafeInteger(row.volume)||row.volume<0)fail();
 return Object.fromEntries(fields.map(k=>[k,row[k]]));
}
function extract(data,format,onRow){
 if(format==='KR_D1_EXPORT'){
  if(!Array.isArray(data)||data.length>20000)fail();
  for(const r of data){if(!r||typeof r.symbol!=='string')fail();onRow(r.symbol,r.trade_date,r,'UNKNOWN_D1_BASIS');}
 }else if(format==='KR_BROWSER_DATA'){
  // Only the price data object, not the localStorage wrapper (connection metadata).
  if(data?.officialConfirmed!==true||data.status!=='ok'||!String(data.source??'').startsWith('KRX')||!Array.isArray(data.items)||data.items.length>100||!stamp(data.fetchedAt))fail();
  const seen=new Set();
  for(const q of data.items){
   if(!q||typeof q.code!=='string'||seen.has(q.code)||q.ok!==true||!Array.isArray(q.bars)||q.bars.length<40||q.bars.length>252||q.bars.at(-1)?.date!==q.date||q.bars.at(-1)?.close!==q.close)fail();
   seen.add(q.code);
   for(const b of q.bars){if(b?.code!==undefined&&b.code!==q.code)fail();onRow(q.code,b?.date,b,'KRX_PUBLISHED_UNVERIFIED_BASIS');}
  }
 }else{
  const quote=(symbol,q,expected)=>{
   if(!q||q.symbol!==symbol||q.currency!=='USD'||q.status!=='ready'||!validDay(expected)||!validDay(q.date)||q.date>expected||
      q.expectedDate!==q.date||![2,3].includes(q.analysisVersion)||!Array.isArray(q.bars)||q.bars.length!==40||
      q.bars.at(-1)?.date!==q.date||q.bars.at(-1)?.close!==q.close)fail();
   let basis;
   if(q.analysisVersion===3){if(q.source!=='Alpaca SIP split daily'||q.valuationSource!=='Alpaca SIP raw daily')fail();basis='ALPACA_SPLIT';}
   else basis=q.source==='Alpaca SIP raw daily'?'ALPACA_RAW':'US_UNVERIFIED_BASIS';
   for(const b of q.bars)onRow(symbol,b?.date,b,basis);
  };
  if(format==='US_D1_EXPORT'){
   if(!Array.isArray(data)||data.length>100)fail();
   const seen=new Set();
   for(const r of data){if(!r||typeof r.symbol!=='string'||seen.has(r.symbol)||typeof r.payload!=='string')fail();seen.add(r.symbol);quote(r.symbol,JSON.parse(r.payload),r.expected);}
  }else{
   if(data?.schema!=='us-private-daily-v17'||data.cachedOnly!==true||!validDay(data.expectedDate)||!data.bySymbol||typeof data.bySymbol!=='object'||Array.isArray(data.bySymbol)||Object.keys(data.bySymbol).length>100)fail();
   for(const [symbol,q] of Object.entries(data.bySymbol))quote(symbol,q,data.expectedDate);
  }
 }
}
// Only source-bound, reviewed scope and explicit mode permit an inventory report.
// No data source or manifest flag authenticates actual historical prices.
export function auditV17Reuse({market,mode,reviewedAt,calendar,instruments,artifacts,maxTasks=100}={}){
 try{
  if(!Object.hasOwn(formats,market)||!['synthetic','historical'].includes(mode)||!(reviewedAt instanceof Date)||!Number.isFinite(+reviewedAt)||
     calendar?.verified!==true||calendar.expectedCompletedVerified!==true||!text(calendar.evidenceRef)||!Array.isArray(calendar.sessions)||calendar.sessions.length<252||calendar.sessions.length>3000||
     calendar.sessions.some((d,i)=>!weekday(d)||i>0&&d<=calendar.sessions[i-1])||calendar.expected!==calendar.sessions.at(-1)||calendar.expected>dateIn(reviewedAt,market)||
     !Array.isArray(instruments)||instruments.length<1||instruments.length>100||!Number.isSafeInteger(maxTasks)||maxTasks<0||maxTasks>25200)return wait('CONTEXT_UNVERIFIED');
  const symbols=new Map();
  for(const i of instruments){
   if(!i||typeof i.symbol!=='string'||!(market==='KR'?/^[0-9A-Z]{6}$/:/^[A-Z][A-Z0-9.-]{0,14}$/).test(i.symbol)||symbols.has(i.symbol)||
      i.listingVerified!==true||!text(i.evidenceRef)||!validDay(i.listingDate)||i.listingDate>calendar.expected)return wait('INSTRUMENT_UNVERIFIED');
   symbols.set(i.symbol,i);
  }
  if(!Array.isArray(artifacts)||!artifacts.length||artifacts.length>20)return wait('ARTIFACT_REQUIRED');
  const required=new Set(calendar.sessions.slice(-252)),observed=new Map(),hashes=new Set(),sourceCounts={};
  for(const a of artifacts){
   const m=a?.manifest;
   if(m?.reviewed!==true||m.scopeReviewed!==true||m.market!==market||m.dataMode!==mode||!formats[market].has(m.format)||!text(m.evidenceRef)||
     !stamp(m.capturedAt)||Date.parse(m.capturedAt)>+reviewedAt||!(/^[a-f0-9]{64}$/.test(m.sha256??''))||hashes.has(m.sha256))return wait('ARTIFACT_MANIFEST_UNVERIFIED');
   if(!(a.bytes instanceof Uint8Array)||!a.bytes.length||a.bytes.length>8388608||hash(a.bytes)!==m.sha256)return wait('ARTIFACT_HASH_MISMATCH');
   hashes.add(m.sha256);
   const data=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(a.bytes));
   if(m.format==='KR_BROWSER_DATA'&&(!stamp(data?.fetchedAt)||Date.parse(data.fetchedAt)>Date.parse(m.capturedAt)))return wait('CAPTURE_TIME_MISMATCH');
   const localDate=dateIn(m.capturedAt,market);
   extract(data,m.format,(symbol,date,row,basis)=>{
    if(!symbols.has(symbol))fail(); // explicitly scoped export; never inspect unrelated portfolios
    const i=symbols.get(symbol);
    if(!weekday(date)||date>calendar.expected||date>localDate||date<i.listingDate)fail();
    let values;
    if(market==='KR'){
     const b=validateKRBar({code:symbol,date,...Object.fromEntries(fields.map(k=>[k,row?.[k]]))},calendar.expected);
     if(!b)fail();values=Object.fromEntries(fields.map(k=>[k,b[k]]));
    }else values=price(row);
    if(date>=calendar.sessions.at(-252)&&!required.has(date))fail();
    if(!required.has(date))return;
    const key=symbol+':'+date,previous=observed.get(key);
    if(!previous)observed.set(key,{symbol,date,values,bases:new Set([basis]),formats:new Set([m.format]),conflict:false});
    else{
     if(fields.some(k=>previous.values[k]!==values[k]))previous.conflict=true;
     previous.bases.add(basis);previous.formats.add(m.format);
    }
    sourceCounts[m.format]=(sourceCounts[m.format]??0)+1;
   });
  }
  const plan=planHistoryGaps({market,sessions:calendar.sessions,expected:calendar.expected,calendarVerified:true,
   instruments:instruments.map(i=>({...i,dates:[...observed.values()].filter(r=>r.symbol===i.symbol).map(r=>r.date)})),maxTasks:instruments.length*252});
  if(plan.status!=='PLAN_READY')return wait(plan.reason);
  const inventory=plan.inventory.map(i=>{
   const rows=[...observed.values()].filter(r=>r.symbol===i.symbol);
   const conflicts=rows.filter(r=>r.conflict).map(r=>r.date).sort();
   const mixedBasis=rows.filter(r=>!r.conflict&&r.bases.size>1).map(r=>r.date).sort();
   return {symbol:i.symbol,required:i.required,observed:i.available,structuralCandidates:rows.length-conflicts.length-mixedBasis.length,
    conflicts,mixedBasis,unobserved:i.missing,unobservedDates:plan.tasks.filter(t=>t.symbol===i.symbol).map(t=>t.date).sort(),shortListing:i.shortListing};
  });
  // Conflicting or different-basis dates are observed-but-quarantined, not fresh
  // collection tasks. Missing only means not in these scoped supplied artifacts.
  return {...locked,status:'INVENTORY_REVIEW_READY',mode,market,inventory,sourceCounts,totalUnobserved:plan.totalMissing,
   tasks:plan.tasks.slice(0,maxTasks),tasksAdvisoryOnly:true,sourceProvenanceVerified:false,rightsVerified:false,adjustmentVerified:false,
   rawRowsReturned:false,coverageScope:'SUPPLIED_ARTIFACTS_ONLY'};
 }catch{return wait('INVALID_ARTIFACT_ROWS');}
}
