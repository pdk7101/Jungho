// GENERATED from checked-in IEUM INVEST staging sources. Do not edit.
import {isDeepStrictEqual as __ieumDeepEqual} from 'node:util';
// private-portfolio-sync-worker.js
const __ieum_module_0=(()=>{
// Bounded initial history backfill; page 0 is collected by the existing scheduled task.
function krBackfillPage({counts=null,completedPages=[],expected=null,attemptedPages=[]}={}){
 if(typeof expected!=='string'||!/^\d{8}$/.test(expected)||!counts||!Array.isArray(completedPages)||!Array.isArray(attemptedPages))return null;
 const symbols=['329200','0167B0','469070','0131V0','455030','278530'];
 if(symbols.every(s=>Number.isInteger(counts[s])&&counts[s]>=40))return null;
 const pending=[1,2,3,4].filter(p=>!completedPages.includes(p));
 return pending.find(p=>!attemptedPages.includes(p))??pending[0]??null;
}


async function backfillKRHistory(env,expected){
 await env.DB.prepare('CREATE TABLE IF NOT EXISTS kr_history_backfill_v17 (trade_date TEXT NOT NULL,page INTEGER NOT NULL,PRIMARY KEY(trade_date,page))').run();
 const countsResult=await env.DB.prepare('SELECT symbol,COUNT(*) AS n FROM kr_daily_history_v17 WHERE trade_date<=? AND trade_date>=? GROUP BY symbol').bind(expected,new Date(Date.parse(isoDay(expected))-100*86400000).toISOString().slice(0,10).replaceAll('-','')).all();
 const counts=Object.fromEntries((countsResult.results||[]).map(r=>[r.symbol,Number(r.n)]));
 const done=await env.DB.prepare('SELECT page FROM kr_history_backfill_v17 WHERE trade_date=?').bind(expected).all();
 await env.DB.prepare('CREATE TABLE IF NOT EXISTS kr_history_attempt_v17 (trade_date TEXT NOT NULL,page INTEGER NOT NULL,PRIMARY KEY(trade_date,page))').run();
 const attempts=await env.DB.prepare('SELECT page FROM kr_history_attempt_v17 WHERE trade_date=?').bind(expected).all();
 const page=krBackfillPage({counts,expected,completedPages:(done.results||[]).map(r=>r.page),attemptedPages:(attempts.results||[]).map(r=>r.page)});
 if(page===null)return;
 await env.DB.prepare('INSERT OR IGNORE INTO kr_history_attempt_v17(trade_date,page) VALUES(?,?)').bind(expected,page).run();
 const res=await forwardQuote(new Request(ORIGIN+'/quote/krx?page='+page),env,'krx');
 if(!res.ok)return;
 const body=await res.json();
 if(body.ok!==true||body.page!==page||body.latestExpected!==expected||!Array.isArray(body.rows))return;
 const saved=await storeKRHistory(env.DB,body.rows.filter(q=>q&&Object.hasOwn(KR_CODES,q.id)&&KR_CODES[q.id]===q.code),expected);
 if(saved.accepted>0&&saved.conflicts===0&&Array.isArray(body.errors)&&body.errors.length===0)await env.DB.prepare('INSERT OR IGNORE INTO kr_history_backfill_v17(trade_date,page) VALUES(?,?)').bind(expected,page).run();
 console.log('KR_HISTORY_BACKFILL',expected,page,saved.accepted,saved.conflicts,saved.inserted,saved.alreadyStored);
 console.log('KR_HISTORY_BACKFILL_DIAG',expected,page,Array.isArray(body.errors)?body.errors.length:-1,new Set(body.rows.filter(q=>q&&date8(q.date)).map(q=>q.date)).size);
}

// Mirror the existing reviewed calendar's date coverage, not a new holiday guess.
const REPAIR_SYMBOLS=['329200','0167B0','469070','0131V0','455030','278530'];
function repairSessions(expected){
 if(!/^\d{8}$/.test(expected)||expected<'20260928'||expected>'20270131')return null;
 const d=new Date(isoDay(expected)+'T00:00:00Z'),dates=[],closed=new Set(['20261005','20261009','20261225','20261231','20270101']);
 if(!Number.isFinite(+d)||d.toISOString().slice(0,10).replaceAll('-','')!==expected||[0,6].includes(d.getUTCDay())||closed.has(expected))return null;
 for(;dates.length<40;d.setUTCDate(d.getUTCDate()-1)){
  const day=d.toISOString().slice(0,10).replaceAll('-','');
  if(day<'20260928')return null;
  if(![0,6].includes(d.getUTCDay())&&!closed.has(day))dates.unshift(day);
 }
 return dates;
}
// Use the reviewed KR session calendar for weekend recovery only.
function weekendKRRepairSession(scheduledTime){
 const t=new Date(scheduledTime+9*3600000);
 if(!Number.isFinite(+t)||![0,6].includes(t.getUTCDay()))return null;
 const day=()=>t.toISOString().slice(0,10).replaceAll('-','');
 if(day()<'20260928'||day()>'20270131')return null;
 for(let i=0;i<7;i++){
  t.setUTCDate(t.getUTCDate()-1);
  const expected=day(),sessions=repairSessions(expected);
  if(sessions)return {expected,sessions};
 }
 return null;
}
function missingRepairDates(sessions,stored){
 const known=new Set(stored.map(r=>r.symbol+':'+r.trade_date));
 // Latest missing official session first; bounded to two exact dates.
 const missing=sessions.filter(d=>REPAIR_SYMBOLS.some(s=>!known.has(s+':'+d)));
 return {missing,request:missing.slice().reverse().slice(0,2)};
}
async function targetedKRHistory(env,expected,sessions){
 const res=await env.DB.prepare('SELECT symbol,trade_date FROM kr_daily_history_v17 WHERE trade_date>=? AND trade_date<=?').bind(sessions[0],expected).all();
 if(!Array.isArray(res?.results))throw Error('repair_inventory_unavailable');
 const plan=missingRepairDates(sessions,res.results);
 console.log('KR_HISTORY_TARGETED_PLAN',expected,plan.missing.length,plan.request.length);
 if(!plan.request.length)return;
 const cfg=quoteConfig(env,'krx');
 if(!cfg?.service?.fetch)throw Error('repair_service_required');
 const query=new URLSearchParams({dates:plan.request.join(',')});
 const upstream=await cfg.service.fetch(new Request(cfg.url+'/api/krx-history-dates?'+query,{headers:{Origin:ORIGIN,Authorization:'Bearer '+cfg.token,Accept:'application/json'},redirect:'manual'}));
 if(!upstream.ok){console.log('KR_HISTORY_TARGETED_HTTP',expected,upstream.status);return;}
 const body=await upstream.json();
 if(body?.schema!=='krx-history-dates-v17'||JSON.stringify(body.dates)!==JSON.stringify(plan.request)||!Array.isArray(body.rows)||!Array.isArray(body.errors)||body.rows.length>12){console.log('KR_HISTORY_TARGETED_INVALID',expected);return;}
 const allowed=new Set(plan.request);
 const rows=body.rows.filter(q=>q&&allowed.has(q.date)&&REPAIR_SYMBOLS.includes(q.code)&&KR_CODES[q.id]===q.code);
 const saved=await storeKRHistory(env.DB,rows,expected);
 console.log('KR_HISTORY_TARGETED_SAVED',expected,saved.accepted,saved.conflicts,body.errors.length,saved.inserted,saved.alreadyStored);
 // Record bounded, sanitized provider outcomes, never prices or credentials.
 for(const e of body.errors.slice(0,2)){
  const reason=['empty','timeout','http_401','http_403','http_429','unavailable'].includes(e?.reason)?e.reason:'unknown';
  console.log('KR_HISTORY_TARGETED_REASON',allowed.has(e?.day)?e.day:'unknown',reason);
 }
}
// Isolated KR daily history storage. No portfolio or order writes.
const krHistoryPositive=n=>typeof n==='number'&&Number.isFinite(n)&&n>0;
function validateKRBar(row,expected){
 if(!row||typeof expected!=='string'||!/^\d{8}$/.test(expected)||typeof row.date!=='string'||!/^\d{8}$/.test(row.date)||row.date>expected)return null;
 const limitISO=expected.slice(0,4)+'-'+expected.slice(4,6)+'-'+expected.slice(6,8);
 const limit=new Date(limitISO+'T00:00:00Z');
 if(!Number.isFinite(+limit)||limit.toISOString().slice(0,10)!==limitISO)return null;
 const iso=row.date.slice(0,4)+'-'+row.date.slice(4,6)+'-'+row.date.slice(6,8);
 const d=new Date(iso+'T00:00:00Z');
 if(!Number.isFinite(d.getTime())||d.toISOString().slice(0,10)!==iso||[0,6].includes(d.getUTCDay()))return null;
 if(typeof row.code!=='string'||!/^[0-9A-Z]{6}$/.test(row.code)||![row.open,row.high,row.low,row.close].every(krHistoryPositive)||row.high<Math.max(row.open,row.close)||row.low>Math.min(row.open,row.close)||row.low>row.high||!Number.isSafeInteger(row.volume)||row.volume<0)return null;
 return {symbol:row.code,date:row.date,open:row.open,high:row.high,low:row.low,close:row.close,volume:row.volume};
}
async function storeKRHistory(db,rows,expected){
 if(!Array.isArray(rows)||rows.length>2000)throw new TypeError('Invalid history batch');
 const unique=new Map(),conflicts=new Set();
 for(const row of rows){const b=validateKRBar(row,expected);if(!b)continue;const k=b.symbol+':'+b.date;if(unique.has(k)&&JSON.stringify(unique.get(k))!==JSON.stringify(b))conflicts.add(k);else unique.set(k,b);}
 for(const k of conflicts)unique.delete(k);
 await db.prepare('CREATE TABLE IF NOT EXISTS kr_daily_history_v17 (symbol TEXT NOT NULL, trade_date TEXT NOT NULL, open REAL NOT NULL, high REAL NOT NULL, low REAL NOT NULL, close REAL NOT NULL, volume INTEGER NOT NULL, PRIMARY KEY(symbol,trade_date))').run();
 const bars=[...unique.values()];
 let inserted=0,knownChanges=true;
 for(let i=0;i<bars.length;i+=50){
  const chunk=bars.slice(i,i+50);
  const result=await db.batch(chunk.map(b=>db.prepare('INSERT INTO kr_daily_history_v17(symbol,trade_date,open,high,low,close,volume) VALUES(?,?,?,?,?,?,?) ON CONFLICT(symbol,trade_date) DO NOTHING').bind(b.symbol,b.date,b.open,b.high,b.low,b.close,b.volume)));
  // Count only actual database changes; accepted also includes already saved rows.
  if(!Array.isArray(result)||result.length!==chunk.length||result.some(r=>![0,1].includes(r?.meta?.changes)))knownChanges=false;
  else inserted+=result.reduce((n,r)=>n+r.meta.changes,0);
 }
 return {accepted:bars.length,conflicts:conflicts.size,inserted:knownChanges?inserted:null,alreadyStored:knownChanges?bars.length-inserted:null};
}

/* Private portfolio synchronization and authenticated, read-only quote forwarding.
 * Only private latest valuation prices are kept in a separate D1 table; never provider credentials. */
const ORIGIN='https://pdk7101.github.io';
const KEYS=['isa-private-positions-v1','isa-private-toss-domestic-holdings-v1','isa-us-holdings-v1','isa-user-portfolio-snapshot-v1','isa-private-toss-domestic-snapshot-v1','isa-us-distributions-krw-v1','isa-kr-distribution-ledger-v1','isa-kr-distribution-baselines-v1','isa-account-dividend-totals-v1','isa-account-totals-v1','isa-account-calculation-mode-v1','isa-rules','isa-us-signal-limits-v1','isa-sol-distributions-v1','isa-sol-dist-edit-v1','isa-unattended-order-plan-v1','isa-unattended-order-status-v1','isa-cony-autobuy-plan-v1'];
const LIMIT=800000;
function response(status,data){return new Response(JSON.stringify(data),{status,headers:{'Content-Type':'application/json','Cache-Control':'no-store','Access-Control-Allow-Origin':ORIGIN,'Access-Control-Allow-Methods':'GET, PUT, OPTIONS','Access-Control-Allow-Headers':'Authorization, Content-Type','Vary':'Origin','X-Content-Type-Options':'nosniff'}});}
async function authorized(request,env){
 const secret=env.PORTFOLIO_SYNC_TOKEN,header=request.headers.get('Authorization')||'';
 if(typeof secret!=='string'||secret.length<32||!header.startsWith('Bearer '))return false;
 const enc=new TextEncoder(),a=await crypto.subtle.digest('SHA-256',enc.encode(header.slice(7))),b=await crypto.subtle.digest('SHA-256',enc.encode(secret));
 let diff=0;for(let i=0;i<32;i++)diff|=new Uint8Array(a)[i]^new Uint8Array(b)[i];return diff===0;
}
function validData(data){
 if(!data||typeof data!=='object'||Array.isArray(data)||Object.keys(data).length!==KEYS.length)return false;
 return KEYS.every(k=>Object.hasOwn(data,k)&&(data[k]===null||typeof data[k]==='string'&&(()=>{try{const x=JSON.parse(data[k]);return x!==null&&typeof x==='object'}catch(_){return false}})()));
}
function quoteConfig(env,kind){
 const raw=kind==='krx'?env.KRX_QUOTE_URL:env.US_QUOTE_URL;
 const token=kind==='krx'?env.KRX_QUOTE_TOKEN:env.US_QUOTE_TOKEN;
 try{
  const u=new URL(String(raw||''));
  // Only this owner's Cloudflare account; no arbitrary URLs or redirects.
  if(u.protocol!=='https:'||!/^[-a-z0-9]+\.pdk7101\.workers\.dev$/.test(u.hostname)||
   u.username||u.password||u.port||u.pathname!=='/'||u.search||u.hash||
   u.hostname==='jungho-portfolio-sync.pdk7101.workers.dev'||
   typeof token!=='string'||token.length<20)return null;
  return {url:u.origin,token,service:kind==='krx'?env.KRX_SERVICE:env.US_SERVICE};
 }catch(_){return null;}
}
// Server-only dynamic collection; no browser token or portfolio mutation.
async function fetchDynamicKR(env,plan){
 if(env.KR_DYNAMIC_SCHEDULED_AUTHORIZED!=='true')throw Error('dynamic_disabled');
 const cfg=quoteConfig(env,'krx');
 if(!cfg?.service?.fetch)throw Error('krx_service_required');
 if(!Array.isArray(plan?.instruments)||plan.instruments.length<1||plan.instruments.length>100)throw Error('invalid_plan');
 const res=await cfg.service.fetch(new Request(cfg.url+'/api/krx-dynamic-close',{method:'POST',redirect:'manual',headers:{Origin:ORIGIN,Authorization:'Bearer '+cfg.token,'Content-Type':'application/json',Accept:'application/json'},body:JSON.stringify(plan)}));
 if(!res.ok)throw Error('dynamic_http_'+res.status);
 const p=await res.json();
 if(p?.schema!=='krx-dynamic-close-v17'||p.realTime!==false||!date8(p.asOfCandidate)||!p.byId)throw Error('dynamic_response_unconfirmed');
 return p;
}
// Separate cache: only validated requested instruments, monotonic source dates.
async function storeDynamicKR(env,plan,p,now=Date.now()){
 if(!env.DB||p?.schema!=='krx-dynamic-close-v17'||p.realTime!==false||!date8(p.asOfCandidate))throw Error('dynamic_cache_unconfirmed');
 const rows=[];
 for(const i of plan.instruments){
  const id='KR:'+i.venue+':'+i.symbol,q=p.byId?.[id];
  if(q?.id!==id||q.symbol!==i.symbol||q.venue!==i.venue||q.currency!=='KRW'||q.source!=='KRX 공식 일별매매정보'||!date8(q.date)||q.date>p.asOfCandidate||typeof q.close!=='number'||!Number.isFinite(q.close)||q.close<=0)continue;
  const day=Date.parse(q.date.slice(0,4)+'-'+q.date.slice(4,6)+'-'+q.date.slice(6,8)+'T00:00:00+09:00');
  if(!Number.isFinite(day)||day>now||now-day>14*86400000)continue;
  rows.push({id,date:q.date,close:q.close});
 }
 await env.DB.prepare('CREATE TABLE IF NOT EXISTS kr_dynamic_close_v17 (id TEXT PRIMARY KEY, trade_date TEXT NOT NULL, close REAL NOT NULL, updated_at TEXT NOT NULL)').run();
 for(const q of rows)await env.DB.prepare('INSERT INTO kr_dynamic_close_v17(id,trade_date,close,updated_at) VALUES(?,?,?,?) ON CONFLICT(id) DO UPDATE SET trade_date=excluded.trade_date,close=excluded.close,updated_at=excluded.updated_at WHERE kr_dynamic_close_v17.trade_date<=excluded.trade_date').bind(q.id,q.date,q.close,new Date(now).toISOString()).run();
 return {requested:plan.instruments.length,validated:rows.length,candidateMatched:rows.filter(q=>q.date===p.asOfCandidate).length};
}
function krScheduledPlan(payload){
 if(payload?.schema!=='watchlist-v17'||!payload.catalog||!payload.holdings||Object.keys(payload.catalog).length>100||Object.keys(payload.holdings).length>300)throw Error('registry_unconfirmed');
 const seen=new Map();
 for(const [id,h] of Object.entries(payload.holdings)){
  if(h.archived===true)continue;
  const i=payload.catalog[h.instrumentId];
  if(!i||h.archived!==false)throw Error('holding_unconfirmed');
  if(i.market!=='KR')continue;
  if(!['KRX-ETF','KOSPI','KOSDAQ'].includes(i.venue)||!/^[0-9A-Z]{6}$/.test(i.symbol)||h.instrumentId!=='KR:'+i.venue+':'+i.symbol||!['kiwoom-isa','toss-kr'].some(a=>id===a+'|'+h.instrumentId))throw Error('kr_identity_unconfirmed');
  seen.set(h.instrumentId,{venue:i.venue,symbol:i.symbol});
 }
 return {instruments:[...seen.values()]};
}

function unifiedKRPlan(plan){
 const seen=new Map(plan.instruments.map(i=>[i.venue+':'+i.symbol,i]));
 for(const [id,symbol] of Object.entries(KR_CODES)){
  const venue=id==='hongah'?'KOSPI':id==='sensor'?'KOSDAQ':'KRX-ETF';
  seen.set(venue+':'+symbol,{venue,symbol});
 }
 if(seen.size>100)throw Error('unified_plan_limit');
 return {instruments:[...seen.values()]};
}
function unifiedKRHistory(p){
 if(!Array.isArray(p.historyRows))throw Error('unified_upstream_version_required');
 // Keep prior-day OHLCV already returned by the same official request. Valuation
 // and latest-date checks remain restricted to the actual candidate date.
 const rows=p.historyRows.filter(q=>q&&q.date<=p.asOfCandidate&&Object.hasOwn(KR_CODES,q.id)&&KR_CODES[q.id]===q.code&&validateKRBar(q,p.asOfCandidate));
 const extraQuotes=[];
 for(const [id,code] of Object.entries(KR_CODES)){
  const venue=id==='hongah'?'KOSPI':id==='sensor'?'KOSDAQ':'KRX-ETF';
  const key='KR:'+venue+':'+code,q=p.byId?.[key];
  if(q?.id===key&&q.symbol===code&&q.venue===venue&&q.currency==='KRW'&&q.source==='KRX 공식 일별매매정보'&&q.date===p.asOfCandidate&&validPositive(q.close))extraQuotes.push({id,code,date:q.date,close:q.close});
 }
 return {ok:true,page:0,latestExpected:p.asOfCandidate,rows,extraQuotes,errors:p.errors,historyRepair:p.historyRepair};
}
function quoteCapabilities(env){return {krx:!!quoteConfig(env,'krx'),us:!!quoteConfig(env,'us')};}
// Explicitly enabled owner-only write relay. Existing /quote routes stay read-only.
const OWNER_WRITE_PATHS={'/owner/registry':'/watchlist','/owner/positions':'/position-records'};
function ownerWriteConfig(env){
 if(env.V17_OWNER_WRITE_ENABLED!=='true')return null;
 const cfg=quoteConfig(env,'us'),registry=env.V17_REGISTRY_WRITE_TOKEN,position=env.V17_POSITION_WRITE_TOKEN;
 if(cfg?.url!=='https://jungho-v17.pdk7101.workers.dev'||!cfg.service?.fetch)return null;
 const valid=s=>typeof s==='string'&&s.length>=32&&s!==cfg.token&&s!==env.PORTFOLIO_SYNC_TOKEN&&s!==env.V17_PREVIEW_READ_TOKEN&&s!==env.KRX_QUOTE_TOKEN;
 if(!valid(registry)||!valid(position)||registry===position)return null;
 return {cfg,registry,position};
}
function ownerResponse(status,data){
 const res=response(status,data);res.headers.set('Access-Control-Allow-Methods','GET, POST, OPTIONS');return res;
}
async function ownerWrite(request,env,path){
 if(new URL(request.url).search)return ownerResponse(400,{error:'query'});
 if(path==='/owner/capabilities'){
  if(request.method!=='GET')return ownerResponse(405,{error:'method'});
  return ownerResponse(200,{schema:'v17-owner-write-capability',enabled:!!ownerWriteConfig(env)});
 }
 if(request.method!=='POST')return ownerResponse(405,{error:'method'});
 const config=ownerWriteConfig(env);if(!config)return ownerResponse(503,{error:'owner_write_disabled'});
 if(!/^application\/json(?:\s*;\s*charset=utf-8)?$/i.test(request.headers.get('Content-Type')||''))return ownerResponse(415,{error:'content_type'});
 const max=4096;
 if(Number(request.headers.get('Content-Length')||0)>max)return ownerResponse(413,{error:'size'});
 try{
  if(!request.body)return ownerResponse(400,{error:'invalid_body'});
  const reader=request.body.getReader(),decoder=new TextDecoder('utf-8',{fatal:true,ignoreBOM:false});let size=0,raw='';
  while(true){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>max){await reader.cancel();return ownerResponse(413,{error:'size'});}raw+=decoder.decode(value,{stream:true});}
  raw+=decoder.decode();
  let body;try{body=JSON.parse(raw);}catch(_){return ownerResponse(400,{error:'invalid_body'});}
  if(!body||typeof body!=='object'||Array.isArray(body))return ownerResponse(400,{error:'invalid_body'});
  // Final instrument, holding identity, input and revision validation remain with the existing US worker.
  const token=path==='/owner/registry'?config.registry:config.position;
  const upstream=await config.cfg.service.fetch(new Request(config.cfg.url+OWNER_WRITE_PATHS[path],{method:'POST',redirect:'manual',headers:{Origin:ORIGIN,Authorization:'Bearer '+token,'Content-Type':'application/json',Accept:'application/json'},body:JSON.stringify(body)}));
  if(!upstream.ok)return ownerResponse([400,409,429].includes(upstream.status)?upstream.status:502,{error:upstream.status===409?'conflict':upstream.status===400?'invalid_input':'owner_write_failed'});
  const result=await upstream.json();
  return ownerResponse(200,result);
 }catch(_){return ownerResponse(502,{error:'owner_write_failed'});}
}
async function forwardQuote(request,env,kind,{latestOnly=false}={}){
 if(request.method!=='GET')return response(405,{error:'method'});
 const cfg=quoteConfig(env,kind);
 if(!cfg)return response(503,{error:'공통 시세 설정 필요'});
 const incoming=new URL(request.url);
 let path='/quotes';
 if(kind==='watchlist'||kind==='daily'||kind==='positions'){
  if(incoming.search||cfg.url!=='https://jungho-v17.pdk7101.workers.dev'||!cfg.service?.fetch)return response(503,{error:'v17_read_connection_required'});
  path=kind==='watchlist'?'/watchlist':kind==='positions'?'/position-records':'/daily';
  if(kind==='positions'){
   const secret=env.V17_POSITION_READ_TOKEN;
   if(typeof secret!=='string'||secret.length<32||secret===cfg.token||secret===env.PORTFOLIO_SYNC_TOKEN)return response(503,{error:'position_read_not_configured'});
   cfg.token=secret;
  }
 }
 if(kind==='krx'){
  const page=incoming.searchParams.get('page');
  if(!/^[0-4]$/.test(page||''))return response(400,{error:'page'});
  path='/api/krx-history?page='+page;
  if(latestOnly&&page==='0')path+='&latestOnly=1';
 }
 try{
  const options={method:'GET',redirect:'manual',
   headers:{Origin:ORIGIN,Authorization:'Bearer '+cfg.token,Accept:'application/json'}};
  // Same-account workers.dev HTTP calls can fail (Cloudflare 1042).
  // Prefer explicit service bindings, retain legacy HTTP path for migration.
  const upstream=cfg.service?.fetch?
   await cfg.service.fetch(new Request(cfg.url+path,options)):
   await fetch(cfg.url+path,options);
  if(!upstream.ok)return response(upstream.status===401?401:upstream.status===429?429:502,{
   error:upstream.status===401?'시세 원본 접근 토큰 확인 필요':
    upstream.status===429?'시세 API 호출 한도 확인 필요':
    '공통 시세 원본 연결 실패 · '+(cfg.service?.fetch?'서비스 바인딩':'직접 HTTP')+' · HTTP '+upstream.status});
  const data=await upstream.json();
  return response(200,data);
 }catch(_){return response(502,{error:'공통 시세 조회 실패 · '+(cfg.service?.fetch?'서비스 바인딩':'직접 HTTP')});}
}
// Owner-only valuation snapshot. Identical prices and FX for both devices,
// with an independent cache table; no holdings, credentials or orders here.
const KR_CODES={reit:'329200',sol:'0167B0',robot:'469070',space:'0131V0',sofr:'455030',tr:'278530',biotech:'0229F0',media:'228810',hongah:'003280',sensor:'321370'};
const US_CODES={schd:'SCHD',agnc:'AGNC',spym:'SPYM',cony:'CONY',spacex:'SPCX'};
const validPositive=n=>typeof n==='number'&&Number.isFinite(n)&&n>0;
const date8=s=>typeof s==='string'&&/^\d{8}$/.test(s);
const isoDay=s=>s.slice(0,4)+'-'+s.slice(4,6)+'-'+s.slice(6,8);
const within=(stamp,age,now=Date.now())=>Number.isFinite(Date.parse(stamp))&&Date.parse(stamp)<=now+60000&&now-Date.parse(stamp)<=age;
function krValuation(body,previous,now){
 const out={...previous};
 if(body?.ok!==true||body.page!==0||!date8(body.latestExpected))return out;
 for(const q of [...(Array.isArray(body.rows)?body.rows:[]),...(Array.isArray(body.extraQuotes)?body.extraQuotes:[])]){
  if(!q||!Object.hasOwn(KR_CODES,q.id)||KR_CODES[q.id]!==q.code||!date8(q.date)||
    q.date>body.latestExpected||!within(isoDay(q.date),14*86400000,now)||!validPositive(q.close))continue;
  const date=isoDay(q.date);
  if(!out[q.id]||out[q.id].date<=date)out[q.id]={amount:q.close,date,source:'KRX 공식 확정 종가'};
 }
 return out;
}
function usValuation(body,previous,now){
 const out={...previous};const fx=body?.fx;
 if(body?.market!=='US'||body.currency!=='USD'||fx?.ok!==true||
   !validPositive(fx.usdKrw)||fx.usdKrw<700||fx.usdKrw>3000||
   !within(fx.observedAt,8*86400000,now))return out;
 // Never regress FX across partial deployments. Retain a prior dollar close
 // when a ticker is missing; recompute all retained quotes at one common FX.
 const prev=Object.values(previous||{}).find(q=>q?.fxAt);
 if(prev&&Date.parse(prev.fxAt)>Date.parse(fx.observedAt))return out;
 for(const q of [...(Array.isArray(body.items)?body.items:[]),body.extraQuotes?.spacex]){
  if(!q||q.ok!==true||!Object.hasOwn(US_CODES,q.id)||q.ticker!==US_CODES[q.id]||
    !date8(q.date)||!within(isoDay(q.date),10*86400000,now)||!validPositive(q.close)||
    (q.id==='spacex'&&q.date<'20260612'))continue;
  const date=isoDay(q.date);
  if(!out[q.id]||out[q.id].date<=date)out[q.id]={usd:q.close,date};
 }
 for(const q of Object.values(out))if(validPositive(q.usd)){
  q.amount=q.usd*fx.usdKrw;q.fxRate=fx.usdKrw;q.fxAt=fx.observedAt;
  q.source='미국 확정 일봉 × 공통 참고환율';
 }
 return out;
}
function withRecentTrades(body,base,now){
 const out=Object.fromEntries(Object.entries(base||{}).map(([id,q])=>[id,{...q}]));
 for(const [id,q] of Object.entries(out)){
  delete q.liveAmount;delete q.liveAt;
  const trade=body?.quotes?.[id];
  if(!String(body?.source||'').includes('Finnhub')||!within(body.fetchedAt,5*60000,now)||
   trade?.symbol!==US_CODES[id]||!validPositive(trade.usd)||!within(trade.tradeAt,45*60000,now)||
   !validPositive(q.fxRate))continue;
  const p=Object.fromEntries(new Intl.DateTimeFormat('en-CA',{timeZone:'America/New_York',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date(trade.tradeAt)).map(x=>[x.type,x.value]));
  if(p.year+'-'+p.month+'-'+p.day<=q.date)continue;
  q.liveAmount=trade.usd*q.fxRate;q.liveAt=trade.tradeAt;
 }
 return out;
}
async function sharedValuation(request,env){
 if(request.method!=='GET')return response(405,{error:'method'});
 try{
  await env.DB.prepare('CREATE TABLE IF NOT EXISTS market_valuation (id TEXT PRIMARY KEY, slot INTEGER NOT NULL, payload TEXT NOT NULL, updated_at TEXT NOT NULL)').run();
  const load=async id=>env.DB.prepare('SELECT slot,payload,updated_at FROM market_valuation WHERE id=?').bind(id).first();
  const read=row=>{try{return JSON.parse(row?.payload||'{}')}catch(_){return {}}};
  const now=Date.now();
  async function update(id,interval,get){
   const slot=Math.floor(now/interval),old=await load(id),before=read(old);
   if(old&&old.slot>=slot)return {data:before,checkedAt:old.updated_at};
   let data=before;
   try{data=await get(before)}catch(_){}
   const stamp=new Date(now).toISOString();
   // First completed refresh in the interval wins; every reader returns the DB winner.
   await env.DB.prepare('INSERT INTO market_valuation(id,slot,payload,updated_at) VALUES(?,?,?,?) ON CONFLICT(id) DO UPDATE SET slot=excluded.slot,payload=excluded.payload,updated_at=excluded.updated_at WHERE market_valuation.slot<excluded.slot').bind(id,slot,JSON.stringify(data),stamp).run();
   const final=await load(id);return {data:read(final),checkedAt:final?.updated_at||null};
  }
  const [kr,us]=await Promise.all([
   update('kr',30*60000,async before=>{
    const u=new URL(request.url);u.pathname='/quote/krx';u.search='?page=0';
    const r=await forwardQuote(new Request(u.toString(),{method:'GET'}),env,'krx');
    return r.ok?krValuation(await r.json(),before,now):before;
   }),
   update('us',5*60000,async before=>{
    let base=before,live=null;
    try{
     const r=await fetch(ORIGIN+'/Jungho/us-quotes.json',{redirect:'manual',headers:{Accept:'application/json'},cache:'no-store'});
     if(r.ok)base=usValuation(await r.json(),before,now);
    }catch(_){}
    try{
     const u=new URL(request.url);u.pathname='/quote/us';u.search='';
     const r=await forwardQuote(new Request(u.toString(),{method:'GET'}),env,'us');
     if(r.ok)live=await r.json();
    }catch(_){}
    return withRecentTrades(live,base,now);
   })
  ]);
  // Old quotes remain dated and are never passed off as today's prices.
  return response(200,{version:1,kr:kr.data,us:us.data,krCheckedAt:kr.checkedAt,usCheckedAt:us.checkedAt});
 }catch(_){return response(503,{error:'공통 평가가격 조회 실패'});}
}
async function readKRCache(path,request,env,reply){
 if(path==='/quote/kr-history'){
  if(request.method!=='GET'||new URL(request.url).search)return reply(405,{error:'method'});
  if(env.KR_HISTORY_SCHEDULED_AUTHORIZED!=='true')return reply(503,{error:'history_disabled'});
  try{
   const bySymbol={};
   for(const symbol of ['329200','0167B0','469070','0131V0','455030','278530']){
    const result=await env.DB.prepare('SELECT trade_date AS date,open,high,low,close,volume FROM kr_daily_history_v17 WHERE symbol=? ORDER BY trade_date DESC LIMIT 60').bind(symbol).all();
    bySymbol[symbol]=(result.results||[]).map(q=>({...q,code:symbol})).reverse();
   }
   return reply(200,{schema:'kr-history-cache-v17',cachedOnly:true,calendarConfirmed:false,bySymbol});
  }catch(_){return reply(503,{error:'history_cache_unavailable'});}
 }
 if(path==='/quote/kr-dynamic'){
  if(request.method!=='GET'||new URL(request.url).search)return reply(405,{error:'method'});
  if(env.KR_DYNAMIC_SCHEDULED_AUTHORIZED!=='true')return reply(503,{error:'dynamic_disabled'});
  try{
   const result=await env.DB.prepare('SELECT id,trade_date,close FROM kr_dynamic_close_v17 ORDER BY id LIMIT 100').all();
   const byId={};
   for(const q of result.results||[])if(/^KR:(KRX-ETF|KOSPI|KOSDAQ):[0-9A-Z]{6}$/.test(q.id)&&date8(q.trade_date)&&validPositive(q.close))byId[q.id]={id:q.id,date:q.trade_date,close:q.close,currency:'KRW',source:'KRX 공식 일별매매정보'};
   return reply(200,{schema:'kr-dynamic-cache-v17',cachedOnly:true,byId});
  }catch(_){return reply(503,{error:'dynamic_cache_unavailable'});}
 }
}
// Standalone Worker deployment: mirror the existing US calendar and bar validators.
// Parity is checked against scripts/us-close-calendar.mjs and us-close-retention.mjs.
const scheduledUSCalendar=(()=>{
// NYSE 2026–2028 schedule: https://www.nyse.com/trade/hours-calendars
const HOLIDAYS=new Set('20260101 20260119 20260216 20260403 20260525 20260619 20260703 20260907 20261126 20261225 20270101 20270118 20270215 20270326 20270531 20270618 20270705 20270906 20271125 20271224 20280117 20280221 20280414 20280529 20280619 20280704 20280904 20281123 20281225'.split(' '));
const EARLY=new Set('20261127 20261224 20271126 20280703 20281124'.split(' '));
const ET=new Intl.DateTimeFormat('en-CA',{timeZone:'America/New_York',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
const parts=d=>Object.fromEntries(ET.formatToParts(d).map(x=>[x.type,x.value]));
const key=d=>d.toISOString().slice(0,10).replaceAll('-','');
const known=s=>['2026','2027','2028'].includes(s.slice(0,4));
function tradingDate(s){
 if(typeof s!=='string'||!/^\d{8}$/.test(s)||!known(s))return false;
 const d=new Date(s.slice(0,4)+'-'+s.slice(4,6)+'-'+s.slice(6,8)+'T00:00:00Z');
 return Number.isFinite(d.getTime())&&key(d)===s&&![0,6].includes(d.getUTCDay())&&!HOLIDAYS.has(s);
}
function closeContext(now=new Date()){
 const p=parts(now),today=p.year+p.month+p.day;
 const minute=Number(p.hour)*60+Number(p.minute),close=EARLY.has(today)?780:960;
 if(!known(today))return {today,expected:null,calendarKnown:false};
 const day=new Date(p.year+'-'+p.month+'-'+p.day+'T00:00:00Z');
 // Require 30 min after regular close before accepting that day's daily bar.
 if(!tradingDate(today)||minute<close+30)day.setUTCDate(day.getUTCDate()-1);
 for(let i=0;i<10;i++,day.setUTCDate(day.getUTCDate()-1)){
  const date=key(day);
  if(!known(date))break;
  if(tradingDate(date))return {today,expected:date,calendarKnown:true,closeMinute:close};
 }
 return {today,expected:null,calendarKnown:false};
}
const pos=x=>typeof x==='number'&&Number.isFinite(x)&&x>0;
const dateMs=s=>Date.parse(s.slice(0,4)+'-'+s.slice(4,6)+'-'+s.slice(6)+'T00:00:00Z');
function consecutiveBars(bars){
 if(!Array.isArray(bars)||bars.length!==40)return false;
 for(let i=0;i<bars.length;i++){
  const x=bars[i];
  if(!tradingDate(x?.date)||![x.open,x.high,x.low,x.close].every(pos)||x.high<Math.max(x.open,x.close)||x.low>Math.min(x.open,x.close))return false;
  if(i){
   const prev=dateMs(bars[i-1].date),next=dateMs(x.date);
   if(next<=prev||next-prev>10*86400000)return false;
   for(let t=prev+86400000;t<next;t+=86400000)if(tradingDate(new Date(t).toISOString().slice(0,10).replaceAll('-','')))return false;
  }
 }
 return true;
}
return {closeContext,tradingDate,consecutiveBars};
})();
// Optional US-only morning cache refresh reuses existing cron slots.
// Reads published completed bars only; never invokes KRX or a broker service.
async function scheduledUSValuation(env,now=Date.now()){
 const r=await fetch(ORIGIN+'/Jungho/us-quotes.json',{redirect:'error',headers:{Accept:'application/json'},cache:'no-store',signal:AbortSignal.timeout(10000)});
 if(!r.ok)throw Error('published_http');
 const body=await r.json();
 const expected=scheduledUSCalendar.closeContext(new Date(now)).expected;
 if(!expected||body?.market!=='US'||body.currency!=='USD'||body.isRealtime!==false||!Array.isArray(body.items))throw Error('published_schema');
 // Production Pages still emits the legacy schema. Independently validate its publication
 // time against the same completed-session calendar; never infer freshness from HTTP 200.
 const legacy=!Object.hasOwn(body,'calendarKnown')&&!Object.hasOwn(body,'expectedDate');
 const publishedAt=Date.parse(body.fetchedAt);
 if(!Number.isFinite(publishedAt)||publishedAt>now||now-publishedAt>3*86400000||scheduledUSCalendar.closeContext(new Date(publishedAt)).expected!==expected)throw Error('published_date');
 if(!legacy&&(body.calendarKnown!==true||body.expectedDate!==expected))throw Error('published_schema');
 const currentItem=q=>legacy?!Object.hasOwn(q,'expectedDate')&&!Object.hasOwn(q,'closeStatus'):q.expectedDate===expected&&q.closeStatus==='current';
 const fx=body.fx,fxAt=Date.parse(fx?.observedAt);
 if(fx?.ok!==true||!validPositive(fx.usdKrw)||fx.usdKrw<700||fx.usdKrw>3000||!Number.isFinite(fxAt)||fxAt>now||now-fxAt>3*86400000)throw Error('published_fx');
 const eligible=[...body.items,body.extraQuotes?.spacex].filter(q=>q?.ok===true&&Object.hasOwn(US_CODES,q.id)&&US_CODES[q.id]===q.ticker&&q.currency==='USD'&&q.date===expected&&currentItem(q)&&scheduledUSCalendar.consecutiveBars(q.bars)&&q.bars.at(-1)?.date===q.date&&q.bars.at(-1)?.close===q.close&&(q.id!=='spacex'||q.bars.every(b=>b.date>='20260612')));
 const candidates=eligible.filter(q=>eligible.filter(x=>x.id===q.id).length===1);
 if(!candidates.length)throw Error('published_empty');
 await env.DB.prepare('CREATE TABLE IF NOT EXISTS market_valuation (id TEXT PRIMARY KEY, slot INTEGER NOT NULL, payload TEXT NOT NULL, updated_at TEXT NOT NULL)').run();
 const slot=Math.floor(now/(5*60000));
 const old=await env.DB.prepare('SELECT slot,payload FROM market_valuation WHERE id=?').bind('us').first();
 if(old&&old.slot>=slot)return;
 const before=JSON.parse(old?.payload||'{}');
 const data=usValuation({...body,items:candidates,extraQuotes:{}},JSON.parse(JSON.stringify(before)),now);
 if(JSON.stringify(data)===JSON.stringify(before))return;
 await env.DB.prepare('INSERT INTO market_valuation(id,slot,payload,updated_at) VALUES(?,?,?,?) ON CONFLICT(id) DO UPDATE SET slot=excluded.slot,payload=excluded.payload,updated_at=excluded.updated_at WHERE market_valuation.slot<excluded.slot').bind('us',slot,JSON.stringify(data),new Date(now).toISOString()).run();
 console.log('US_VALUATION_SCHEDULED',Object.keys(data).length);
}
// Explicit opt-in: scheduled refresh uses only market valuation storage.
// Log only fixed categories, never arbitrary provider errors, credentials or payloads.
function usValuationFailureCode(err){
 const allowed=['published_http','published_schema','published_date','published_fx','published_empty'];
 if(allowed.includes(err?.message))return err.message;
 if(err?.name==='TimeoutError'||err?.name==='AbortError')return 'timeout';
 return 'network_or_storage';
}
// Reuse the already collected private /daily cache, never call the paid-data
// provider here. Public path remains unchanged; separate opt-in for fallback.
function privateUSItems(body,expected,before){
 if(!expected||body?.schema!=='us-private-daily-v17'||body.cachedOnly!==true||body.expectedDate!==expected||
    !body.bySymbol||typeof body.bySymbol!=='object'||Array.isArray(body.bySymbol))return [];
 const out=[];
 for(const [id,ticker] of Object.entries(US_CODES)){
  const q=body.bySymbol[ticker];
  if(q?.symbol!==ticker||q.currency!=='USD'||q.date!==expected||q.expectedDate!==expected||q.status!=='ready'||q.barCount!==40||
     !validPositive(q.close)||!scheduledUSCalendar.consecutiveBars(q.bars)||q.bars.at(-1)?.date!==expected||
     Math.abs(q.bars.at(-1).close-q.close)>0.000001||
     (ticker==='SPCX'&&q.bars.some(b=>b.date<'20260612')))continue;
  const raw=q.analysisVersion===2&&q.source==='Alpaca SIP raw daily'&&q.bars.at(-1).close===q.close;
  const paired=q.analysisVersion===3&&q.source==='Alpaca SIP split daily'&&q.valuationSource==='Alpaca SIP raw daily';
  if(!raw&&!paired)continue;
  // Do not overwrite an already validated same-date dollar close in conflict.
  if(before[id]?.date===isoDay(expected)&&validPositive(before[id].usd)&&Math.abs(before[id].usd-q.close)>0.000001)continue;
  out.push({id,ticker,date:q.date,close:q.close,ok:true,currency:'USD'});
 }
 return out;
}
function privateUSFx(before,now){
 const rates=Object.values(before||{}).filter(q=>q&&validPositive(q.fxRate)&&q.fxRate>=700&&q.fxRate<=3000&&
   Number.isFinite(Date.parse(q.fxAt))&&Date.parse(q.fxAt)<=now&&now-Date.parse(q.fxAt)<=3*86400000);
 if(!rates.length)return null;
 rates.sort((a,b)=>Date.parse(b.fxAt)-Date.parse(a.fxAt));
 const newest=rates[0];
 if(rates.some(q=>Date.parse(q.fxAt)===Date.parse(newest.fxAt)&&q.fxRate!==newest.fxRate))return null;
 return {ok:true,usdKrw:newest.fxRate,observedAt:newest.fxAt};
}
async function scheduledUSPrivateFallback(env,now){
 const expected=scheduledUSCalendar.closeContext(new Date(now)).expected;
 const cfg=quoteConfig(env,'daily');
 if(!expected||cfg?.url!=='https://jungho-v17.pdk7101.workers.dev'||!cfg.service?.fetch)return false;
 const old=await env.DB.prepare('SELECT slot,payload FROM market_valuation WHERE id=?').bind('us').first();
 const slot=Math.floor(now/(5*60000));
 if(old&&old.slot>=slot)return false;
 const before=JSON.parse(old?.payload||'{}');
 // Use only a previously stored, dated common FX; never use a screen value.
 const fx=privateUSFx(before,now);
 if(!fx){console.log('US_PRIVATE_VALUATION_UNAVAILABLE','fx',expected);return false;}
 const res=await forwardQuote(new Request(ORIGIN+'/quote/daily'),env,'daily');
 if(!res.ok){console.log('US_PRIVATE_VALUATION_UNAVAILABLE','cache_http',expected);return false;}
 const items=privateUSItems(await res.json(),expected,before);
 if(!items.length){console.log('US_PRIVATE_VALUATION_UNAVAILABLE','cache_validation',expected);return false;}
 const data=usValuation({market:'US',currency:'USD',fx,items},JSON.parse(JSON.stringify(before)),now);
 for(const q of items)if(data[q.id]?.date===isoDay(expected)&&data[q.id]?.usd===q.close&&data[q.id]?.fxAt===fx.observedAt)
  data[q.id].source='미국 Alpaca 원시 확정 일봉 × 공통 참고환율';
 if(JSON.stringify(data)===JSON.stringify(before))return false;
 await env.DB.prepare('INSERT INTO market_valuation(id,slot,payload,updated_at) VALUES(?,?,?,?) ON CONFLICT(id) DO UPDATE SET slot=excluded.slot,payload=excluded.payload,updated_at=excluded.updated_at WHERE market_valuation.slot<excluded.slot').bind('us',slot,JSON.stringify(data),new Date(now).toISOString()).run();
 console.log('US_PRIVATE_VALUATION_SCHEDULED',expected,items.length);
 return true;
}
async function scheduledUSWithFallback(env,now=Date.now()){
 try{await scheduledUSValuation(env,now);}
 catch(err){
  const reason=usValuationFailureCode(err);
  if(env.US_PRIVATE_DAILY_VALUATION_AUTHORIZED==='true'&&['published_http','published_schema','published_date','published_fx','published_empty','timeout'].includes(reason)){
   try{if(await scheduledUSPrivateFallback(env,now))return;}catch(_){console.log('US_PRIVATE_VALUATION_UNAVAILABLE','cache_or_storage',scheduledUSCalendar.closeContext(new Date(now)).expected||'unknown');}
  }
  throw err;
 }
}
function quotaWindow(now){
 if(!Number.isSafeInteger(now)||now<0||now>8640000000000000-86400000)return null;
 const start=Math.floor(now/86400000)*86400000;
 return {windowId:new Date(start).toISOString().slice(0,10),startAt:start,resetAt:start+86400000};
}
async function accountAnalytics({accountId='',token='',now=0,fetcher=fetch}={}){
 const unknown=reason=>({status:'UNKNOWN',reason,executionAuthorized:false});
 const window=quotaWindow(now);
 if(!window||typeof accountId!=='string'||!/^[a-f0-9]{32}$/i.test(accountId)||typeof token!=='string'||!token.trim()||now===window.startAt)return unknown('CONFIG_OR_WINDOW');
 const query='query Usage($account: String!, $start: Time!, $end: Time!) { viewer { accounts(filter: {accountTag: $account}) { d1AnalyticsAdaptiveGroups(limit: 1, filter: {datetime_geq: $start, datetime_lt: $end}) { sum { rowsRead rowsWritten } } } } }';
 try{
 const response=await fetcher('https://api.cloudflare.com/client/v4/graphql',{method:'POST',redirect:'error',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify({query,variables:{account:accountId,start:new Date(window.startAt).toISOString(),end:new Date(now).toISOString()}})});
 if(!response.ok)return unknown(response.status===401||response.status===403?'API_AUTH':response.status===429?'API_LIMIT':'API_HTTP');
 let body;try{body=await response.json()}catch{return unknown('API_JSON')}
 const accounts=body?.data?.viewer?.accounts;
 if(body?.errors?.length)return unknown('GRAPHQL_ERROR');
 if(!Array.isArray(accounts)||accounts.length!==1)return unknown('ACCOUNT_RESPONSE');
 const groups=accounts[0].d1AnalyticsAdaptiveGroups;
 if(!Array.isArray(groups)||groups.length!==1)return unknown('GROUP_RESPONSE');
 const {rowsRead,rowsWritten}=groups[0].sum??{};
 if(![rowsRead,rowsWritten].every(n=>Number.isFinite(n)&&n>=0&&n<=Number.MAX_SAFE_INTEGER))return unknown('METRIC_RESPONSE');
 return {status:'ANALYTICS_ESTIMATE',windowId:window.windowId,reads:Math.ceil(rowsRead),writes:Math.ceil(rowsWritten),queriedThrough:now,accountWide:true,verified:false,executionAuthorized:false};
 }catch{return unknown('NETWORK_OR_RUNTIME');}
}

const reasons=new Set(['CONFIG_OR_WINDOW','API_AUTH','API_LIMIT','API_HTTP','API_JSON','GRAPHQL_ERROR','ACCOUNT_RESPONSE','GROUP_RESPONSE','METRIC_RESPONSE','NETWORK_OR_RUNTIME']);
function diagnosticResponse(result){
 if(result?.status==='ANALYTICS_ESTIMATE'&&result.verified===false&&result.executionAuthorized===false&&[result.reads,result.writes,result.queriedThrough].every(n=>Number.isSafeInteger(n)&&n>=0)&&result.queriedThrough<=8640000000000000&&result.windowId===new Date(result.queriedThrough).toISOString().slice(0,10)){
 return {httpStatus:200,body:{status:'ANALYTICS_ESTIMATE',windowId:result.windowId,reads:result.reads,writes:result.writes,queriedThrough:result.queriedThrough,verified:false,executionAuthorized:false}};
 }
 return {httpStatus:503,body:{status:'UNKNOWN',reason:result?.status==='UNKNOWN'&&reasons.has(result.reason)?result.reason:'UNCLASSIFIED',executionAuthorized:false}};
}

async function readAccountUsage(env,now,fetcher=fetch){return accountAnalytics({accountId:env.CF_ANALYTICS_ACCOUNT_ID,token:env.CF_ANALYTICS_TOKEN,now,fetcher});}

async function analyticsDiagnostic(request,env,reader=readAccountUsage){
 if(env.CF_ANALYTICS_DIAGNOSTIC_ENABLED!=='true')return ownerResponse(404,{error:'path'});
 if(request.method!=='GET'||new URL(request.url).search)return ownerResponse(405,{error:'read_only'});
 if(!await authorized(request,env))return ownerResponse(401,{error:'authorization'});
 const result=await reader(env,Date.now());
 const diagnostic=diagnosticResponse(result);
 return ownerResponse(diagnostic.httpStatus,diagnostic.body);
}


const __default={async scheduled(event,env,ctx){
 if(!env.DB)return;
 const p=Object.fromEntries(new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Seoul',weekday:'short',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).formatToParts(new Date(event.scheduledTime)).map(x=>[x.type,x.value]));
 if(!((['07','18','20','22'].includes(p.hour)&&p.minute==='00')||(p.hour==='08'&&p.minute==='30')))return;
 // Friday US session ends on Saturday KST. Sunday has no new US close.
 if(p.weekday!=='Sun'&&env.US_VALUATION_SCHEDULED_AUTHORIZED==='true'&&['07','08'].includes(p.hour))ctx.waitUntil(scheduledUSWithFallback(env).catch(err=>console.log('US_VALUATION_SCHEDULED_ERROR',usValuationFailureCode(err),scheduledUSCalendar.closeContext(new Date()).expected||'unknown')));
 if(env.KR_SCHEDULED_AUTHORIZED!=='true'||!quoteConfig(env,'krx'))return;
 if(['Sat','Sun'].includes(p.weekday)){
  // Reuse existing cron slots, no new weekend live-market collection.
  // The exact-date repair checks D1 inventory before any provider call.
  if(env.KR_HISTORY_SCHEDULED_AUTHORIZED==='true'&&env.KR_HISTORY_BACKFILL_AUTHORIZED==='true'&&env.KR_DYNAMIC_SCHEDULED_AUTHORIZED==='true'&&env.KR_UNIFIED_SCHEDULED_AUTHORIZED==='true'){
   const repair=weekendKRRepairSession(event.scheduledTime);
   if(repair)ctx.waitUntil(targetedKRHistory(env,repair.expected,repair.sessions).catch(()=>console.log('KR_HISTORY_WEEKEND_ERROR',repair.expected)));
  }
  return;
 }
 const unified=env.KR_UNIFIED_SCHEDULED_AUTHORIZED==='true'&&env.KR_DYNAMIC_SCHEDULED_AUTHORIZED==='true';
 if(!unified&&env.KR_DYNAMIC_SCHEDULED_AUTHORIZED==='true')ctx.waitUntil((async()=>{
  const registry=await forwardQuote(new Request(ORIGIN+'/quote/watchlist'),env,'watchlist');
  if(!registry.ok)throw Error('registry_http_'+registry.status);
  const plan=krScheduledPlan(await registry.json());
  if(!plan.instruments.length)return;
  const result=await fetchDynamicKR(env,plan);
  const saved=await storeDynamicKR(env,plan,result);
  console.log('KR_DYNAMIC_SCHEDULED',result.asOfCandidate,saved.requested,saved.validated,saved.candidateMatched);
 })().catch(()=>console.log('KR_DYNAMIC_SCHEDULED_ERROR')));
 ctx.waitUntil((async()=>{
  const now=Date.now(),slot=Math.floor(now/(30*60000));
  await env.DB.prepare('CREATE TABLE IF NOT EXISTS market_valuation (id TEXT PRIMARY KEY, slot INTEGER NOT NULL, payload TEXT NOT NULL, updated_at TEXT NOT NULL)').run();
  const old=await env.DB.prepare('SELECT slot,payload FROM market_valuation WHERE id=?').bind('kr').first();
  let before={};try{before=JSON.parse(old?.payload||'{}')}catch(_){}
  const req=new Request(ORIGIN+'/quote/krx?page=0');
  let body,status=200,usedUnified=false;
  if(unified){
   try{
   const registry=await forwardQuote(new Request(ORIGIN+'/quote/watchlist'),env,'watchlist');
   if(!registry.ok)throw Error('unified_registry_unavailable');
   const plan=unifiedKRPlan(krScheduledPlan(await registry.json()));
   const result=await fetchDynamicKR(env,plan);
   const candidate=unifiedKRHistory(result);
   const saved=await storeDynamicKR(env,plan,result,now);
   body=candidate;usedUnified=true;
   console.log('KR_DYNAMIC_SCHEDULED',result.asOfCandidate,saved.requested,saved.validated,saved.candidateMatched);
   }catch(_){console.log('KR_UNIFIED_FALLBACK');}
  }
  if(!body){
   const res=await forwardQuote(req,env,'krx',{latestOnly:env.KR_LATEST_ONLY_AUTHORIZED==='true'});
   if(!res.ok){console.log('KR_SCHEDULED_FETCH',res.status);return;}
   status=res.status;body=await res.json();
  }
  const expected=body.latestExpected;
  const data=krValuation(usedUnified?{...body,rows:body.rows.filter(q=>q.date===expected)}:body,before,now);
  const fresh=new Set([... (Array.isArray(body.rows)?body.rows:[]),...(Array.isArray(body.extraQuotes)?body.extraQuotes:[])].filter(q=>body.ok===true&&body.page===0&&date8(expected)&&q&&q.date===expected&&Object.hasOwn(KR_CODES,q.id)&&KR_CODES[q.id]===q.code&&validPositive(q.close)&&within(isoDay(q.date),14*86400000,now)).map(q=>q.id));
  console.log('KR_SCHEDULED_DATE_CHECK',date8(expected)?expected:'unknown',fresh.size,Object.keys(KR_CODES).length);
  await env.DB.prepare('INSERT INTO market_valuation(id,slot,payload,updated_at) VALUES(?,?,?,?) ON CONFLICT(id) DO UPDATE SET slot=excluded.slot,payload=excluded.payload,updated_at=excluded.updated_at WHERE market_valuation.slot<excluded.slot').bind('kr',slot,JSON.stringify(data),new Date(now).toISOString()).run();
  console.log('KR_SCHEDULED_FETCH',status,Object.keys(data).length);
  // Latest valuation is committed before optional history/backfill, so a slow
  // historical page cannot suppress a previously validated close. The unified
  // mode is still explicit opt-in; no new cron or provider authorization.
  if(env.KR_HISTORY_SCHEDULED_AUTHORIZED==='true'&&body.ok===true&&body.page===0&&date8(body.latestExpected)&&Array.isArray(body.rows)){
   try{
    const rows=body.rows.filter(q=>q&&Object.hasOwn(KR_CODES,q.id)&&KR_CODES[q.id]===q.code);
    const saved=await storeKRHistory(env.DB,rows,body.latestExpected);
    console.log('KR_HISTORY_SCHEDULED',body.latestExpected,saved.accepted,saved.conflicts,saved.inserted,saved.alreadyStored);
    console.log('KR_HISTORY_LATEST_DIAG',body.latestExpected,rows.filter(q=>q.date===body.latestExpected).length,Array.isArray(body.errors)?body.errors.length:-1);
    if(usedUnified&&env.KR_HISTORY_BACKFILL_AUTHORIZED==='true'&&body.historyRepair==='dates-v1'){
     const sessions=repairSessions(body.latestExpected);
     if(sessions){
      // Respect upstream rate limits and ETF authentication failures; retry
      // missing OHLCV independently of stock-market timeouts.
      const blocked=Array.isArray(body.errors)&&body.errors.some(e=>e?.status===429||e?.venue==='KRX-ETF'&&[401,403].includes(e.status));
      if(blocked)console.log('KR_HISTORY_TARGETED_DEFER',body.latestExpected);
      else await targetedKRHistory(env,body.latestExpected,sessions);
      return;
     }
    }
    if(usedUnified&&env.KR_HISTORY_BACKFILL_AUTHORIZED==='true'){
     // Preserve the established single-call unified contract unless history
     // backfill was independently authorized. Only then repair page 0 after
     // committing verified valuation prices.
     const recent=await forwardQuote(req,env,'krx');
     if(!recent.ok){console.log('KR_HISTORY_PAGE0_FETCH',recent.status);return;}
     const page=await recent.json();
     if(page?.ok!==true||page.page!==0||page.latestExpected!==body.latestExpected||!Array.isArray(page.rows)){console.log('KR_HISTORY_PAGE0_INVALID');return;}
     const collected=await storeKRHistory(env.DB,page.rows.filter(q=>q&&Object.hasOwn(KR_CODES,q.id)&&KR_CODES[q.id]===q.code),body.latestExpected);
     console.log('KR_HISTORY_PAGE0_FETCH',recent.status,collected.accepted,collected.conflicts);
    }
    if(env.KR_HISTORY_BACKFILL_AUTHORIZED==='true')await backfillKRHistory(env,body.latestExpected);
   }catch(_){console.log('KR_HISTORY_SCHEDULED_ERROR');}
  }
 })().catch(()=>console.log('KR_SCHEDULED_ERROR')));
},async fetch(request,env){
 const previewOrigin='https://jungho-v17-preview.pages.dev';
 if(request.headers.get('Origin')===previewOrigin){
  const headers={'Access-Control-Allow-Origin':previewOrigin,'Access-Control-Allow-Methods':'GET, OPTIONS','Access-Control-Allow-Headers':'Authorization, Content-Type','Vary':'Origin','Cache-Control':'no-store'};
  const reply=(status,data)=>new Response(JSON.stringify(data),{status,headers:{...headers,'Content-Type':'application/json','X-Content-Type-Options':'nosniff'}});
  if(env.V17_PREVIEW_READ_ENABLED!=='true')return reply(403,{error:'preview_disabled'});
  const url=new URL(request.url);
  if(!['/sync','/quote/valuation','/quote/daily','/quote/kr-history','/quote/kr-dynamic','/quote/watchlist','/quote/positions'].includes(url.pathname)||url.search)return reply(404,{error:'path'});
  if(request.method==='OPTIONS')return new Response(null,{status:204,headers});
  if(request.method!=='GET')return reply(405,{error:'read_only'});
  const previewSecret=env.V17_PREVIEW_READ_TOKEN;
  if(typeof previewSecret!=='string'||previewSecret.length<32||previewSecret===env.PORTFOLIO_SYNC_TOKEN)return reply(503,{error:'preview_auth_not_configured'});
  if(!await authorized(request,{PORTFOLIO_SYNC_TOKEN:previewSecret}))return reply(401,{error:'authorization'});
  try{
   if(['/quote/kr-history','/quote/kr-dynamic'].includes(url.pathname))return readKRCache(url.pathname,request,env,reply);
   if(url.pathname==='/quote/positions'){
    const secret=env.V17_POSITION_READ_TOKEN;
    if(secret===previewSecret||secret===env.V17_POSITION_WRITE_TOKEN||secret===env.V17_REGISTRY_WRITE_TOKEN||secret===env.KRX_QUOTE_TOKEN)return reply(503,{error:'position_read_not_configured'});
    const upstream=await forwardQuote(request,env,'positions');
    if(!upstream.ok)return reply(upstream.status,{error:'position_records_unavailable'});
    const data=await upstream.json(),records=data?.records;
    if(data?.schema!=='new-position-basis-v17'||!records||typeof records!=='object'||Array.isArray(records)||Object.keys(records).length>300)return reply(502,{error:'position_records_invalid'});
    for(const row of Object.values(records)){
     const v=row?.data;
     if(!row||Object.keys(row).sort().join(',')!=='data,revision,updatedAt'||!Number.isSafeInteger(row.revision)||row.revision<1||typeof row.updatedAt!=='string'||!Number.isFinite(Date.parse(row.updatedAt))||!v||Object.keys(v).sort().join(',')!=='avgKRW,netDistributionsKRW,qty'||Object.values(v).some(n=>n!==null&&(!Number.isFinite(n)||n<0||n>1e12))||v.avgKRW===0)return reply(502,{error:'position_records_invalid'});
    }
    return reply(200,{schema:data.schema,records});
   }
   if(url.pathname==='/quote/watchlist'){
    const upstream=await forwardQuote(request,env,'watchlist');
    if(!upstream.ok)return reply(upstream.status,{error:'watchlist_unavailable'});
    const data=await upstream.json();
    if(data?.schema!=='watchlist-v17'||!data.catalog||!data.holdings)return reply(502,{error:'watchlist_invalid'});
    return reply(200,data);
   }
   if(url.pathname==='/quote/daily'){
    const upstream=await forwardQuote(request,env,'daily');
    if(!upstream.ok)return reply(upstream.status,{error:'daily_cache_unavailable'});
    const data=await upstream.json();
    if(data?.schema!=='us-private-daily-v17'||data.cachedOnly!==true||!data.bySymbol)return reply(502,{error:'daily_cache_invalid'});
    return reply(200,data);
   }
   if(url.pathname==='/quote/valuation'){
    const load=async id=>env.DB.prepare('SELECT payload,updated_at FROM market_valuation WHERE id=?').bind(id).first();
    const [kr,us]=await Promise.all([load('kr'),load('us')]);
    return reply(200,{version:1,kr:JSON.parse(kr?.payload||'{}'),us:JSON.parse(us?.payload||'{}'),krCheckedAt:kr?.updated_at||null,usCheckedAt:us?.updated_at||null});
   }
   const row=await env.DB.prepare('SELECT revision,payload,updated_at FROM portfolio_sync WHERE id=1').first();
   return reply(200,{revision:row?.revision||0,data:row?JSON.parse(row.payload):null,updatedAt:row?.updated_at||null,readOnly:true,quoteCapabilities:{krx:false,us:false,valuation:true}});
  }catch(_){return reply(503,{error:'database'});}
 }
 if(request.headers.get('Origin')!==ORIGIN)return response(403,{error:'origin'});
 const path=new URL(request.url).pathname;
 if(path==='/owner/analytics-diagnostic')return analyticsDiagnostic(request,env);
 if(path==='/owner/capabilities'||Object.hasOwn(OWNER_WRITE_PATHS,path)){
  if(request.method==='OPTIONS')return new Response(null,{status:204,headers:{'Access-Control-Allow-Origin':ORIGIN,'Access-Control-Allow-Methods':'GET, POST, OPTIONS','Access-Control-Allow-Headers':'Authorization, Content-Type','Access-Control-Max-Age':'600','Vary':'Origin'}});
  if(!await authorized(request,env))return ownerResponse(401,{error:'authorization'});
  return ownerWrite(request,env,path);
 }
 if(!['/sync','/quote/krx','/quote/us','/quote/valuation','/quote/kr-dynamic','/quote/kr-history','/quote/watchlist','/quote/daily','/quote/positions'].includes(path))return response(404,{error:'path'});
 if(request.method==='OPTIONS')return new Response(null,{status:204,headers:{'Access-Control-Allow-Origin':ORIGIN,'Access-Control-Allow-Methods':'GET, PUT, OPTIONS','Access-Control-Allow-Headers':'Authorization, Content-Type','Access-Control-Max-Age':'600','Vary':'Origin'}});
 if(!await authorized(request,env))return response(401,{error:'authorization'});
 if(['/quote/kr-history','/quote/kr-dynamic'].includes(path))return readKRCache(path,request,env,response);
 if(path==='/quote/valuation')return sharedValuation(request,env);
 if(path!=='/sync')return forwardQuote(request,env,path==='/quote/krx'?'krx':path==='/quote/watchlist'?'watchlist':path==='/quote/daily'?'daily':path==='/quote/positions'?'positions':'us');
 if(!['GET','PUT'].includes(request.method))return response(405,{error:'method'});
 try{
  await env.DB.prepare('CREATE TABLE IF NOT EXISTS portfolio_sync (id INTEGER PRIMARY KEY CHECK(id=1), revision INTEGER NOT NULL, payload TEXT NOT NULL, updated_at TEXT NOT NULL)').run();
  const get=()=>env.DB.prepare('SELECT revision,payload,updated_at FROM portfolio_sync WHERE id=1').first();
  const row=await get();
  if(request.method==='GET')return response(200,{revision:row?.revision||0,data:row?JSON.parse(row.payload):null,updatedAt:row?.updated_at||null,quoteCapabilities:{...quoteCapabilities(env),valuation:true}});
  if(Number(request.headers.get('Content-Length')||0)>LIMIT)return response(413,{error:'size'});
  const raw=await request.text();if(new TextEncoder().encode(raw).length>LIMIT)return response(413,{error:'size'});
  let body;try{body=JSON.parse(raw)}catch(_){return response(400,{error:'json'})}
  if(!Number.isSafeInteger(body?.revision)||body.revision<0||!validData(body.data))return response(400,{error:'schema'});
  if(body.revision!==(row?.revision||0))return response(409,{error:'revision'});
  const rev=body.revision+1,payload=JSON.stringify(body.data),stamp=new Date().toISOString();
  const result=body.revision===0?await env.DB.prepare('INSERT OR IGNORE INTO portfolio_sync(id,revision,payload,updated_at) VALUES(1,?,?,?)').bind(rev,payload,stamp).run():
   await env.DB.prepare('UPDATE portfolio_sync SET revision=?,payload=?,updated_at=? WHERE id=1 AND revision=?').bind(rev,payload,stamp,body.revision).run();
  if(result.meta.changes!==1)return response(409,{error:'revision'});
  return response(200,{revision:rev,data:body.data,updatedAt:stamp,quoteCapabilities:{...quoteCapabilities(env),valuation:true}});
 }catch(_){return response(503,{error:'database'})}
}};

return {default:__default};
})();

// research/note-cloud/crypto.mjs
const __ieum_module_1=(()=>{
// Web Crypto port of the verified incremental vault format IEUM_NOTE_INC_V1.
// Server-side independent key; no browser key derivation or provisioning.
const encoder=new TextEncoder(),decoder=new TextDecoder('utf-8',{fatal:true});
const e=v=>encoder.encode(v);
const valid=(v)=>Number.isSafeInteger(v)&&v>=0;
async function createNoteCrypto(owner,key){
 if(typeof owner!=='string'||!/^[A-Za-z0-9_-]{1,80}$/.test(owner)||!(key instanceof Uint8Array)||key.length!==32)throw Error('CRYPTO_CONFIGURATION');
 const base=await crypto.subtle.importKey('raw',key,'HKDF',false,['deriveKey']);
 const derive=(label,algorithm,usages)=>crypto.subtle.deriveKey({name:'HKDF',hash:'SHA-256',salt:e(owner),info:e('IEUM_NOTE_INC_V1:'+label)},base,algorithm,false,usages);
 const enc=await derive('encryption',{name:'AES-GCM',length:256},['encrypt','decrypt']);
 const index=await derive('locator',{name:'HMAC',hash:'SHA-256',length:256},['sign']);
 const aad=(kind,loc,gen)=>{
  if(!['owner','head','revision'].includes(kind)||!valid(gen)||(kind==='owner'?loc!=='':typeof loc!=='string'||!/^[a-f0-9]{64}$/.test(loc)))throw Error('AAD');
  return e(JSON.stringify(['IEUM_NOTE_INC_V1',kind,owner,loc,gen]));
 };
 return Object.freeze({
  async locator(id){if(typeof id!=='string'||!/^[A-Za-z0-9_-]{1,80}$/.test(id))throw Error('ID');return [...new Uint8Array(await crypto.subtle.sign('HMAC',index,e(id)))].map(n=>n.toString(16).padStart(2,'0')).join('')},
  async seal(kind,loc,gen,value){
   const plain=e(JSON.stringify(value));try{
    if(!plain.length||plain.length>1048576)throw Error('CAPACITY');
    const iv=crypto.getRandomValues(new Uint8Array(12)),out=new Uint8Array(await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:aad(kind,loc,gen),tagLength:128},enc,plain));
    return {iv,tag:out.slice(-16),data:out.slice(0,-16)};
   }finally{plain.fill(0)}
  },
  async open(kind,loc,gen,box){
   if(!box||box.iv?.length!==12||box.tag?.length!==16||!box.data?.length||box.data.length>1048576)throw Error('CIPHER_SHAPE');
   const data=new Uint8Array(box.data.length+16);data.set(box.data);data.set(box.tag,box.data.length);
   const plain=new Uint8Array(await crypto.subtle.decrypt({name:'AES-GCM',iv:box.iv,additionalData:aad(kind,loc,gen),tagLength:128},enc,data));
   try{return JSON.parse(decoder.decode(plain))}finally{plain.fill(0)}
  }
 });
}

return {createNoteCrypto};
})();

// research/note-cloud/d1-storage.mjs
const __ieum_module_2=(()=>{
// IEUM INVEST — 박정호 / AI assistance 이음.
// Isolated D1 binding candidate. Trusted server callers only; never expose raw methods to clients.
// Reuses incremental vault's owner/head/revision layout. No live provisioning or fallback.
const schema = [
 'CREATE TABLE ieum_note_sync_owner (owner TEXT PRIMARY KEY,generation INTEGER NOT NULL CHECK(generation>=0),iv BLOB NOT NULL CHECK(length(iv)=12),tag BLOB NOT NULL CHECK(length(tag)=16),data BLOB NOT NULL CHECK(length(data) BETWEEN 1 AND 1048576)) STRICT',
 'CREATE TABLE ieum_note_sync_head (owner TEXT NOT NULL,locator TEXT NOT NULL,generation INTEGER NOT NULL CHECK(generation>0),iv BLOB NOT NULL CHECK(length(iv)=12),tag BLOB NOT NULL CHECK(length(tag)=16),data BLOB NOT NULL CHECK(length(data) BETWEEN 1 AND 4096),PRIMARY KEY(owner,locator),FOREIGN KEY(owner) REFERENCES ieum_note_sync_owner(owner)) STRICT',
 'CREATE TABLE ieum_note_sync_revision (owner TEXT NOT NULL,locator TEXT NOT NULL,revision INTEGER NOT NULL CHECK(revision>0),iv BLOB NOT NULL CHECK(length(iv)=12),tag BLOB NOT NULL CHECK(length(tag)=16),data BLOB NOT NULL CHECK(length(data) BETWEEN 1 AND 1048576),PRIMARY KEY(owner,locator,revision),FOREIGN KEY(owner,locator) REFERENCES ieum_note_sync_head(owner,locator)) STRICT',
 'CREATE TABLE ieum_note_sync_guard (ok INTEGER NOT NULL CHECK(ok=1)) STRICT'
];
const MAX_EMPTY_TARGETS=5; // Conservative isolated candidate limit; not a verified provider quota.
const validOwner=v=>typeof v==='string'&&/^[A-Za-z0-9_-]{1,80}$/.test(v);
const validLoc=v=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v);
const integer=(v,min=0)=>Number.isSafeInteger(v)&&v>=min;
const bytes=v=>v instanceof Uint8Array?v:new Uint8Array(v);
function sealed(v,limit=1048576){
 if(!v||!(v.iv instanceof Uint8Array)||v.iv.length!==12||!(v.tag instanceof Uint8Array)||v.tag.length!==16||!(v.data instanceof Uint8Array)||!v.data.length||v.data.length>limit)throw Error('CIPHER_SHAPE');
 return [v.iv,v.tag,v.data].map(v=>v.slice().buffer);
}
function decode(r){return r&&{...r,iv:bytes(r.iv),tag:bytes(r.tag),data:bytes(r.data)}}
function createD1NoteStorage(db,{owner,syntheticOnly=false}={}){
 if(syntheticOnly!==true||!validOwner(owner)||typeof db?.prepare!=='function'||typeof db?.batch!=='function')throw Error('STORAGE_CONFIGURATION');
 const q=(s,...p)=>db.prepare(s).bind(...p);
 async function batch(stmts){
  const r=await db.batch(stmts);
  if(!Array.isArray(r)||r.length!==stmts.length||r.some(x=>x?.success!==true))throw Error('STORAGE_BLOCKED');
  return r;
 }
 const ownerQuery=()=>q('SELECT generation,iv,tag,data FROM ieum_note_sync_owner WHERE owner=?',owner);
 const guard=(sql,...args)=>q('INSERT INTO ieum_note_sync_guard(ok) VALUES(CASE WHEN ('+sql+') THEN 1 ELSE 0 END)',...args);
 const clear=()=>q('DELETE FROM ieum_note_sync_guard');
 return Object.freeze({
  // Explicit provision in isolated test DB only; schema never created on ordinary reads.
  async provision(box){await batch([q('INSERT INTO ieum_note_sync_owner VALUES(?,?,?,?,?)',owner,0,...sealed(box))]);},
  async read({locator,revision}={}){
   if(locator!==undefined&&!validLoc(locator)||revision!==undefined&&(!locator||!integer(revision,1)))throw Error('READ_INPUT');
   const stmts=[ownerQuery()];
   if(locator)stmts.push(q('SELECT generation,iv,tag,data FROM ieum_note_sync_head WHERE owner=? AND locator=?',owner,locator));
   if(revision!==undefined)stmts.push(q('SELECT revision,iv,tag,data FROM ieum_note_sync_revision WHERE owner=? AND locator=? AND revision=?',owner,locator,revision));
   const r=await batch(stmts),ledger=decode(r[0].results[0]);
   if(!ledger)throw Error('OWNER_MISSING');
   return {ledger,head:decode(r[1]?.results[0]),revision:decode(r[2]?.results[0])};
  },
  async readHeads(){
   const r=await batch([ownerQuery(),q('SELECT locator,generation,iv,tag,data FROM ieum_note_sync_head WHERE owner=? LIMIT 1001',owner)]);
   const ledger=decode(r[0].results[0]);if(!ledger)throw Error('OWNER_MISSING');
   return {ledger,heads:r[1].results.map(decode)};
  },
  async readHistory(locator){
   if(!validLoc(locator))throw Error('READ_INPUT');
   const r=await batch([ownerQuery(),q('SELECT generation,iv,tag,data FROM ieum_note_sync_head WHERE owner=? AND locator=?',owner,locator),q('SELECT revision,iv,tag,data FROM ieum_note_sync_revision WHERE owner=? AND locator=? ORDER BY revision LIMIT 1001',owner,locator)]);
   const ledger=decode(r[0].results[0]);if(!ledger)throw Error('OWNER_MISSING');
   return {ledger,head:decode(r[1].results[0]),revisions:r[2].results.map(decode)};
  },
  async purgeMany({expectedGeneration,ledger,targets}={}){
   if(!integer(expectedGeneration)||!integer(expectedGeneration+1)||!Array.isArray(targets)||targets.length<1||targets.length>MAX_EMPTY_TARGETS||new Set(targets.map(t=>t?.locator)).size!==targets.length)throw Error('BULK_INPUT');
   const next=sealed(ledger),s=[guard('EXISTS(SELECT 1 FROM ieum_note_sync_owner WHERE owner=? AND generation=?)',owner,expectedGeneration),clear()];
   for(const t of targets){
    if(!validLoc(t.locator)||!integer(t.expectedHeadGeneration,1)||!integer(t.expectedHeadGeneration+1)||!integer(t.purgeCount,1)||t.purgeCount>1000)throw Error('BULK_INPUT');
    const h=sealed(t.head,4096);
    s.push(guard('EXISTS(SELECT 1 FROM ieum_note_sync_head WHERE owner=? AND locator=? AND generation=?)',owner,t.locator,t.expectedHeadGeneration),clear(),
     guard('(SELECT count(*) FROM ieum_note_sync_revision WHERE owner=? AND locator=?)=?',owner,t.locator,t.purgeCount),clear(),
     q('UPDATE ieum_note_sync_head SET generation=?,iv=?,tag=?,data=? WHERE owner=? AND locator=?',t.expectedHeadGeneration+1,...h,owner,t.locator),
     q('DELETE FROM ieum_note_sync_revision WHERE owner=? AND locator=?',owner,t.locator));
   }
   s.push(q('UPDATE ieum_note_sync_owner SET generation=?,iv=?,tag=?,data=? WHERE owner=?',expectedGeneration+1,...next,owner));
   await batch(s);
   return {generation:expectedGeneration+1};
  },
  async commit({expectedGeneration,ledger,locator,expectedHeadGeneration,head,appendRevision,purgeCount}={}){
   if(!integer(expectedGeneration)||!integer(expectedGeneration+1)||!validLoc(locator)||!integer(expectedHeadGeneration)||!integer(expectedHeadGeneration+1)||appendRevision&&purgeCount!==undefined||!appendRevision&&expectedHeadGeneration===0||purgeCount!==undefined&&!integer(purgeCount,1)||purgeCount>1000)throw Error('WRITE_INPUT');
   const next=sealed(ledger),h=sealed(head,4096),s=[
    guard('EXISTS(SELECT 1 FROM ieum_note_sync_owner WHERE owner=? AND generation=?)',owner,expectedGeneration),
    clear(),
    expectedHeadGeneration===0?guard('NOT EXISTS(SELECT 1 FROM ieum_note_sync_head WHERE owner=? AND locator=?)',owner,locator):guard('EXISTS(SELECT 1 FROM ieum_note_sync_head WHERE owner=? AND locator=? AND generation=?)',owner,locator,expectedHeadGeneration),
    clear()
   ];
   if(purgeCount!==undefined)s.push(guard('(SELECT count(*) FROM ieum_note_sync_revision WHERE owner=? AND locator=?)=?',owner,locator,purgeCount),clear());
   s.push(expectedHeadGeneration===0?q('INSERT INTO ieum_note_sync_head VALUES(?,?,?,?,?,?)',owner,locator,1,...h):q('UPDATE ieum_note_sync_head SET generation=?,iv=?,tag=?,data=? WHERE owner=? AND locator=?',expectedHeadGeneration+1,...h,owner,locator));
   if(appendRevision){
    if(!integer(appendRevision.revision,1)||expectedHeadGeneration===0&&appendRevision.revision!==1)throw Error('REVISION_INPUT');
    s.push(q('INSERT INTO ieum_note_sync_revision VALUES(?,?,?,?,?,?)',owner,locator,appendRevision.revision,...sealed(appendRevision)));
   }
   if(purgeCount!==undefined)s.push(q('DELETE FROM ieum_note_sync_revision WHERE owner=? AND locator=?',owner,locator));
   s.push(q('UPDATE ieum_note_sync_owner SET generation=?,iv=?,tag=?,data=? WHERE owner=?',expectedGeneration+1,...next,owner));
   // CHECK or UNIQUE failure aborts the entire D1 batch. No retry or unconditional overwrite.
   await batch(s);
   return {generation:expectedGeneration+1};
  }
 });
}

return {schema,MAX_EMPTY_TARGETS,createD1NoteStorage};
})();

// research/invest-note.mjs
const __ieum_module_3=(()=>{
// IEUM INVEST — 박정호 / AI assistance 이음. Offline research.
const categories=new Set(['principles','instrument','trade','market','study','review','memo','dividend','psychology']);
function prepareNote(input){
 const wait=reason=>({status:'WAIT',reason,storageAuthorized:false,providerCalls:0});
 if(!input||typeof input!=='object'||!categories.has(input.category)||typeof input.id!=='string'||!/^[A-Za-z0-9_-]{1,80}$/.test(input.id))return wait('IDENTITY');
 if(typeof input.title!=='string'||!input.title.trim()||input.title.length>120||typeof input.body!=='string'||!input.body.trim()||input.body.length>20000)return wait('TEXT');
 const date=input.createdAt;
 if(typeof date!=='string'||!Number.isFinite(Date.parse(date))||new Date(date).toISOString()!==date)return wait('DATE');
 const instrumentId=input.instrumentId??null;
 if(instrumentId!==null&&(typeof instrumentId!=='string'||! /^(KR:(KOSPI|KOSDAQ|KRX-ETF):[A-Z0-9]{6}|US:US:[A-Z][A-Z0-9.-]{0,14})$/.test(instrumentId)))return wait('INSTRUMENT');
 if(['instrument','trade'].includes(input.category)&&!instrumentId)return wait('INSTRUMENT_REQUIRED');
 return {status:'NOTE_DRAFT_READY',storageAuthorized:false,providerCalls:0,note:{id:input.id,category:input.category,title:input.title.trim(),body:input.body,createdAt:date,instrumentId,visibility:'private',origin:'user'}};
}

return {prepareNote};
})();

// research/note-trash.mjs
const __ieum_module_4=(()=>{
// IEUM INVEST — 박정호 / AI assistance 이음. Synthetic lifecycle only.
function transitionTrash({state,action,expectedRevision,at,syntheticOnly,confirmed=false}={}){
 const wait=reason=>({status:'WAIT',reason,providerCalls:0,storageAuthorized:false});
 const iso=x=>typeof x==='string'&&Number.isFinite(Date.parse(x))&&new Date(x).toISOString()===x;
 if(syntheticOnly!==true||!state||typeof state.id!=='string'||!/^[A-Za-z0-9_-]{1,80}$/.test(state.id)||!Number.isSafeInteger(state.revision)||state.revision<1||state.revision>=Number.MAX_SAFE_INTEGER||expectedRevision!==state.revision||!iso(at)||!iso(state.changedAt)||at<=state.changedAt)return wait('INPUT_OR_STALE');
 if(!['ACTIVE','TRASHED','PURGED'].includes(state.status)|| (state.status==='TRASHED'?!iso(state.deletedAt)||state.deletedAt!==state.changedAt:state.deletedAt!==null))return wait('STATE');
 const target=action==='trash'&&state.status==='ACTIVE'?'TRASHED':action==='restore'&&state.status==='TRASHED'?'ACTIVE':action==='purge'&&state.status==='TRASHED'&&confirmed===true?'PURGED':null;
 if(!target)return wait('TRANSITION');
 return {status:'TRASH_TRANSITION_READY',state:{id:state.id,revision:state.revision+1,status:target,changedAt:at,deletedAt:target==='TRASHED'?at:null},providerCalls:0,storageAuthorized:false};
}

return {transitionTrash};
})();

// research/invest-note-view.mjs
const __ieum_module_5=(()=>{
// IEUM INVEST — 박정호 / AI assistance 이음. Offline synthetic research.
const {prepareNote}=__ieum_module_3;
const isDeepStrictEqual=__ieumDeepEqual;
const labels={principles:'투자 원칙',instrument:'산업·종목 분석',trade:'매매 일지',market:'시장 분석',study:'투자 공부',review:'투자 복기',memo:'자유 메모',dividend:'배당·현금흐름',psychology:'투자 심리'};
function buildNoteList({records,query='',category=null,page=1,syntheticOnly=false}={}){
 const lock={researchOnly:true,providerCalls:0,storageAuthorized:false};
 const wait=reason=>({...lock,status:'WAIT',reason});
 if(syntheticOnly!==true||!Array.isArray(records)||records.length>1000||typeof query!=='string'||query.length>120||!Number.isSafeInteger(page)||page<1||page>50||(category!==null&&!Object.hasOwn(labels,category)))return wait('INPUT');
 const ids=new Set(),items=[];
 for(const r of records){
 const v=prepareNote(r?.note);
 if(v.status!=='NOTE_DRAFT_READY'||!isDeepStrictEqual(v.note,r.note)||!Number.isSafeInteger(r.revision)||r.revision<1||ids.has(v.note.id))return wait('RECORD');
 ids.add(v.note.id);
 const n=v.note;
 if(category!==null&&n.category!==category)continue;
 if(![n.title,n.body,n.instrumentId??''].some(s=>s.toLowerCase().includes(query.trim().toLowerCase())))continue;
 items.push({id:n.id,title:n.title,category:n.category,categoryLabel:labels[n.category],instrumentId:n.instrumentId,createdAt:n.createdAt,revision:r.revision});
 }
 items.sort((a,b)=>b.createdAt.localeCompare(a.createdAt)||a.id.localeCompare(b.id));
 return {...lock,status:'NOTE_LIST_READY',total:items.length,page,pageSize:20,items:items.slice((page-1)*20,page*20)};
}

return {buildNoteList};
})();

// research/note-cloud/controller.mjs
const __ieum_module_6=(()=>{
// IEUM INVEST — 박정호 / AI assistance 이음. Synthetic D1 controller candidate.
// Reuses verified draft validation and lifecycle rules, incremental ledger and encrypted row format.
const {prepareNote}=__ieum_module_3;
const {transitionTrash}=__ieum_module_4;
const {buildNoteList}=__ieum_module_5;
const {MAX_EMPTY_TARGETS}=__ieum_module_2;
const locked={storageAuthorized:false,researchOnly:true,providerCalls:0};
const wait=reason=>({...locked,status:'WAIT',reason});
const ok=(v,min=0)=>Number.isSafeInteger(v)&&v>=min;
const iso=s=>typeof s==='string'&&Number.isFinite(Date.parse(s))&&new Date(s).toISOString()===s;
const size=b=>b.data.length+28;
const summary=n=>({id:n.id,title:n.title,category:n.category,instrumentId:n.instrumentId,createdAt:n.createdAt});
const equal=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
function createCloudNoteController({storage,codec,syntheticOnly=false,maxBytes=1048576}={}){
 if(syntheticOnly!==true||!storage||!codec||!ok(maxBytes,1024)||maxBytes>1048576)throw Error('CONTROLLER_CONFIGURATION');
 const validLedger=l=>ok(l?.bytes)&&l.bytes<=maxBytes&&ok(l.heads)&&l.heads<=1000&&ok(l.revisions)&&l.revisions<=1000;
 async function ledger(row){
  const l=await codec.open('owner','',row.generation,row);
  if(!validLedger(l))throw Error('LEDGER');
  return l;
 }
 async function head(row,loc){
  const h=await codec.open('head',loc,row.generation,row);
  if(!h||await codec.locator(h.id)!==loc||!ok(h.revision,1)||!ok(h.historyCount)||!ok(h.historyBytes)||h.historyBytes>maxBytes||h.historyCount>1000||h.state?.id!==h.id||!ok(h.state.revision,1)||!['ACTIVE','TRASHED','PURGED'].includes(h.state.status)||!iso(h.state.changedAt)||(h.state.status==='TRASHED'?h.state.deletedAt!==h.state.changedAt:h.state.deletedAt!==null))throw Error('HEAD');
  if(h.state.status==='PURGED'){if(h.summary!==null||h.historyBytes!==0||h.historyCount!==0)throw Error('HEAD');}
  else{const n=prepareNote({...h.summary,body:'index-only'});if(h.historyCount!==h.revision||h.historyBytes<1||h.summary?.id!==h.id||n.status!=='NOTE_DRAFT_READY'||!equal(summary(n.note),h.summary))throw Error('HEAD');}
  return h;
 }
 async function current(id){
  const loc=await codec.locator(id),r=await storage.read({locator:loc}),l=await ledger(r.ledger);
  if(!r.head)return {loc,r,l,h:null};
  const h=await head(r.head,loc);
  if(h.id!==id)throw Error('HEAD_ID');
  if(h.state.status==='PURGED')return {loc,r,l,h};
  const snap=await storage.read({locator:loc,revision:h.revision});
  if(snap.ledger.generation!==r.ledger.generation||snap.head?.generation!==r.head.generation||!snap.revision)throw Error('STALE_READ');
  const n=await codec.open('revision',loc,h.revision,snap.revision),v=prepareNote(n);
  if(v.status!=='NOTE_DRAFT_READY'||!equal(v.note,n)||!equal(summary(n),h.summary))throw Error('REVISION');
  return {loc,r,l,h,n};
 }
 async function commit(x,h,appendRevision,purgeCount){
  const g=x.r.head?.generation??0,box=await codec.seal('head',x.loc,g+1,h);
  const l={...x.l,bytes:x.l.bytes+size(box)-(x.r.head?size(x.r.head):0)+(appendRevision?size(appendRevision):0)-(purgeCount?x.h.historyBytes:0),heads:x.l.heads+(x.h?0:1),revisions:x.l.revisions+(appendRevision?1:0)-(purgeCount??0)};
  if(!validLedger(l))return wait('CAPACITY');
  await storage.commit({expectedGeneration:x.r.ledger.generation,ledger:await codec.seal('owner','',x.r.ledger.generation+1,l),locator:x.loc,expectedHeadGeneration:g,head:box,appendRevision,purgeCount});
  return null;
 }
 async function index(){
  const i=await storage.readHeads(),l=await ledger(i.ledger);
  const heads=await Promise.all(i.heads.map(async row=>({row,h:await head(row,row.locator)})));
  if(heads.length!==l.heads||heads.reduce((total,x)=>total+size(x.row)+x.h.historyBytes,0)!==l.bytes||heads.reduce((total,x)=>total+x.h.historyCount,0)!==l.revisions)throw Error('INDEX_LEDGER');
  return {i,heads,l};
 }
 async function verifyHistory(x){
   const history=await storage.readHistory(x.loc);
   if(history.ledger.generation!==x.r.ledger.generation||history.head?.generation!==x.r.head.generation||history.revisions.length!==x.h.historyCount||history.revisions.reduce((total,v)=>total+size(v),0)!==x.h.historyBytes)throw Error('HISTORY_LINK');
   for(let i=0;i<history.revisions.length;i++){
    const row=history.revisions[i],n=await codec.open('revision',x.loc,row.revision,row),v=prepareNote(n);
    if(row.revision!==i+1||v.status!=='NOTE_DRAFT_READY'||!equal(v.note,n)||n.id!==x.h.id||n.createdAt!==x.h.summary.createdAt||row.revision===x.h.revision&&!equal(summary(n),x.h.summary))throw Error('HISTORY_LINK');
   }
 }
 const safe=fn=>async args=>{try{return await fn(args??{})}catch{return wait('STALE_OR_BLOCKED')}};
 return Object.freeze({
  list:safe(async({trash=false,query='',category=null,page=1})=>{
   const args={query,category,page,syntheticOnly:true};
   if(typeof trash!=='boolean'||buildNoteList({records:[],...args}).status!=='NOTE_LIST_READY')return wait('INPUT');
   const {i,heads}=await index(),records=[];
   for(const {h,row} of heads){
    if(h.state.status!==(trash?'TRASHED':'ACTIVE')||category!==null&&h.summary.category!==category)continue;
    let note;
    if(query.trim()){
     const r=await storage.read({locator:row.locator,revision:h.revision});
     if(r.ledger.generation!==i.ledger.generation||r.head?.generation!==row.generation||!r.revision)return wait('STALE_LIST');
     note=await codec.open('revision',row.locator,h.revision,r.revision);
     if(!equal(summary(note),h.summary))return wait('REVISION_LINK');
    }else note=prepareNote({...h.summary,body:'index-only'}).note;
    records.push({note,revision:h.revision});
   }
   return buildNoteList({records,...args});
  }),
  targets:safe(async()=>{
   const {heads}=await index();
   const targets=heads.filter(x=>x.h.state.status==='TRASHED').map(({h})=>({id:h.id,expectedRevision:h.state.revision,expectedNoteRevision:h.revision})).sort((a,b)=>a.id.localeCompare(b.id));
   return {...locked,status:'TRASH_TARGETS_READY',targets,count:targets.length};
  }),
  empty:safe(async({targets,at,confirmed})=>{
   if(confirmed!==true||!Array.isArray(targets)||!targets.length||new Set(targets.map(t=>t?.id)).size!==targets.length)return wait('STALE_TARGETS');
   if(targets.length>MAX_EMPTY_TARGETS)return wait('BULK_LIMIT');
   const {i,heads,l}=await index(),all=heads.filter(x=>x.h.state.status==='TRASHED');
   if(all.length!==targets.length)return wait('STALE_TARGETS');
   const requested=new Map(targets.map(t=>[t.id,t])),changes=[];
   let next={...l};
   for(const {row,h} of all){
    const t=requested.get(h.id);
    if(!t||t.expectedRevision!==h.state.revision||t.expectedNoteRevision!==h.revision)return wait('STALE_TARGETS');
    const transition=transitionTrash({state:h.state,action:'purge',expectedRevision:t.expectedRevision,at,confirmed,syntheticOnly:true});
    if(transition.status!=='TRASH_TRANSITION_READY')return transition;
    await verifyHistory({loc:row.locator,h,r:{ledger:i.ledger,head:row}});
    const box=await codec.seal('head',row.locator,row.generation+1,{...h,summary:null,state:transition.state,historyCount:0,historyBytes:0});
    next.bytes+=size(box)-size(row)-h.historyBytes;
    next.revisions-=h.historyCount;
    changes.push({locator:row.locator,expectedHeadGeneration:row.generation,head:box,purgeCount:h.historyCount});
   }
   if(!validLedger(next))return wait('CAPACITY');
   await storage.purgeMany({expectedGeneration:i.ledger.generation,ledger:await codec.seal('owner','',i.ledger.generation+1,next),targets:changes});
   return {...locked,status:'TRASH_EMPTIED',count:changes.length};
  }),
  purge:safe(async({id,expectedRevision,expectedNoteRevision,at,confirmed} )=>{
   const x=await current(id);
   if(!x.n||x.h.revision!==expectedNoteRevision||confirmed!==true)return wait('STALE_NOTE');
   const t=transitionTrash({state:x.h.state,action:'purge',expectedRevision,at,confirmed,syntheticOnly:true});
   if(t.status!=='TRASH_TRANSITION_READY')return t;
   await verifyHistory(x);
   const fail=await commit(x,{...x.h,summary:null,state:t.state,historyCount:0,historyBytes:0},undefined,x.h.historyCount);
   return fail??{...locked,status:'TRASH_PURGED',state:t.state};
  }),
  detail:safe(async({id,revision,trash=false})=>{
   const x=await current(id);
   if(typeof trash!=='boolean'||!x.n||x.h.revision!==revision||x.h.state.status!==(trash?'TRASHED':'ACTIVE'))return wait('STALE_DETAIL');
   return {...locked,status:'NOTE_DETAIL_READY',note:x.n,revision,lifecycleRevision:x.h.state.revision,deletedAt:x.h.state.deletedAt};
  }),
  save:safe(async({note,expectedRevision,expectedLifecycleRevision})=>{
   const v=prepareNote(note);if(v.status!=='NOTE_DRAFT_READY')return v;
   const n=v.note,x=await current(n.id);
   if(x.h?x.h.state.status!=='ACTIVE'||x.h.revision!==expectedRevision||x.h.state.revision!==expectedLifecycleRevision||x.h.summary.createdAt!==n.createdAt:expectedRevision!==0||expectedLifecycleRevision!==undefined)return wait('STALE_EDIT');
   if(!x.h){
    const index=await storage.readHeads();
    if(index.ledger.generation!==x.r.ledger.generation||index.heads.length!==x.l.heads)return wait('HEAD_COUNT');
   }
   const rev=expectedRevision+1;
   if(!ok(rev,1))return wait('REVISION');
   const appendRevision={revision:rev,...await codec.seal('revision',x.loc,rev,n)};
   const h={id:n.id,revision:rev,summary:summary(n),state:x.h?.state??{id:n.id,revision:1,status:'ACTIVE',changedAt:n.createdAt,deletedAt:null},historyCount:(x.h?.historyCount??0)+1,historyBytes:(x.h?.historyBytes??0)+size(appendRevision)};
   const fail=await commit(x,h,appendRevision);
   return fail??{...locked,status:'LOCAL_NOTE_SAVED',revision:rev};
  }),
  change:safe(async({id,action,expectedRevision,expectedNoteRevision,at})=>{
   const x=await current(id);
   if(!x.n||x.h.revision!==expectedNoteRevision||!['trash','restore'].includes(action))return wait('STALE_NOTE');
   const t=transitionTrash({state:x.h.state,action,expectedRevision,at,syntheticOnly:true});
   if(t.status!=='TRASH_TRANSITION_READY')return t;
   const fail=await commit(x,{...x.h,state:t.state});
   return fail??t;
  })
 });
}

return {createCloudNoteController};
})();

// research/note-trash-request.mjs
const __ieum_module_7=(()=>{
// IEUM INVEST — 박정호 / AI assistance 이음. Synthetic offline request boundary.
const fields=Object.freeze({list:['trash','query','category','page'],detail:['id','revision','trash'],change:['id','action','expectedRevision','expectedNoteRevision','at'],purge:['id','expectedRevision','expectedNoteRevision','at','confirmed'],empty:['targets','at','confirmed'],targets:[],save:['note','expectedRevision','expectedLifecycleRevision']});
const wait=reason=>({status:'WAIT',reason,providerCalls:0,storageAuthorized:false});
function dispatchTrashRequest(controller,request,{syntheticOnly}={}){
 if(syntheticOnly!==true||!request||typeof request!=='object'||Array.isArray(request)||Object.keys(request).some(k=>!['action','args'].includes(k))||!Object.hasOwn(fields,request.action))return wait('REQUEST');
 const args=request.args??{};
 if(typeof args!=='object'||Array.isArray(args)||Object.keys(args).some(k=>!fields[request.action].includes(k)))return wait('FIELDS');
 if(request.action==='save'&&Object.hasOwn(args,'expectedLifecycleRevision')&&(!Number.isSafeInteger(args.expectedLifecycleRevision)||args.expectedLifecycleRevision<1))return wait('SAVE_INPUT');
 if(request.action==='save'&&(!args.note||typeof args.note!=='object'||Array.isArray(args.note)||!Number.isSafeInteger(args.expectedRevision)||args.expectedRevision<0))return wait('SAVE_INPUT');
 if(['purge','empty'].includes(request.action)&&args.confirmed!==true)return wait('CONFIRMATION');
 if(request.action==='change'&&!['trash','restore'].includes(args.action))return wait('ACTION');
 if(request.action==='empty'&&(!Array.isArray(args.targets)||args.targets.length<1||args.targets.length>1000||args.targets.some(t=>!t||typeof t!=='object'||Array.isArray(t)||Object.keys(t).length!==3||!Object.hasOwn(t,'id')||!Object.hasOwn(t,'expectedRevision')||!Object.hasOwn(t,'expectedNoteRevision'))))return wait('TARGETS');
 try{if(typeof controller?.[request.action]!=='function')return wait('CONTROLLER');return controller[request.action](args)}catch{return wait('DISPATCH_BLOCKED')}
}

return {dispatchTrashRequest};
})();

// research/note-cloud/owner-boundary.mjs
const __ieum_module_8=(()=>{
// IEUM INVEST — 박정호 / AI assistance 이음. Synthetic-only cloud request boundary.
// Reuses the actual portfolio worker owner-capabilities authentication in-process.
const {dispatchTrashRequest}=__ieum_module_7;
const ORIGIN='https://pdk7101.github.io',PATH='/owner/notes-research',LIMIT=262144;
const OTHER=['V17_PREVIEW_READ_TOKEN','KRX_QUOTE_TOKEN','US_QUOTE_TOKEN','V17_POSITION_READ_TOKEN','V17_POSITION_WRITE_TOKEN','V17_REGISTRY_WRITE_TOKEN','CF_ANALYTICS_TOKEN'];
const secretOf=env=>{const s=env.PORTFOLIO_SYNC_TOKEN;return typeof s==='string'&&s.length>=32&&s.length<=4096&&!OTHER.some(k=>env[k]===s)?s:null};
const reply=(status,body,origin=true)=>new Response(JSON.stringify(body),{status,headers:{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Vary':'Origin',...(origin?{'Access-Control-Allow-Origin':ORIGIN}:{})}});
const blocked=(status,origin=true)=>reply(status,{status:'WAIT',reason:'OWNER_NOTE_ACCESS_BLOCKED',researchOnly:true,storageAuthorized:false},origin);
async function parse(request){
 const declared=request.headers.get('Content-Length');if(declared!==null&&(!/^\d+$/.test(declared)||Number(declared)>LIMIT))throw Error('LIMIT');
 if(!request.body)throw Error('BODY');const reader=request.body.getReader(),decoder=new TextDecoder('utf-8',{fatal:true});let n=0,text='';
 try{while(true){const {done,value}=await reader.read();if(done)break;n+=value.length;if(n>LIMIT)throw Error('LIMIT');text+=decoder.decode(value,{stream:true});}return JSON.parse(text+decoder.decode());}
 catch(e){try{await reader.cancel()}catch{}throw e}finally{reader.releaseLock()}
}
function createCloudOwnerBoundary({syntheticOnly=false,env,portfolioWorker,controller}={}){
 if(syntheticOnly!==true||!env||typeof portfolioWorker?.fetch!=='function'||!controller)throw Error('RESEARCH_ONLY');
 const enabled=()=>env.IEUM_NOTE_OWNER_RESEARCH_ENABLED==='true'&&env.IEUM_NOTE_CLOUD_RESEARCH_ENABLED==='true';
 return Object.freeze({async handle(req){try{
  if(!(req instanceof Request)||req.headers.get('Origin')!==ORIGIN)return blocked(403,false);
  const u=new URL(req.url);if(u.pathname!==PATH||u.search||u.hash)return blocked(404);
  if(!enabled())return blocked(403);
  if(req.method==='OPTIONS'){
   const headers=(req.headers.get('Access-Control-Request-Headers')||'').toLowerCase().split(',').map(s=>s.trim()).filter(Boolean);
   if(req.headers.get('Access-Control-Request-Method')!=='POST'||headers.length!==2||!headers.includes('authorization')||!headers.includes('content-type'))return blocked(403);
   return new Response(null,{status:204,headers:{'Access-Control-Allow-Origin':ORIGIN,'Access-Control-Allow-Methods':'POST, OPTIONS','Access-Control-Allow-Headers':'Authorization, Content-Type','Vary':'Origin, Access-Control-Request-Method, Access-Control-Request-Headers','Cache-Control':'no-store'}});
  }
  if(req.method!=='POST')return blocked(405);
  const secret=secretOf(env),auth=req.headers.get('Authorization');
  const stable=()=>enabled()&&secretOf(env)===secret;
  if(!secret||!auth?.startsWith('Bearer ')||auth.length>4103)return blocked(401);
  // Stripped environment: no existing real database or quote access.
  const result=await portfolioWorker.fetch(new Request('https://note-auth.invalid/owner/capabilities',{headers:{Origin:ORIGIN,Authorization:auth}}),{PORTFOLIO_SYNC_TOKEN:secret});
  if(result.status!==200||!stable())return blocked(401);
  const caps=await result.json();if(caps?.schema!=='v17-owner-write-capability'||caps.enabled!==false||!stable())return blocked(403);
  if(!/^application\/json(?:\s*;\s*charset=utf-8)?$/i.test(req.headers.get('Content-Type')||''))return blocked(415);
  let body;try{body=await parse(req)}catch(e){return blocked(e.message==='LIMIT'?413:400)}
  if(!stable())return blocked(401);
  const output=await dispatchTrashRequest(controller,body,{syntheticOnly:true});
  if(!stable())return blocked(401);
  return reply(200,output);
 }catch{return blocked(503)}}});
}

return {createCloudOwnerBoundary};
})();

// research/note-cloud/runtime.mjs
const __ieum_module_9=(()=>{
// IEUM INVEST — 박정호 / AI assistance 이음.
// Synthetic trusted-server factory; no production provisioning, secret mutation or HTTP initialization.
const {createNoteCrypto}=__ieum_module_1;
const {createD1NoteStorage}=__ieum_module_2;
const {createCloudNoteController}=__ieum_module_6;
const {createCloudOwnerBoundary}=__ieum_module_8;
const TOKENS=['PORTFOLIO_SYNC_TOKEN','V17_PREVIEW_READ_TOKEN','KRX_QUOTE_TOKEN','US_QUOTE_TOKEN','V17_POSITION_READ_TOKEN','V17_POSITION_WRITE_TOKEN','V17_REGISTRY_WRITE_TOKEN','CF_ANALYTICS_TOKEN'];
function configuration(env,flags){
 if(flags?.syntheticOnly!==true||flags?.sandboxAuthorized!==true||env?.IEUM_NOTE_CLOUD_RESEARCH_ENABLED!=='true'||env.IEUM_NOTE_OWNER_RESEARCH_ENABLED!=='true')throw Error('RESEARCH_ONLY');
 const owner=env.IEUM_NOTE_VAULT_OWNER,hex=env.IEUM_NOTE_VAULT_KEY_HEX,db=env.IEUM_NOTE_DB;
 if(typeof owner!=='string'||!/^[A-Za-z0-9_-]{1,80}$/.test(owner)||typeof hex!=='string'||!/^[a-f0-9]{64}$/.test(hex)||!db||db===env.DB)throw Error('VAULT_CONFIGURATION');
 const raw=Uint8Array.from(hex.match(/../g),v=>parseInt(v,16)),b64=btoa(String.fromCharCode(...raw)),variants=new Set([hex,hex.toUpperCase(),b64,b64.replace(/=+$/,''),b64.replace(/\+/g,'-').replace(/\//g,'_'),b64.replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,''),String.fromCharCode(...raw),new TextDecoder().decode(raw)]);
 if(variants.has(owner)||TOKENS.some(k=>typeof env[k]==='string'&&(env[k]===owner||variants.has(env[k])||/^[0-9a-f]{64}$/i.test(env[k])&&env[k].toLowerCase()===hex))){raw.fill(0);throw Error('VAULT_CONFIGURATION')}
 return {owner,raw,db};
}
async function assemble(env,flags){
 const {owner,raw,db}=configuration(env,flags);
 try{
  const codec=await createNoteCrypto(owner,raw),storage=createD1NoteStorage(db,{owner,syntheticOnly:true});
  return {owner,codec,storage};
 }finally{raw.fill(0)}
}
// Separate offline provisioning path. Ordinary requests never call this function.
async function provisionSyntheticCloudVault({env,syntheticOnly=false,sandboxAuthorized=false,confirmEmpty=false}={}){
 if(confirmEmpty!==true)throw Error('PROVISION_CONFIRMATION');
 const {storage,codec}=await assemble(env,{syntheticOnly,sandboxAuthorized});
 await storage.provision(await codec.seal('owner','',0,{heads:0,revisions:0,bytes:0}));
}
async function openSyntheticCloudRuntime({env,portfolioWorker,syntheticOnly=false,sandboxAuthorized=false}={}){
 const {storage,codec}=await assemble(env,{syntheticOnly,sandboxAuthorized});
 const snapshot=await storage.read();
 const ledger=await codec.open('owner','',snapshot.ledger.generation,snapshot.ledger);
 if(!ledger||!Number.isSafeInteger(ledger.bytes)||ledger.bytes<0||ledger.bytes>1048576||!Number.isSafeInteger(ledger.heads)||ledger.heads<0||ledger.heads>1000||!Number.isSafeInteger(ledger.revisions)||ledger.revisions<0||ledger.revisions>1000)throw Error('VAULT_LEDGER');
 const controller=createCloudNoteController({storage,codec,syntheticOnly:true});
 const boundary=createCloudOwnerBoundary({env,portfolioWorker,controller,syntheticOnly:true});
 const boundOwner=env.IEUM_NOTE_VAULT_OWNER,boundKey=env.IEUM_NOTE_VAULT_KEY_HEX,boundDB=env.IEUM_NOTE_DB;
 return Object.freeze({async handle(req){
  try{const c=configuration(env,{syntheticOnly,sandboxAuthorized});c.raw.fill(0);if(c.owner!==boundOwner||env.IEUM_NOTE_VAULT_KEY_HEX!==boundKey||c.db!==boundDB)throw Error('RUNTIME_CHANGED');}
  catch{return new Response(JSON.stringify({status:'WAIT',reason:'VAULT_CONFIGURATION',researchOnly:true,storageAuthorized:false}),{status:503,headers:{'Content-Type':'application/json','Cache-Control':'no-store'}})}
  return boundary.handle(req);
 }});
}

return {provisionSyntheticCloudVault,openSyntheticCloudRuntime};
})();

// research/note-cloud-provider-meter.mjs
const __ieum_module_10=(()=>{
// IEUM INVEST — 박정호 / AI assistance 이음.
// D1 result metadata collector for a separately authorized isolated test binding.
// No extra D1 queries, no SQL/parameter/result logging, no execution authorization.
const count=n=>Number.isSafeInteger(n)&&n>=0;
function createIsolatedD1Meter(db,{syntheticOnly=false,sandboxAuthorized=false}={}){
 if(syntheticOnly!==true||sandboxAuthorized!==true||typeof db?.prepare!=='function'||typeof db?.batch!=='function')throw Error('RESEARCH_ONLY');
 let batches=0,statements=0,rowsRead=0,rowsWritten=0,maxObservedDatabaseBytes=0,complete=true,pending=0,retried=false;
 const add=(a,b)=>{if(!count(a+b)){complete=false;return a}return a+b};
 const binding=Object.freeze({
  prepare(sql){return db.prepare(sql)},
  async batch(stmts){
   if(!Array.isArray(stmts)||!stmts.length)throw Error('BATCH_INPUT');
   const expected=stmts.length;batches=add(batches,1);statements=add(statements,expected);pending++;
   try{
    const result=await db.batch(stmts);
    // Preserve storage semantics: incomplete metrics must never turn a successful write into a retry.
    try{if(!Array.isArray(result)||result.length!==expected)complete=false;
    else for(const row of result){
     const m=row?.meta;
     if(row?.success!==true||!count(m?.rows_read)||!count(m?.rows_written)||!count(m?.size_after)||!count(m?.total_attempts)||m.total_attempts<1){complete=false;continue}
     if(m.total_attempts>1){retried=true;complete=false}
     rowsRead=add(rowsRead,m.rows_read);rowsWritten=add(rowsWritten,m.rows_written);
     maxObservedDatabaseBytes=Math.max(maxObservedDatabaseBytes,m.size_after);
    }
    }catch{complete=false}
    return result;
   }catch(e){complete=false;throw e}finally{pending--}
  }
 });
 return Object.freeze({binding,snapshot(){return Object.freeze({
  status:complete&&batches>0&&pending===0?'D1_METADATA_OBSERVED':'D1_METADATA_INCOMPLETE',
  batches,statements,rowsRead,rowsWritten,maxObservedDatabaseBytes,pending,retried,
  researchOnly:true,verified:false,executionAuthorized:false,storageAuthorized:false,
  // No provider CPU, account-wide storage, remaining quota or future upper bound is measured here.
  additionalProviderCalls:0
 })}});
}

return {createIsolatedD1Meter};
})();

// research/note-cloud-metered-runtime.mjs
const __ieum_module_11=(()=>{
// IEUM INVEST — 박정호 / AI assistance 이음.
// Trusted isolated runtime with the previously validated D1 result meter.
// No deployment, provision, live request, or quota authorization here.
const {openSyntheticCloudRuntime}=__ieum_module_9;
const {createIsolatedD1Meter}=__ieum_module_10;
const blocked=()=>new Response(JSON.stringify({status:'WAIT',reason:'ISOLATED_BINDING_CHANGED',researchOnly:true,storageAuthorized:false}),{status:503,headers:{'Content-Type':'application/json','Cache-Control':'no-store'}});
async function openMeteredNoteRuntime({env,portfolioWorker,syntheticOnly=false,sandboxAuthorized=false}={}){
 if(syntheticOnly!==true||sandboxAuthorized!==true||!env||typeof env!=='object')throw Error('RESEARCH_ONLY');
 const raw=env.IEUM_NOTE_DB;
 const stable=()=>raw&&env.IEUM_NOTE_DB===raw&&env.DB!==raw;
 if(!stable())throw Error('ISOLATED_BINDING');
 const checked={prepare(sql){if(!stable())throw Error('ISOLATED_BINDING');return raw.prepare(sql)},async batch(stmts){if(!stable())throw Error('ISOLATED_BINDING');return raw.batch(stmts)}};
 const meter=createIsolatedD1Meter(checked,{syntheticOnly:true,sandboxAuthorized:true});
 // Forward live trusted environment changes to existing runtime guards; never mask a DB alias.
 const mapped=new Proxy(Object.create(null),{get(_,key){return key==='IEUM_NOTE_DB'?(stable()?meter.binding:undefined):env[key]}});
 const runtime=await openSyntheticCloudRuntime({env:mapped,portfolioWorker,syntheticOnly:true,sandboxAuthorized:true});
 return Object.freeze({
  async handle(req){if(!stable())return blocked();return runtime.handle(req)},
  // Trusted test caller only. Never add these metrics to the existing HTTP response.
  snapshot(){return meter.snapshot()}
 });
}

return {openMeteredNoteRuntime};
})();

// research/note-staging/worker.mjs
const __ieum_module_12=(()=>{
// IEUM INVEST — 박정호 / AI assistance 이음.
// Disabled-by-default isolated provider acceptance candidate. No market or production bindings.
const portfolioWorker=__ieum_module_0.default;
const {provisionSyntheticCloudVault}=__ieum_module_9;
const {openMeteredNoteRuntime}=__ieum_module_11;
const {createIsolatedD1Meter}=__ieum_module_10;
const stageId='ieum-note-stage-20270101',owner='ieum-stage-fixture';
const origin='https://pdk7101.github.io';
const note={id:'stage-fixture-only',title:'Synthetic staging fixture',body:'Not actual investment data',createdAt:'2027-01-01T00:00:00.000Z',category:'memo'};
const output=(status,body)=>new Response(JSON.stringify(body),{status,headers:{'Content-Type':'application/json','Cache-Control':'no-store'}});
const wait=(reason='STAGE_UNAVAILABLE')=>output(503,{status:'WAIT',reason,researchOnly:true,executionAuthorized:false});
async function emptyBody(req){
 if(req.body===null)return true;
 // Some clients send an explicitly empty POST stream instead of null.
 const reader=req.body.getReader();
 try{
  for(let i=0;i<2;i++){const {done,value}=await reader.read();if(done)return true;if(value?.byteLength)return false}
  return false;
 }finally{try{await reader.cancel()}catch{}reader.releaseLock()}
}
const __default={async fetch(req,env){
 let phase='REQUEST';
 try{
  const path=new URL(req.url),preflight=path.pathname==='/ieum-note-stage/preflight';
  if(req.method!=='POST'||(!preflight&&path.pathname!=='/ieum-note-stage/once')||path.search)return wait('REQUEST');
  if(!preflight&&env.IEUM_STAGE_ENABLED!=='true')return wait('DISABLED');
  if(env.DB||env.IEUM_NOTE_DB||env.PORTFOLIO_SYNC_TOKEN)return wait('ISOLATION');
  phase='CONFIG';
  const db=env.IEUM_STAGE_DB,key=env.IEUM_STAGE_KEY,token=env.IEUM_STAGE_TOKEN;
  if(!db||typeof key!=='string'||!(/^[a-f0-9]{64}$/).test(key)||typeof token!=='string'||!(/^[a-f0-9]{64}$/).test(token)||key===token||!req.headers.get('Authorization'))return wait('CONFIG');
  // Reuse the previously verified in-process owner auth, before any DB call.
  phase='AUTH';
  const authorization=req.headers.get('Authorization');
  const auth=await portfolioWorker.fetch(new Request('https://note-auth.invalid/owner/capabilities',{headers:{Origin:origin,Authorization:authorization}}),{PORTFOLIO_SYNC_TOKEN:token});
  if(auth.status!==200)return output(401,{status:'WAIT'});
  const capability=await auth.json();if(capability?.schema!=='v17-owner-write-capability'||capability.enabled!==false)return wait('AUTH');
  phase='BODY';
  if(!await emptyBody(req))return wait('BODY');
  if(preflight)return output(200,{status:'STAGING_PREFLIGHT_READY',enabled:env.IEUM_STAGE_ENABLED==='true',providerCalls:0,researchOnly:true,executionAuthorized:false});
  phase='CLAIM';
  const meter=createIsolatedD1Meter(db,{syntheticOnly:true,sandboxAuthorized:true});
  // The exact marker exists only in the new staging DB. Claim atomically; never auto-retry a partial trial.
  const claim=await meter.binding.batch([meter.binding.prepare('UPDATE ieum_note_stage_marker SET claimed=1 WHERE id=? AND claimed=0').bind(stageId)]);
  if(claim?.length!==1||claim[0]?.success!==true||claim[0].meta?.changes!==1||meter.snapshot().status!=='D1_METADATA_OBSERVED')return wait('CLAIM');
  const trusted={IEUM_NOTE_DB:meter.binding,IEUM_NOTE_VAULT_OWNER:owner,IEUM_NOTE_VAULT_KEY_HEX:key,PORTFOLIO_SYNC_TOKEN:token,IEUM_NOTE_OWNER_RESEARCH_ENABLED:'true',IEUM_NOTE_CLOUD_RESEARCH_ENABLED:'true'};
  const opts={env:trusted,portfolioWorker,syntheticOnly:true,sandboxAuthorized:true};
  // Explicit authenticated one-shot staging acceptance only; never a general journal route.
  phase='PROVISION';
  await provisionSyntheticCloudVault({...opts,confirmEmpty:true});
  phase='OPEN';
  const runtime=await openMeteredNoteRuntime(opts);
  const send=(runtime,action,args)=>runtime.handle(new Request('https://note-auth.invalid/owner/notes-research',{method:'POST',headers:{Origin:origin,Authorization:authorization,'Content-Type':'application/json'},body:JSON.stringify({action,args})}));
  phase='SAVE';
  const saved=await (await send(runtime,'save',{note,expectedRevision:0})).json();
  if(saved?.status!=='LOCAL_NOTE_SAVED')return wait('SAVE');
  phase='READ';
  const independent=await openMeteredNoteRuntime(opts);
  const list=await (await send(independent,'list',{})).json();
  if(list?.status!=='NOTE_LIST_READY'||list.total!==1||list.items?.[0]?.id!==note.id)return wait('READ');
  phase='METRICS';
  const metrics=meter.snapshot();if(metrics.status!=='D1_METADATA_OBSERVED')return wait('METRICS');
  return output(200,{status:'STAGING_FIXTURE_OBSERVED',metrics,researchOnly:true,executionAuthorized:false});
 }catch{return wait(phase)}
}};

return {default:__default};
})();
export default __ieum_module_12.default;
