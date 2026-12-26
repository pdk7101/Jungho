// IEUM INVEST | Owner: 박정호; AI assistant: 이음.
// Bounded historical transport/shape check. No raw rows, secrets, account data,
// decision signals, persistent files, schedules or production activation.
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
const observed=JSON.parse(await readFile(new URL('../research/historical-evidence-kr-supplement-20261226.json',import.meta.url),'utf8')).KR.observedSessions;
const dates=observed.filter(x=>x<='20260626').slice(-40);
if(dates.length!==40||new Set(dates).size!==40||dates[0]!=='20260428'||dates.at(-1)!=='20260626'||dates.some((d,i)=>!/^\d{8}$/.test(d)||(i&&dates[i-1]>=d)))throw Error('Unexpected observed session fixture');
let key=(process.env.DATA_GO_KR_SERVICE_KEY||'').trim();
if(/%[0-9a-f]{2}/i.test(key)){try{key=decodeURIComponent(key)}catch{console.log('Invalid key encoding');process.exit(1)}}
if(!key){console.log('Missing secret; zero requests');process.exit(1)}
const targets=[
 {service:'GetStockSecuritiesInfoService_V3',op:'getStockPriceInfo_V3',code:'003280',dataset:'15094808'},
 {service:'GetSecuritiesProductInfoService_V3',op:'getETFPriceInfo_V3',code:'329200',dataset:'15094806'}
];
const int=x=>typeof x==='string'&&/^\d+$/.test(x)?Number(x):typeof x==='number'?x:NaN;
let valid=0,requests=0;
for(const t of targets){
 try{
  const u=new URL('https://apis.data.go.kr/1160100/'+t.service+'/'+t.op);
  // The documented end boundary is exclusive. Use the day after the final observed session.
  u.search=new URLSearchParams({serviceKey:key,resultType:'json',pageNo:'1',numOfRows:'50',beginBasDt:dates[0],endBasDt:'20260627',srtnCd:t.code});
  requests++;
  const r=await fetch(u,{redirect:'error',signal:AbortSignal.timeout(20000)});
  console.log('SOURCE 금융위원회 공공데이터포털 dataset',t.dataset,'한국거래소 원천; HTTP',r.status);
  if(!r.ok){console.log('Stopped: HTTP failure; no retry');break;}
  const j=await r.json(),h=j.response?.header,b=j.response?.body;
  if(!['00','0'].includes(String(h?.resultCode))){console.log('Stopped: provider rejected; no retry');break;}
  const item=b?.items?.item;
  const rows=Array.isArray(item)?item:item&&typeof item==='object'?[item]:[];
  const total=int(b?.totalCount);
  // Fixed count, full response, exact dates, single requested instrument, OHLCV integrity.
  if(total!==40||rows.length!==40){console.log('Stopped: count mismatch','expected',40,'total',Number.isSafeInteger(total)?total:'unknown','returned',rows.length);break;}
  const normalized=rows.map(x=>({date:x.basDt,code:x.srtnCd,values:['mkp','hipr','lopr','clpr','trqu'].map(k=>int(x[k]))})).sort((a,b)=>String(a.date).localeCompare(String(b.date)));
  const ok=normalized.every((x,i)=>{const [o,h,l,c,v]=x.values;return x.code===t.code&&x.date===dates[i]&&x.values.every(Number.isSafeInteger)&&o>0&&h>0&&l>0&&c>0&&v>=0&&h>=Math.max(o,c)&&l<=Math.min(o,c)&&h>=l;});
  if(!ok){console.log('Stopped: date, identity or OHLCV validation failed');break;}
  // Digest only, not prices or a signal. Distinguish from adjusted-series validation.
  console.log('PASS',t.dataset,t.code,'40/40',dates[0],dates.at(-1),'sha256',createHash('sha256').update(JSON.stringify(normalized)).digest('hex'));
  valid++;
 }catch(e){console.log('Stopped: '+(e?.name==='TimeoutError'?'timeout':e?.name==='SyntaxError'?'invalid JSON':'transport/processing error')+'; no retry');break;}
}
console.log('SUMMARY valid instruments',valid,'of 2; requests',requests,'of 2; no raw data stored; analysisReady=false');
if(valid!==2)process.exitCode=1;
