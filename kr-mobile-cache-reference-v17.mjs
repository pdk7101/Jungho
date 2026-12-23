// Independent existing KR history cache read; no portfolio records or provider calls.
import {authorized} from './kr-mobile-candidate-worker-v17.mjs';
import {canonicalSymbols,validDay} from './kr-mobile-symbol-registry-v17.mjs';
import {bridgeSecret} from './kr-mobile-registry-bridge-v17.mjs';
export const REFERENCE_PATH='/internal/kr-collector-history';
export const REFERENCE_SCHEMA='v17-kr-cache-reference-1';
const reply=(status,body)=>new Response(JSON.stringify(body),{status,headers:{'Content-Type':'application/json','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
export const BAR_FIELDS=['open','high','low','close','volume'];
export function referenceBar(b,date,symbols){
 if(!b||Object.keys(b).length!==7||b.date!==date||!symbols.includes(b.symbol)||!BAR_FIELDS.slice(0,4).every(k=>typeof b[k]==='number'&&Number.isFinite(b[k])&&b[k]>0)||!Number.isSafeInteger(b.volume)||b.volume<0||b.high<Math.max(b.open,b.close)||b.low>Math.min(b.open,b.close)||b.high<b.low)throw Error('reference_bar');
 return {symbol:b.symbol,date,open:b.open,high:b.high,low:b.low,close:b.close,volume:b.volume};
}
export async function serveCacheReference(request,env,now=new Date()){
 const url=new URL(request.url);
 if(url.pathname!==REFERENCE_PATH)return reply(404,{error:'path'});
 if(request.method!=='GET')return reply(405,{error:'method'});
 if(request.headers.has('Origin'))return reply(403,{error:'origin'});
 if(env.KR_COLLECTOR_HISTORY_READ_MODE!=='enabled'||env.KR_HISTORY_SCHEDULED_AUTHORIZED!=='true')return reply(503,{error:'disabled'});
 const secret=bridgeSecret(env);
 if(!secret)return reply(503,{error:'config'});
 if(!await authorized(request,secret))return reply(401,{error:'authorization'});
 const date=url.searchParams.get('date'),today=new Date(+now+9*3600000).toISOString().slice(0,10).replaceAll('-','');
 let symbols;
 try{
  if([...url.searchParams.keys()].length!==2||!validDay(date)||date<'20261222'||date>=today)throw Error('date');
  symbols=canonicalSymbols(url.searchParams.get('symbols')?.split(','));
 }catch{return reply(400,{error:'request'});}
 try{
  const q='SELECT symbol,trade_date AS date,open,high,low,close,volume FROM kr_daily_history_v17 WHERE trade_date=? AND symbol IN ('+symbols.map(()=>'?').join(',')+') ORDER BY symbol';
  const r=await env.DB.prepare(q).bind(date,...symbols).all();
  if(r?.success!==true||!Array.isArray(r.results)||r.results.length>symbols.length)throw Error('reference_read');
  const bars=r.results.map(b=>referenceBar(b,date,symbols));
  if(new Set(bars.map(b=>b.symbol)).size!==bars.length)throw Error('reference_duplicate');
  return reply(200,{schema:REFERENCE_SCHEMA,date,cachedOnly:true,bars});
 }catch{return reply(503,{error:'reference_unavailable'});}
}
