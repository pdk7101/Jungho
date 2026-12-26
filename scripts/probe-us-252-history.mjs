// Bounded read-only SCHD API diagnostic; no prices, tokens, response bodies or keys printed.
import fs from 'node:fs';
import {createHash} from 'node:crypto';
const key=process.env.ALPACA_API_KEY, secret=process.env.ALPACA_SECRET_KEY;
const stop=reason=>{console.log('STOP',reason);process.exit(1);};
if(!key||!secret)stop('missing existing probe credentials');
const evidence=JSON.parse(fs.readFileSync('research/historical-evidence-20261226.json','utf8'));
const expected=evidence.US.sessions, symbol='SCHD', asof='2026-12-26';
const iso=d=>d.slice(0,4)+'-'+d.slice(4,6)+'-'+d.slice(6);
const epoch=d=>Date.parse(iso(d)+'T00:00:00Z');
if(expected.length!==252||expected[0]!=='20251224'||expected.at(-1)!=='20261224'||
 expected.some((d,i)=>!/^[0-9]{8}$/.test(d)||!Number.isFinite(epoch(d))||(i&&d<=expected[i-1])))stop('unexpected observed date reference');
if(Date.now()<=epoch(expected.at(-1))+86400000+900000)stop('end not sufficiently historical');
const ranges=[];
for(let i=0;i<expected.length;){
 const first=expected[i];let j=i+1;
 while(j<expected.length&&epoch(expected[j])-epoch(first)<100*86400000)j++;
 ranges.push(expected.slice(i,j));i=j;
}
if(ranges.length!==4)stop('unexpected request budget');
const f=new Intl.DateTimeFormat('en-US',{timeZone:'America/New_York',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23'});
function session(t){
 if(typeof t!=='string'||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/.test(t)||!Number.isFinite(Date.parse(t)))return null;
 const p=Object.fromEntries(f.formatToParts(new Date(t)).map(v=>[v.type,v.value]));
 return p.hour==='00'&&p.minute==='00'&&p.second==='00'?p.year+p.month+p.day:null;
}
function valid(b){return b&&['o','h','l','c'].every(k=>typeof b[k]==='number'&&Number.isFinite(b[k])&&b[k]>0)&&b.l<=Math.min(b.o,b.c)&&b.h>=Math.max(b.o,b.c)&&Number.isSafeInteger(b.v)&&b.v>=0;}
const data={raw:new Map(),split:new Map()};let calls=0;
for(let i=0;i<ranges.length;i++){
 const range=ranges[i], allowed=new Set(range);
 for(const mode of ['raw','split']){
  const url=new URL('https://data.alpaca.markets/v2/stocks/SCHD/bars');
  url.search=new URLSearchParams({timeframe:'1Day',feed:'sip',adjustment:mode,asof,start:iso(range[0])+'T00:00:00Z',end:iso(range.at(-1))+'T23:59:59Z',limit:'1000',sort:'asc'});
  let response;calls++;
  try{response=await fetch(url,{headers:{'APCA-API-KEY-ID':key,'APCA-API-SECRET-KEY':secret},redirect:'error',signal:AbortSignal.timeout(15000)});}catch{stop('network failure');}
  console.log('SCHD window',i+1,mode,'HTTP',response.status,'call',calls);
  if(!response.ok)stop('provider HTTP '+response.status);
  let body;try{body=await response.json();}catch{stop('invalid JSON');}
  if(body.symbol!==symbol||!Array.isArray(body.bars)||body.next_page_token!==null||body.bars.length>range.length)stop('symbol, response shape or unexpected pagination');
  for(const b of body.bars){
   if(!valid(b))stop('invalid OHLCV');
   const d=session(b.t);
   if(!allowed.has(d)||data[mode].has(d))stop('unexpected date or duplicate');
   data[mode].set(d,[b.o,b.h,b.l,b.c,b.v]);
  }
  console.log('window',i+1,mode,'received',body.bars.length,'expected',range.length);
 }
}
const paired=expected.filter(d=>data.raw.has(d)&&data.split.has(d));
const changes=paired.filter(d=>data.raw.get(d).some((v,k)=>v!==data.split.get(d)[k]));
const hash=mode=>createHash('sha256').update(JSON.stringify(expected.filter(d=>data[mode].has(d)).map(d=>[d,data[mode].get(d)]))).digest('hex');
console.log('SUMMARY SCHD raw',data.raw.size,'split',data.split.size,'paired',paired.length,'expected',expected.length,'different',changes.length,'calls',calls);
console.log('raw sha256',hash('raw'),'split sha256',hash('split'));
console.log('REFERENCE ONLY observed market dates; session coverage, licensed storage, adjustment events and revision unverified; no DB writes or orders');
if(paired.length!==expected.length)process.exitCode=1;
