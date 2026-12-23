// Separate opt-in V2 registry-aware candidate path. Legacy date-only storage is never modified.
import {authorized,collectorSecret,candidateDateAllowed,readBody} from './kr-mobile-candidate-worker-v17.mjs';
import {calendarForRequest} from './kr-mobile-calendar-source-v17.mjs';
import {registryForDay,validDay} from './kr-mobile-symbol-registry-v17.mjs';
import {registryForRequest} from './kr-mobile-registry-bridge-v17.mjs';
export const PLAN_PATH='/collector/kr-symbol-plan',UPLOAD_PATH='/collector/kr-symbol-candidate';
export const TABLE_V2='kr_mobile_candidate_sets_v17';
export const SQL_CREATE_V2='CREATE TABLE IF NOT EXISTS kr_mobile_candidate_sets_v17 (trade_date TEXT PRIMARY KEY,registry_id TEXT NOT NULL,payload TEXT NOT NULL,received_at TEXT NOT NULL)';
const INSERT='INSERT INTO kr_mobile_candidate_sets_v17(trade_date,registry_id,payload,received_at) VALUES(?,?,?,?) ON CONFLICT(trade_date) DO NOTHING';
const READ='SELECT registry_id,payload FROM kr_mobile_candidate_sets_v17 WHERE trade_date=?';
const SCHEMA='v17-kiwoom-mobile-candidate-2';
const DAY=86400000,MAX_DAYS=4000;
const exact=(o,keys)=>o&&typeof o==='object'&&!Array.isArray(o)&&Object.keys(o).length===keys.length&&keys.every(k=>Object.hasOwn(o,k));
const dayKey=t=>new Date(t).toISOString().slice(0,10).replaceAll('-','');
const toTime=d=>Date.parse(d.slice(0,4)+'-'+d.slice(4,6)+'-'+d.slice(6)+'T00:00:00Z');
const integer=(v,min)=>Number.isSafeInteger(v)&&v>=min;
const reply=(status,data)=>new Response(JSON.stringify(data),{status,headers:{'Content-Type':'application/json','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
export function normalizeSymbolBatch(body,now,calendar,revisions,sameDayEnabled){
 if(!exact(body,['schema','date','registryId','bars'])||body.schema!==SCHEMA||!candidateDateAllowed(body.date,now,{sameDayEnabled:true,calendar})||(sameDayEnabled!==true&&body.date===dayKey(+now+9*3600000)))throw Error('invalid_batch');
 const selected=registryForDay(revisions,body.date);
 if(!selected||body.registryId!==selected.registryId||!Array.isArray(body.bars)||body.bars.length!==selected.symbols.length)throw Error('invalid_membership');
 const seen=new Map();
 for(const b of body.bars){
  if(!exact(b,['symbol','date','open','high','low','close','volume'])||!selected.symbols.includes(b.symbol)||seen.has(b.symbol)||b.date!==body.date||![b.open,b.high,b.low,b.close].every(v=>integer(v,1))||!integer(b.volume,0)||b.high<Math.max(b.open,b.close)||b.low>Math.min(b.open,b.close)||b.high<b.low)throw Error('invalid_bar');
  seen.set(b.symbol,{symbol:b.symbol,date:b.date,open:b.open,high:b.high,low:b.low,close:b.close,volume:b.volume});
 }
 return {schema:SCHEMA,date:body.date,registryId:selected.registryId,source:'self_reported_kiwoom_ka11081',verified:false,calendarConfirmed:false,regularSessionConfirmed:false,signalEligible:false,bars:selected.symbols.map(s=>seen.get(s))};
}
export async function readSymbolPlan(db,now,calendar,revisions,sameDayEnabled){
 const today=dayKey(+now+9*3600000),start=revisions[0].effectiveFrom;
 const result=(status,target=null)=>({ok:true,schema:'v17-collector-symbol-plan-1',serverDate:today,status,target,kind:target===null?null:target===today?'same_day':'historical',registryId:target===null?null:registryForDay(revisions,target).registryId,symbols:target===null?[]:registryForDay(revisions,target).symbols,verified:false,signalEligible:false});
 if(start>today)return result('wait');
 const first=toTime(start),last=toTime(today);
 if((last-first)/DAY>=MAX_DAYS||calendar?.verified!==true||typeof calendar.source!=='string'||!calendar.source.trim()||!calendar.sessions)return result('blocked');
 const r=await db.prepare('SELECT trade_date,registry_id FROM kr_mobile_candidate_sets_v17 WHERE trade_date>=? AND trade_date<=? ORDER BY trade_date').bind(start,today).all();
 if(r?.success!==true||!Array.isArray(r.results)||r.results.length>(last-first)/DAY+1)throw Error('inventory');
 const stored=new Map();
 for(const row of r.results){if(!validDay(row.trade_date)||row.trade_date<start||row.trade_date>today||stored.has(row.trade_date)||typeof row.registry_id!=='string')throw Error('inventory');stored.set(row.trade_date,row.registry_id);}
 let oldest=null,sameDay=null;
 for(let t=first;t<=last;t+=DAY){
  const date=dayKey(t),present=stored.has(date);
  if(!Object.hasOwn(calendar.sessions,date))return result('blocked');
  const s=calendar.sessions[date];
  if(s===null){if(present)return result('blocked');continue;}
  if(!s||!Number.isInteger(s.open)||!Number.isInteger(s.ready)||s.open<0||s.open>=s.ready||s.ready>1439||[0,6].includes(new Date(t).getUTCDay()))return result('blocked');
  const selected=registryForDay(revisions,date);
  if(!selected)return result('blocked');
  if(present){if(stored.get(date)!==selected.registryId)return result('blocked');continue;}
  if(date===today){if(sameDayEnabled===true&&candidateDateAllowed(date,now,{sameDayEnabled:true,calendar}))sameDay=date;}
  else if(oldest===null)oldest=date;
 }
 // Full date/registry inventory plus bounded recent/rotating historical payload audit.
 const recentStart=Math.max(first,last-44*DAY),windows=[[recentStart,last]];
 const archiveDays=(recentStart-first)/DAY;
 if(archiveDays>0){const pages=Math.ceil(archiveDays/45),page=((last-first)/DAY)%pages,a=first+page*45*DAY;windows.push([a,Math.min(recentStart-DAY,a+44*DAY)]);}
 for(const [a,b] of windows){
  const lo=dayKey(a),hi=dayKey(b);
  const recent=await db.prepare('SELECT trade_date,registry_id,payload,received_at FROM kr_mobile_candidate_sets_v17 WHERE trade_date>=? AND trade_date<=? ORDER BY trade_date').bind(lo,hi).all();
  if(recent?.success!==true||!Array.isArray(recent.results))throw Error('audit');
  const expected=[...stored.keys()].filter(d=>d>=lo&&d<=hi),seen=new Set();
  if(recent.results.length!==expected.length)return result('blocked');
  for(const row of recent.results){
   if(!expected.includes(row.trade_date)||seen.has(row.trade_date)||stored.get(row.trade_date)!==row.registry_id)return result('blocked');
   seen.add(row.trade_date);
   try{
    if(typeof row.received_at!=='string')return result('blocked');
    const at=new Date(row.received_at),p=JSON.parse(row.payload);
    if(!Number.isFinite(+at)||+at>+now||p.date!==row.trade_date||p.registryId!==row.registry_id)return result('blocked');
    if(JSON.stringify(normalizeSymbolBatch({schema:p.schema,date:p.date,registryId:p.registryId,bars:p.bars},at,calendar,revisions,true))!==JSON.stringify(p))return result('blocked');
   }catch{return result('blocked');}
  }
 }
 return sameDay||oldest?result('ready',sameDay??oldest):result('wait');
}
export async function receiveSymbolRequest(request,env,now=new Date(),fetcher=fetch){
 const url=new URL(request.url),plan=url.pathname===PLAN_PATH;
 if((!plan&&url.pathname!==UPLOAD_PATH)||url.search)return reply(404,{error:'path'});
 if(request.method!==(plan?'GET':'POST'))return reply(405,{error:'method'});
 if(request.headers.has('Origin'))return reply(403,{error:'native_client_only'});
 if(env.KR_COLLECTOR_MODE!=='candidate'||env.KR_COLLECTOR_SYMBOL_MODE!=='enabled')return reply(503,{error:'symbol_mode_disabled'});
 const secret=collectorSecret(env);
 if(!secret)return reply(503,{error:'collector_config'});
 if(!await authorized(request,secret))return reply(401,{error:'authorization'});
 if(!env.DB)return reply(503,{error:'candidate_db_unavailable'});
 if(!plan&&!/^application\/json(?:\s*;|$)/i.test(request.headers.get('Content-Type')||''))return reply(415,{error:'content_type'});
 let revisions,calendar;
 try{revisions=await registryForRequest(env,now);calendar=await calendarForRequest(env,now,fetcher);}catch{return reply(503,{error:'registry_or_calendar_unavailable'});}
 const sameDayEnabled=env.KR_COLLECTOR_CLOSE_MODE==='scheduled_candidate';
 if(plan){try{return reply(200,await readSymbolPlan(env.DB,now,calendar,revisions,sameDayEnabled));}catch{return reply(503,{error:'symbol_plan_unavailable'});}}
 let batch;
 try{batch=normalizeSymbolBatch(await readBody(request),now,calendar,revisions,sameDayEnabled);}catch(e){return reply(e.message==='size'?413:400,{error:'invalid_candidate'});}
 try{
  // Table must be provisioned in the isolated candidate DB before enabling V2.
  const payload=JSON.stringify(batch),inserted=await env.DB.prepare(INSERT).bind(batch.date,batch.registryId,payload,now.toISOString()).run();
  const row=await env.DB.prepare(READ).bind(batch.date).first();
  if(!row)return reply(503,{error:'candidate_db_unavailable'});
  if(row.registry_id!==batch.registryId||row.payload!==payload)return reply(409,{error:'candidate_conflict',date:batch.date,signalEligible:false});
  return reply(200,{ok:true,mode:'candidate',date:batch.date,registryId:batch.registryId,received:batch.bars.length,stored:true,duplicate:inserted.meta?.changes===0,verified:false,signalEligible:false});
 }catch{return reply(503,{error:'candidate_db_unavailable'});}
}
