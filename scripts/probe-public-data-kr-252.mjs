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
export function validate(j,t,dates){
 const h=j?.response?.header,b=j?.response?.body;
 if(!['00','0'].includes(String(h?.resultCode)))return {ok:false,reason:'provider rejected'};
 const item=b?.items?.item,rows=Array.isArray(item)?item:item&&typeof item==='object'?[item]:[];
 if(int(b?.totalCount)!==dates.length||rows.length!==dates.length)return {ok:false,reason:'count mismatch'};
 const n=rows.map(x=>({date:x?.basDt,code:x?.srtnCd,values:['mkp','hipr','lopr','clpr','trqu'].map(k=>int(x?.[k]))})).sort((a,b)=>String(a.date).localeCompare(String(b.date)));
 const ok=n.every((x,i)=>{const [o,h,l,c,v]=x.values;return x.code===t.code&&x.date===dates[i]&&x.values.every(Number.isSafeInteger)&&o>0&&h>0&&l>0&&c>0&&v>=0&&h>=Math.max(o,c)&&l<=Math.min(o,c)&&h>=l;});
 return ok?{ok:true,digest:createHash('sha256').update(JSON.stringify(n)).digest('hex')}:{ok:false,reason:'date, identity or OHLCV validation failed'};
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
  try{
   const u=new URL('https://apis.data.go.kr/1160100/'+t.service+'/'+t.op);
   // End is exclusive; single page only, never auto-paginate.
   u.search=new URLSearchParams({serviceKey:key,resultType:'json',pageNo:'1',numOfRows:'252',beginBasDt:dates[0],endBasDt:'20261225',srtnCd:t.code});
   result.requests++;
   const r=await fetchFn(u,{redirect:'error',signal:AbortSignal.timeout(20000)});
   log('SOURCE 금융위원회 공공데이터포털 dataset',t.dataset,'한국거래소 원천; HTTP',r.status);
   if(!r.ok){log('Stopped: HTTP failure; no retry');break;}
   const v=validate(await r.json(),t,dates);
   if(!v.ok){log('Stopped:',v.reason,'; no retry');break;}
   log('PASS',t.dataset,t.code,'252/252',dates[0],dates.at(-1),'sha256',v.digest);
   result.valid++;
  }catch(e){log('Stopped: '+(e?.name==='TimeoutError'?'timeout':e?.name==='SyntaxError'?'invalid JSON':'transport/processing error')+'; no retry');break;}
 }
 log('SUMMARY valid instruments',result.valid,'of 2; requests',result.requests,'of 2; no raw data stored; analysisReady=false');
 return result;
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const r=await run({env:process.env});if(r.valid!==2)process.exitCode=1;
}
