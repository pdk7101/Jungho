// IEUM INVEST | Owner: 박정호; AI assistant: 이음.
// Isolated, two-GET maximum read-only continuity check; no raw retention.
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
export const targets=Object.freeze([
 Object.freeze({service:'GetStockSecuritiesInfoService_V3',op:'getStockPriceInfo_V3',code:'003280',dataset:'15094808'}),
 Object.freeze({service:'GetSecuritiesProductInfoService_V3',op:'getETFPriceInfo_V3',code:'329200',dataset:'15094806'})
]);
export async function datesFromFixture(){
 const dates=JSON.parse(await readFile(new URL('../research/historical-evidence-kr-supplement-20261226.json',import.meta.url),'utf8')).KR.observedSessions;
 if(!Array.isArray(dates)||dates.length!==252||dates[0]!=='20251215'||dates.at(-1)!=='20261224'||dates.some((d,i)=>typeof d!=='string'||!/^\d{8}$/.test(d)||(i&&dates[i-1]>=d)))throw Error('Unexpected observed session fixture');
 return dates;
}
const int=x=>typeof x==='string'&&/^\d+$/.test(x)?Number(x):typeof x==='number'?x:NaN;
// Classify the location of gaps, not their cause. Never promote incomplete evidence.
export function classifyMissingSessions(dates,missing){
 if(!Array.isArray(dates)||!dates.length||!Array.isArray(missing)||!missing.length)return 'unknown';
 const unique=new Set(missing);
 if(unique.size!==missing.length||missing.some(d=>!dates.includes(d)))return 'unknown';
 return missing.length<dates.length&&dates.slice(-missing.length).every(d=>unique.has(d))?'latest sessions missing':'historical or mixed gaps';
}
export function validate(j,t,dates){
 const h=j?.response?.header,b=j?.response?.body;
 if(!['00','0'].includes(String(h?.resultCode)))return {ok:false,reason:'provider rejected'};
 const item=b?.items?.item,rows=Array.isArray(item)?item:item&&typeof item==='object'?[item]:[];
 if(int(b?.totalCount)!==dates.length||rows.length!==dates.length){
  const safe=x=>Number.isSafeInteger(x)&&x>=0?x:null;
  const total=safe(int(b?.totalCount)),pageSize=safe(int(b?.numOfRows)),page=safe(int(b?.pageNo));
  const expected=new Set(dates),observed=new Set(rows.map(x=>x?.basDt).filter(d=>expected.has(d)));
  return {ok:false,reason:'count mismatch',counts:{expected:dates.length,returned:rows.length,total,pageSize,page,missingExpected:dates.length-observed.size},missingDates:dates.filter(d=>!observed.has(d))};
 }
 const n=rows.map(x=>({date:x?.basDt,code:x?.srtnCd,values:['mkp','hipr','lopr','clpr','trqu'].map(k=>int(x?.[k]))})).sort((a,b)=>String(a.date).localeCompare(String(b.date)));
 const ok=n.every((x,i)=>{const [o,h,l,c,v]=x.values;return x.code===t.code&&x.date===dates[i]&&x.values.every(Number.isSafeInteger)&&o>0&&h>0&&l>0&&c>0&&v>=0&&h>=Math.max(o,c)&&l<=Math.min(o,c)&&h>=l;});
 return ok?{ok:true,digest:createHash('sha256').update(JSON.stringify(n)).digest('hex')}:{ok:false,reason:'date, identity or OHLCV validation failed'};
}
// Report fixed categories only. Never emit error.message, stack, cause, URL, headers, or body.
const transportCodes=Object.freeze({
 EAI_AGAIN:'dns temporary',ENOTFOUND:'dns lookup',ECONNREFUSED:'connection refused',
 ECONNRESET:'connection reset',EPIPE:'connection closed',ETIMEDOUT:'timeout',
 UND_ERR_CONNECT_TIMEOUT:'timeout',UND_ERR_HEADERS_TIMEOUT:'timeout',UND_ERR_BODY_TIMEOUT:'timeout',
 UND_ERR_SOCKET:'connection closed',CERT_HAS_EXPIRED:'tls certificate',
 DEPTH_ZERO_SELF_SIGNED_CERT:'tls certificate',SELF_SIGNED_CERT_IN_CHAIN:'tls certificate',
 UNABLE_TO_VERIFY_LEAF_SIGNATURE:'tls certificate',UNABLE_TO_GET_ISSUER_CERT_LOCALLY:'tls certificate',
 ERR_TLS_CERT_ALTNAME_INVALID:'tls certificate'
});
export function classifyFailure(error,phase){
 if(phase==='validate')return 'response validation exception';
 if(error?.name==='TimeoutError'||error?.name==='AbortError')return 'timeout or abort';
 if(phase==='json'&&error?.name==='SyntaxError')return 'invalid JSON';
 const codes=[error?.code,error?.cause?.code];
 for(const code of codes)if(typeof code==='string'&&Object.hasOwn(transportCodes,code))return transportCodes[code];
 return phase==='json'?'response body processing failure':phase==='request'?'transport failure unknown':'request preparation failure';
}
export function classifyHTTP(status){
 if(!Number.isInteger(status)||status<100||status>599)return 'invalid HTTP status';
 if(status>=300&&status<400)return 'redirect refused';
 if(status===401||status===403)return 'access rejected';
 if(status===429)return 'rate limited';
 if(status>=500)return 'upstream HTTP failure';
 if(status>=400)return 'request rejected';
 return status>=200&&status<300?'success':'unexpected HTTP status';
}
export async function run({env={},fetchFn=fetch,log=console.log}={}){
 const dates=await datesFromFixture();
 const result={valid:0,requests:0,analysisReady:false};
 // Exact, expiring, owner-confirmed quota gate; no default authorization.
 // The workflow must provide the confirmation date after independent review.
 const today=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Seoul'}).format(new Date()).replaceAll('-','');
 if(env.FSC_252_QUOTA_CONFIRMED_KST!==today){log('Blocked: today quota not confirmed; zero requests');return result;}
 let key=(env.DATA_GO_KR_SERVICE_KEY||'').trim();
 if(/%[0-9a-f]{2}/i.test(key)){try{key=decodeURIComponent(key)}catch{log('Invalid key encoding; zero requests');return result;}}
 if(!key){log('Missing secret; zero requests');return result;}
 for(const t of targets){
  let phase='prepare';
  try{
   const u=new URL('https://apis.data.go.kr/1160100/'+t.service+'/'+t.op);
   // End is exclusive; single page only, never auto-paginate.
   u.search=new URLSearchParams({serviceKey:key,resultType:'json',pageNo:'1',numOfRows:'252',beginBasDt:dates[0],endBasDt:'20261225',srtnCd:t.code});
   result.requests++;
   phase='request';
   // Manual mode exposes a redirect status but never follows the Location.
   const r=await fetchFn(u,{redirect:'manual',signal:AbortSignal.timeout(20000)});
   const status=r?.status, category=classifyHTTP(status);
   log('SOURCE 금융위원회 공공데이터포털 dataset',t.dataset,'한국거래소 원천; HTTP',Number.isInteger(status)&&status>=100&&status<=599?status:'unknown');
   if(category!=='success'||r?.ok!==true){log('Stopped:',category==='success'?'inconsistent HTTP response':category,'; no retry');break;}
   phase='json';
   const body=await r.json();
   phase='validate';
   const v=validate(body,t,dates);
   if(!v.ok){if(v.counts){log('COUNT_DIAGNOSTICS',JSON.stringify(v.counts));log('MISSING_EXPECTED_DATES',JSON.stringify(v.missingDates));log('GAP_LOCATION',classifyMissingSessions(dates,v.missingDates));}log('Stopped:',v.reason,'; no retry');break;}
   log('PASS',t.dataset,t.code,'252/252',dates[0],dates.at(-1),'sha256',v.digest);
   result.valid++;
  }catch(e){log('Stopped:',classifyFailure(e,phase),'; no retry');break;}
 }
 log('SUMMARY valid instruments',result.valid,'of 2; requests',result.requests,'of 2; no raw data stored; analysisReady=false');
 return result;
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const r=await run({env:process.env});if(r.valid!==2)process.exitCode=1;
}
