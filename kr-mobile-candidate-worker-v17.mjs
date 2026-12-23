// Opt-in endpoint for Android Kiwoom candidate bars. Never accesses portfolio tables.
import {KR_REVIEWED_SCHEDULE_2026} from './kr-calendar-v17.mjs';
import {calendarForRequest} from './kr-mobile-calendar-source-v17.mjs';
const PATH='/collector/kr-candidate';
const SYMBOLS=['329200','0167B0','469070','0131V0','455030','278530'];
const LIMIT=8192;
const SCHEMA='v17-kiwoom-mobile-candidate-1';
const SQL_CREATE='CREATE TABLE IF NOT EXISTS kr_mobile_candidate_v17 (trade_date TEXT PRIMARY KEY,payload TEXT NOT NULL,received_at TEXT NOT NULL)';
const SQL_INSERT='INSERT INTO kr_mobile_candidate_v17(trade_date,payload,received_at) VALUES(?,?,?) ON CONFLICT(trade_date) DO NOTHING';
const SQL_READ='SELECT payload FROM kr_mobile_candidate_v17 WHERE trade_date=?';
const reply=(status,data)=>new Response(JSON.stringify(data),{status,headers:{'Content-Type':'application/json','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
const plain=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
const exact=(x,keys)=>plain(x)&&Object.keys(x).length===keys.length&&keys.every(k=>Object.hasOwn(x,k));
const isoDay=d=>d.slice(0,4)+'-'+d.slice(4,6)+'-'+d.slice(6);
const kstDay=now=>new Date(now.getTime()+9*3600000).toISOString().slice(0,10).replaceAll('-','');
const integer=(v,min)=>Number.isSafeInteger(v)&&v>=min;
// Scheduling eligibility, not proof of a final exchange close. Server clock only.
export function candidateDateAllowed(day,now,{sameDayEnabled=false,calendar=KR_REVIEWED_SCHEDULE_2026}={}){
 if(!(now instanceof Date)||!Number.isFinite(+now)||typeof day!=='string'||!/^\d{8}$/.test(day)||day>kstDay(now)||day<'20000101')return false;
 const d=new Date(isoDay(day)+'T00:00:00Z');
 if(!Number.isFinite(+d)||d.toISOString().slice(0,10)!==isoDay(day)||[0,6].includes(d.getUTCDay()))return false;
 // Preserve the original historical-only behavior unless explicitly enabled.
 if(sameDayEnabled!==true)return day<kstDay(now);
 if(calendar?.verified!==true||typeof calendar.source!=='string'||!calendar.source.trim()||!calendar.sessions||!Object.hasOwn(calendar.sessions,day))return false;
 const s=calendar.sessions[day];
 if(!s||!Number.isInteger(s.open)||!Number.isInteger(s.ready)||s.open<0||s.open>=s.ready||s.ready>1439)return false;
 if(day<kstDay(now))return true;
 const kst=new Date(+now+9*3600000);
 return kst.getUTCHours()*60+kst.getUTCMinutes()>=s.ready;
}
export function normalizeCandidate(body,now=new Date(),policy={}){
 if(!exact(body,['schema','date','bars'])||body.schema!==SCHEMA||!candidateDateAllowed(body.date,now,policy)||!Array.isArray(body.bars)||body.bars.length!==SYMBOLS.length)throw Error('invalid_batch');
 const seen=new Map();
 for(const b of body.bars){
  if(!exact(b,['symbol','date','open','high','low','close','volume'])||!SYMBOLS.includes(b.symbol)||seen.has(b.symbol)||b.date!==body.date||![b.open,b.high,b.low,b.close].every(v=>integer(v,1))||!integer(b.volume,0)||b.high<Math.max(b.open,b.close)||b.low>Math.min(b.open,b.close)||b.high<b.low)throw Error('invalid_bar');
  seen.set(b.symbol,{symbol:b.symbol,date:b.date,open:b.open,high:b.high,low:b.low,close:b.close,volume:b.volume});
 }
 return {schema:SCHEMA,date:body.date,source:'self_reported_kiwoom_ka11081',verified:false,calendarConfirmed:false,regularSessionConfirmed:false,signalEligible:false,bars:SYMBOLS.map(s=>seen.get(s))};
}
export async function readBody(request){
 const declared=request.headers.get('Content-Length');
 if(declared!==null&&(!/^\d+$/.test(declared)||Number(declared)>LIMIT))throw Error('size');
 if(!request.body)throw Error('empty');
 const reader=request.body.getReader(),decoder=new TextDecoder('utf-8',{fatal:true});
 let total=0,text='';
 try{
  for(;;){const {done,value}=await reader.read();if(done)break;total+=value.byteLength;if(total>LIMIT){await reader.cancel();throw Error('size');}text+=decoder.decode(value,{stream:true});}
  text+=decoder.decode();
 }finally{reader.releaseLock();}
 return JSON.parse(text);
}
export async function authorized(request,secret){
 const h=request.headers.get('Authorization')||'';
 if(!/^Bearer [a-f0-9]{64}$/.test(h))return false;
 const enc=new TextEncoder();
 const [a,b]=await Promise.all([crypto.subtle.digest('SHA-256',enc.encode(h.slice(7))),crypto.subtle.digest('SHA-256',enc.encode(secret))]);
 const aa=new Uint8Array(a),bb=new Uint8Array(b);let diff=0;
 for(let i=0;i<aa.length;i++)diff|=aa[i]^bb[i];
 return diff===0;
}
export function collectorSecret(env){
 const secret=env.KR_COLLECTOR_TOKEN;
 return typeof secret==='string'&&/^[a-f0-9]{64}$/.test(secret)&&![env.PORTFOLIO_SYNC_TOKEN,env.KRX_QUOTE_TOKEN,env.KIWOOM_APP_KEY,env.KIWOOM_APP_SECRET].includes(secret)?secret:null;
}
export async function receiveCandidate(request,env,now=new Date(),fetcher=fetch){
 const url=new URL(request.url);
 if(url.pathname!==PATH||url.search)return reply(404,{error:'path'});
 if(request.method!=='POST')return reply(405,{error:'method'});
 if(request.headers.has('Origin'))return reply(403,{error:'native_client_only'});
 const mode=env.KR_COLLECTOR_MODE;
 if(!['preview','candidate'].includes(mode))return reply(503,{error:'collector_disabled'});
 const secret=collectorSecret(env);
 if(!secret)return reply(503,{error:'collector_config'});
 if(!await authorized(request,secret))return reply(401,{error:'authorization'});
 if(!/^application\/json(?:\s*;|$)/i.test(request.headers.get('Content-Type')||''))return reply(415,{error:'content_type'});
 let batch,body;
 try{body=await readBody(request);}catch(e){return reply(e.message==='size'?413:400,{error:'invalid_candidate'});}
 const sameDayEnabled=env.KR_COLLECTOR_CLOSE_MODE==='scheduled_candidate';
 let calendar;
 try{if(sameDayEnabled)calendar=await calendarForRequest(env,now,fetcher);}catch{return reply(503,{error:'calendar_unavailable'});}
 try{batch=normalizeCandidate(body,now,{sameDayEnabled,calendar});}catch{return reply(400,{error:'invalid_candidate'});}
 const result={ok:true,mode,date:batch.date,received:batch.bars.length,verified:false,signalEligible:false};
 if(mode==='preview')return reply(200,{...result,stored:false});
 if(!env.DB)return reply(503,{error:'candidate_db_unavailable'});
 try{
  const payload=JSON.stringify(batch);
  await env.DB.prepare(SQL_CREATE).run();
  const inserted=await env.DB.prepare(SQL_INSERT).bind(batch.date,payload,now.toISOString()).run();
  const existing=await env.DB.prepare(SQL_READ).bind(batch.date).first();
  if(!existing)return reply(503,{error:'candidate_db_unavailable'});
  if(existing.payload!==payload)return reply(409,{error:'candidate_conflict',date:batch.date,signalEligible:false});
  return reply(200,{...result,stored:true,duplicate:inserted.meta?.changes===0});
 }catch(_){return reply(503,{error:'candidate_db_unavailable'});}
}
export default {fetch(request,env){return receiveCandidate(request,env);}};
