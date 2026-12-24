// BEGIN V17_HISTORY_BUDGET_RUNTIME (verified for parity in CI)
const historyBudgetRuntime=(()=>{
const FRESH=15*60*1000, REVIEW=30*86400000;
const int=n=>Number.isSafeInteger(n)&&n>=0;
const pos=n=>int(n)&&n>0;
const key=s=>typeof s==='string'&&/^[A-Za-z0-9:_-]{1,80}$/.test(s);
const fresh=(t,now,age=FRESH)=>int(t)&&int(now)&&t<=now&&now-t<=age;
const day=t=>new Date(t).toISOString().slice(0,10);
const limits=['accountStorageBytes','databaseStorageBytes','rowsReadPerDay','rowsWrittenPerDay','workerRequestsPerDay','workerCpuMsPerInvocation','d1QueriesPerInvocation'];
const usage=['rowsRead','rowsWritten','workerRequests'];
// One previously executed query's metadata, not a new query or an account-level usage total.
function normalizeExistingD1Meta({accountScope,databaseScope,observedAt,meta,verified=false}={}){
 if(!key(accountScope)||!key(databaseScope)||!int(observedAt)||verified!==true||!int(meta?.size_after)||!int(meta?.rows_read)||!int(meta?.rows_written))return null;
 return {accountScope,databaseScope,observedAt,verified:true,source:'existing_d1_query_meta',usedBytes:meta.size_after,queryRowsRead:meta.rows_read,queryRowsWritten:meta.rows_written,accountUsageVerified:false};
}
const fail=reason=>({status:'blocked',reason,nonStorageBudgetConfirmed:false,storageFits:null,sample:null,eligible:false,automaticPaidRequest:false,actualQueries:0});
function evaluateCloudflareBudget({scope,now,policy,account,measurement,estimate,action='collect'}={}){
 if(!key(scope?.accountScope)||!key(scope?.databaseScope)||!int(now)||now>8640000000000000||!['collect','cleanup'].includes(action))return fail('measurement_unconfirmed');
 const {accountScope,databaseScope}=scope;
 // Reviewed quota values are independent from observed usage, not assumed from public pricing.
 if(policy?.accountScope!==accountScope||policy.plan!=='workers_free'||policy.reviewed!==true||!fresh(policy.reviewedAt,now,REVIEW)||!limits.every(k=>pos(policy.limits?.[k])))return fail('free_plan_or_policy_unconfirmed');
 if(account?.accountScope!==accountScope||account.plan!=='workers_free'||account.verified!==true||account.scopeKind!=='entire_account'||account.upperBoundIncludesReserved!==true||!fresh(account.observedAt,now)||!fresh(account.usageThrough,now)||account.usageThrough>account.observedAt||account.utcDay!==day(now)||day(account.usageThrough)!==day(now)||!int(account.storageBytes)||!usage.every(k=>int(account[k])))return fail('account_usage_unconfirmed');
 if(measurement?.accountScope!==accountScope||measurement.databaseScope!==databaseScope||measurement.verified!==true||!['existing_d1_query_meta','reviewed_dashboard_measurement'].includes(measurement.source)||!fresh(measurement.observedAt,now)||!int(measurement.usedBytes)||measurement.usedBytes>account.storageBytes)return fail('database_measurement_unconfirmed');
 if(estimate?.action!==action||estimate.accountScope!==accountScope||estimate.databaseScope!==databaseScope||estimate.conservativeUpperBound!==true||!fresh(estimate.reviewedAt,now)||!usage.every(k=>int(estimate[k]))||!int(estimate.storageGrowthBytes)||!pos(estimate.workerCpuMs)||!pos(estimate.d1Queries)||!pos(estimate.rowsWritten)||action==='collect'&&!pos(estimate.storageGrowthBytes))return fail('operation_cost_unconfirmed');
 const l=policy.limits;
 const remaining={rowsRead:l.rowsReadPerDay-account.rowsRead,rowsWritten:l.rowsWrittenPerDay-account.rowsWritten,workerRequests:l.workerRequestsPerDay-account.workerRequests};
 const accountFree=l.accountStorageBytes-account.storageBytes,dbFree=l.databaseStorageBytes-measurement.usedBytes;
 // Report an effective database ceiling that honors BOTH account and per-database headroom.
 // Do not use a single DB measurement as overall free storage, nor assume deletion reclaims physical bytes.
 const headroom=Math.max(0,Math.min(accountFree,dbFree));
 const effectiveCapacity=measurement.usedBytes+headroom;
 if(!int(effectiveCapacity)||effectiveCapacity===0)return fail('database_measurement_unconfirmed');
 const sample={scope:databaseScope,at:Math.min(account.usageThrough,measurement.observedAt),verified:true,usedBytes:measurement.usedBytes,capacityBytes:effectiveCapacity};
 const exhausted=usage.filter(k=>remaining[k]<estimate[k]);
 if(estimate.workerCpuMs>l.workerCpuMsPerInvocation)exhausted.push('workerCpuMs');
 if(estimate.d1Queries>l.d1QueriesPerInvocation)exhausted.push('d1Queries');
 // A zero-growth cleanup may be planned at a full database, but cannot repair exhausted read/write quotas.
 const storageFits=estimate.storageGrowthBytes<=headroom&&((accountFree>=0&&dbFree>=0)||action==='cleanup'&&estimate.storageGrowthBytes===0);
 const nonStorageBudgetConfirmed=exhausted.length===0;
 return {status:nonStorageBudgetConfirmed&&storageFits?'eligible':'blocked',reason:!nonStorageBudgetConfirmed?'usage_budget_exhausted':!storageFits?'storage_capacity':'ok',nonStorageBudgetConfirmed,storageFits,sample,remaining,exhausted,accountFreeBytes:Math.max(0,accountFree),databaseFreeBytes:Math.max(0,dbFree),eligible:nonStorageBudgetConfirmed&&storageFits,automaticPaidRequest:false,actualQueries:0};
}
const HISTORY_OPERATIONS=Object.freeze({KR_BACKFILL:{calls:1,provider:'KRX'},KR_REGISTERED_WRITE:{calls:0,provider:null},US_DAILY:{calls:6,provider:'ALPACA'},KR_REPAIR_META_CLEANUP:{calls:0,provider:null,action:'cleanup'}});
function historyBudgetDecision(env,operation,now){
 const deny=reason=>({eligible:false,reason,operation});
 const spec=Object.hasOwn(HISTORY_OPERATIONS,operation)?HISTORY_OPERATIONS[operation]:null;
 if(!spec)return deny('operation_unconfirmed');
 let proof;try{proof=JSON.parse(env.V17_HISTORY_BUDGETS||'{}')[operation];}catch(_){return deny('measurement_unconfirmed');}
 if(!proof||proof.schema!=='v17-history-operation-budget'||proof.operation!==operation||typeof proof.reservationId!=='string'||!/^[A-Za-z0-9:_-]{8,80}$/.test(proof.reservationId)||proof.scope?.accountScope!==env.V17_HISTORY_ACCOUNT_SCOPE||proof.scope?.databaseScope!==env.V17_HISTORY_DATABASE_SCOPE)return deny('measurement_unconfirmed');
 const action=spec.action||'collect';
 if(spec.calls){
  if(proof.statusLedgerCostIncluded!==true)return deny('operation_cost_unconfirmed');
  const p=proof.provider;
  if(p?.name!==spec.provider||p.verifiedFree!==true||p.rateLimited!==false||!Number.isSafeInteger(p.observedAt)||p.observedAt>now||now-p.observedAt>15*60000||!Number.isSafeInteger(p.remaining)||p.remaining<spec.calls)return deny(p?.rateLimited===true?'rate_limited':'provider_capacity_unconfirmed');
 }
 const decision=evaluateCloudflareBudget({scope:proof.scope,policy:proof.policy,account:proof.account,measurement:proof.measurement,estimate:proof.estimate,action,now});
 if(!decision.eligible)return deny(decision.reason);
 // Reserve room even for the claim ledger's own metadata write.
 if(action==='cleanup'&&proof.estimate.storageGrowthBytes===0)return deny('operation_cost_unconfirmed');
 // A conservative 10% margin is a project policy, not a provider quota.
 const l=proof.policy.limits,a=proof.account,e=proof.estimate,m=proof.measurement;
 if(action==='collect'&&[ [a.storageBytes+e.storageGrowthBytes,l.accountStorageBytes],[m.usedBytes+e.storageGrowthBytes,l.databaseStorageBytes] ].some(([used,limit])=>used>limit*0.9))return deny('storage_headroom');
 if([ [a.rowsRead+e.rowsRead,l.rowsReadPerDay],[a.rowsWritten+e.rowsWritten,l.rowsWrittenPerDay],[a.workerRequests+e.workerRequests,l.workerRequestsPerDay] ].some(([used,limit])=>used>limit*0.9))return deny('usage_budget_exhausted');
 return {eligible:true,reason:'ok',operation,reservationId:proof.reservationId,...(spec.calls?{providerObservedAt:proof.provider.observedAt}:{})};
}
// Do not expose the attestation, reservation identifier, scoped IDs, or account counters to clients.
function publicHistoryBudget(decision){return {operation:decision.operation,eligible:decision.eligible,reason:decision.reason};}
return {historyBudgetDecision,publicHistoryBudget};
})();
// END V17_HISTORY_BUDGET_RUNTIME
// Persist only the last real provider restriction for each protected operation.
const HISTORY_RATE_TABLE='CREATE TABLE IF NOT EXISTS v17_history_rate_limit (operation TEXT PRIMARY KEY, observed_at INTEGER NOT NULL)';
async function readHistoryRateLimit(db,operation){
 // A missing table on a pre-upgrade database is explicitly distinguished from a read failure.
 const exists=await db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='v17_history_rate_limit'").all();
 if(!Array.isArray(exists.results))throw Error('rate_status_unconfirmed');
 if(!exists.results.length)return null;
 const res=await db.prepare('SELECT observed_at FROM v17_history_rate_limit WHERE operation=?').bind(operation).all();
 if(!Array.isArray(res.results)||res.results.length>1||res.results.length&&!Number.isSafeInteger(res.results[0].observed_at))throw Error('rate_status_unconfirmed');
 return res.results[0]?.observed_at??null;
}
async function noteHistoryRateLimit(db,operation,now){
 await db.prepare(HISTORY_RATE_TABLE).run();
 await db.prepare('INSERT INTO v17_history_rate_limit(operation,observed_at) VALUES(?,?) ON CONFLICT(operation) DO UPDATE SET observed_at=MAX(observed_at,excluded.observed_at)').bind(operation,now).run();
}
async function historyRateDecision(env,review){
 if(!['KR_BACKFILL','US_DAILY'].includes(review.operation))return review;
 try{
  const last=await readHistoryRateLimit(env.DB,review.operation);
  if(last!==null&&(!review.eligible||!Number.isSafeInteger(review.providerObservedAt)||review.providerObservedAt<=last))return {eligible:false,operation:review.operation,reason:'rate_limited'};
  return review;
 }catch(_){return {eligible:false,operation:review.operation,reason:'rate_status_unconfirmed'};}
}
// Single-use attestation across concurrent invocations within this database.
async function claimHistoryBudget(env,decision,now){
 if(!decision.eligible)return false;
 if(!(await historyRateDecision(env,decision)).eligible)return false;
 await env.DB.prepare('CREATE TABLE IF NOT EXISTS v17_history_budget_claim (id TEXT PRIMARY KEY, claimed_at INTEGER NOT NULL)').run();
 const claim=await env.DB.prepare('INSERT OR IGNORE INTO v17_history_budget_claim(id,claimed_at) VALUES(?,?)').bind(decision.operation+':'+decision.reservationId,now).run();
 return claim?.meta?.changes===1;
}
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
 console.log('KR_HISTORY_BACKFILL',expected,page,saved.accepted,saved.conflicts);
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
 if(!plan.request.length)return true;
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
 console.log('KR_HISTORY_TARGETED_SAVED',expected,saved.accepted,saved.conflicts,body.errors.length);
 // Record bounded, sanitized provider outcomes, never prices or credentials.
 for(const e of body.errors.slice(0,2)){
  const reason=['empty','timeout','http_401','http_403','http_429','unavailable'].includes(e?.reason)?e.reason:'unknown';
  console.log('KR_HISTORY_TARGETED_REASON',allowed.has(e?.day)?e.day:'unknown',reason);
 }
 return body.errors.every(e=>e?.reason==='empty');
}
// Isolated KR daily history storage. No portfolio or order writes.
const krHistoryPositive=n=>typeof n==='number'&&Number.isFinite(n)&&n>0;
function validateKRBar(row,expected){
 if(!row||typeof expected!=='string'||!/^\d{8}$/.test(expected)||!/^\d{8}$/.test(row.date)||row.date>expected||!/^\d{8}$/.test(String(row.date)))return null;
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
 for(let i=0;i<bars.length;i+=50)await db.batch(bars.slice(i,i+50).map(b=>db.prepare('INSERT INTO kr_daily_history_v17(symbol,trade_date,open,high,low,close,volume) VALUES(?,?,?,?,?,?,?) ON CONFLICT(symbol,trade_date) DO NOTHING').bind(b.symbol,b.date,b.open,b.high,b.low,b.close,b.volume)));
 return {accepted:bars.length,conflicts:conflicts.size};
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
 try{
  if(env.V17_HISTORY_BUDGET_GUARD==='true'){
   const review=historyBudgetRuntime.historyBudgetDecision(env,'KR_REGISTERED_WRITE',now);
   if(p.registeredHistoryRows?.length&&review.eligible&&await claimHistoryBudget(env,review,now))await storeRegisteredKRHistory(env,plan,p,now);
   else if(p.registeredHistoryRows?.length)console.log('KR_REGISTERED_HISTORY_DEFER',review.eligible?'reservation_used':review.reason);
  }else await storeRegisteredKRHistory(env,plan,p,now);
 }catch(_){console.log('KR_REGISTERED_HISTORY_UNAVAILABLE');}
 return {requested:plan.instruments.length,validated:rows.length,candidateMatched:rows.filter(q=>q.date===p.asOfCandidate).length};
}
// Independent, venue-keyed history. Never rewrite the legacy symbol-only table.
const REGISTERED_KR_TABLE='CREATE TABLE IF NOT EXISTS kr_registered_history_v17 (id TEXT NOT NULL, trade_date TEXT NOT NULL, open REAL NOT NULL, high REAL NOT NULL, low REAL NOT NULL, close REAL NOT NULL, volume INTEGER NOT NULL, PRIMARY KEY(id,trade_date))';
async function storeRegisteredKRHistory(env,plan,p,now,allowedDates=null){
 if(env.KR_HISTORY_SCHEDULED_AUTHORIZED!=='true'||!Array.isArray(p.registeredHistoryRows))return;
 if(p.registeredHistoryRows.length>300)throw Error('registered_history_limit');
 const allowed=new Set(plan.instruments.map(i=>'KR:'+i.venue+':'+i.symbol)),unique=new Map(),conflicts=new Set();
 for(const row of p.registeredHistoryRows){
  if(!row||row.id!=='KR:'+row.venue+':'+row.code||!allowed.has(row.id))continue;
  const b=validateKRBar(row,p.asOfCandidate);
  if(!b||allowedDates&&!allowedDates.has(b.date))continue;
  const day=Date.parse(isoDay(b.date)+'T00:00:00+09:00');
  if(!Number.isFinite(day)||day>now||now-day>(allowedDates?101:14)*86400000)continue;
  const k=row.id+':'+b.date,v={id:row.id,...b};
  if(unique.has(k)&&JSON.stringify(unique.get(k))!==JSON.stringify(v))conflicts.add(k);
  else unique.set(k,v);
 }
 for(const k of conflicts)unique.delete(k);
 if(!unique.size)return;
 const db=env.DB;
 await db.prepare(REGISTERED_KR_TABLE).run();
 await db.prepare('CREATE INDEX IF NOT EXISTS kr_registered_history_date_v17 ON kr_registered_history_v17(trade_date)').run();
 const bars=[...unique.values()];
 for(let i=0;i<bars.length;i+=50)await db.batch(bars.slice(i,i+50).map(b=>db.prepare('INSERT INTO kr_registered_history_v17(id,trade_date,open,high,low,close,volume) VALUES(?,?,?,?,?,?,?) ON CONFLICT(id,trade_date) DO NOTHING').bind(b.id,b.date,b.open,b.high,b.low,b.close,b.volume)));
}
// One optional backfill request per KST calendar day. Never request the legacy
// six ETFs here: the established exact-date repair continues to own those rows.
function registeredRepairSelection(plan,sessions,stored,attempts){
 const known=new Set(stored.map(r=>r.id+':'+r.trade_date));
 const recent=new Set(attempts.map(r=>r.venue+':'+r.trade_date));
 const groups=new Map();
 for(const i of plan.instruments){
  if(i.venue==='KRX-ETF'&&REPAIR_SYMBOLS.includes(i.symbol))continue;
  if(!groups.has(i.venue))groups.set(i.venue,new Set());
  groups.get(i.venue).add(i.symbol);
 }
 for(const date of [...sessions].reverse())for(const venue of [...groups.keys()].sort()){
  if(recent.has(venue+':'+date))continue;
  const symbols=[...groups.get(venue)].filter(symbol=>!known.has('KR:'+venue+':'+symbol+':'+date)).sort();
  if(symbols.length)return {date,venue,symbols};
 }
 return null;
}
async function registeredKRBackfill(env,plan,expected,sessions,now){
 if(env.KR_REGISTERED_BACKFILL_AUTHORIZED!=='true'||env.KR_HISTORY_BACKFILL_AUTHORIZED!=='true'||env.KR_HISTORY_SCHEDULED_AUTHORIZED!=='true')return 'disabled';
 if(!Array.isArray(plan?.instruments)||plan.instruments.length>100||JSON.stringify(sessions)!==JSON.stringify(repairSessions(expected)))return 'calendar_unconfirmed';
 let review=historyBudgetRuntime.historyBudgetDecision(env,'KR_BACKFILL',now);
 if(!review.eligible)return review.reason;
 review=await historyRateDecision(env,review);
 if(!review.eligible)return review.reason;
 const today=new Date(now+9*3600000).toISOString().slice(0,10).replaceAll('-','');
 if(!sessions||expected>today)return 'calendar_unconfirmed';
 const db=env.DB,cfg=quoteConfig(env,'krx');
 if(!cfg?.service?.fetch)return 'service_unavailable';
 // Claim ledger is separate from investment and historical bar data. Atomic
 // INSERT prevents concurrent cron invocations from spending a second request.
 await db.prepare('CREATE TABLE IF NOT EXISTS kr_registered_repair_attempt_v17 (day TEXT PRIMARY KEY, venue TEXT NOT NULL, trade_date TEXT NOT NULL)').run();
 const prior=await db.prepare('SELECT day FROM kr_registered_repair_attempt_v17 WHERE day=?').bind(today).all();
 if(!Array.isArray(prior.results)||prior.results.length)return 'daily_limit';
 const start=new Date(now+9*3600000-7*86400000).toISOString().slice(0,10).replaceAll('-','');
 const attempts=await db.prepare('SELECT venue,trade_date FROM kr_registered_repair_attempt_v17 WHERE day>=? ORDER BY day DESC LIMIT 8').bind(start).all();
 await db.prepare(REGISTERED_KR_TABLE).run();
 await db.prepare('CREATE INDEX IF NOT EXISTS kr_registered_history_date_v17 ON kr_registered_history_v17(trade_date)').run();
 const stored=await db.prepare('SELECT id,trade_date FROM kr_registered_history_v17 WHERE trade_date>=? AND trade_date<=? LIMIT 4001').bind(sessions[0],expected).all();
 if(!Array.isArray(stored.results)||stored.results.length>4000||!Array.isArray(attempts.results))return 'inventory_limit';
 const selection=registeredRepairSelection(plan,sessions,stored.results,attempts.results);
 if(!selection)return 'complete_or_cooldown';
 const claim=await db.prepare('INSERT OR IGNORE INTO kr_registered_repair_attempt_v17(day,venue,trade_date) VALUES(?,?,?)').bind(today,selection.venue,selection.date).run();
 if(claim?.meta?.changes!==1)return 'daily_limit';
 if(!await claimHistoryBudget(env,review,now))return 'reservation_used';
 const response=await cfg.service.fetch(new Request(cfg.url+'/api/krx-registered-history-repair',{method:'POST',redirect:'manual',headers:{Origin:ORIGIN,Authorization:'Bearer '+cfg.token,'Content-Type':'application/json',Accept:'application/json'},body:JSON.stringify(selection)}));
 if(!response.ok){if(response.status===429){await noteHistoryRateLimit(env.DB,'KR_BACKFILL',Date.now());return 'http_429';}return 'service_http';}
 const p=await response.json();
 if(p?.schema!=='krx-registered-history-repair-v17'||p.date!==selection.date||p.venue!==selection.venue||JSON.stringify(p.symbols)!==JSON.stringify(selection.symbols)||p.requests!==1||!Array.isArray(p.rows)||p.rows.length>selection.symbols.length)return 'invalid_response';
 if(p.status!=='ok'){if(p.status==='http_429')await noteHistoryRateLimit(env.DB,'KR_BACKFILL',Date.now());return ['empty','http_401','http_403','http_429','unavailable'].includes(p.status)?p.status:'invalid_response';}
 if(!p.rows.length||new Set(p.rows.map(q=>q?.id)).size!==p.rows.length||p.rows.some(q=>q?.date!==selection.date||q?.venue!==selection.venue||q?.id!=='KR:'+selection.venue+':'+q?.code||!selection.symbols.includes(q?.code)||!validateKRBar(q,expected)))return 'invalid_response';
 await storeRegisteredKRHistory(env,{instruments:selection.symbols.map(symbol=>({venue:selection.venue,symbol}))},{asOfCandidate:expected,registeredHistoryRows:p.rows},now,new Set([selection.date]));
 return 'processed';
}
async function cleanupRegisteredRepairMetadata(env,now,blockedReason){
 if(env.KR_REGISTERED_REPAIR_CLEANUP_AUTHORIZED!=='true'||blockedReason!=='storage_capacity')return 'not_authorized';
 const review=historyBudgetRuntime.historyBudgetDecision(env,'KR_REPAIR_META_CLEANUP',now);
 if(!review.eligible)return review.reason;
 if(!await claimHistoryBudget(env,review,now))return 'reservation_used';
 const cutoff=new Date(now+9*3600000-100*86400000).toISOString().slice(0,10).replaceAll('-','');
 // No raw price, portfolio, registry, or position table is eligible.
 const result=await env.DB.prepare('DELETE FROM kr_registered_repair_attempt_v17 WHERE day IN (SELECT day FROM kr_registered_repair_attempt_v17 WHERE day<? ORDER BY day LIMIT 30)').bind(cutoff).run();
 return Number.isSafeInteger(result?.meta?.changes)?'remeasure_required':'unavailable';
}
async function readRegisteredKRHistory(db,now=Date.now()){
 const start=new Date(now-100*86400000).toISOString().slice(0,10).replaceAll('-','');
 const end=new Date(now+9*3600000).toISOString().slice(0,10).replaceAll('-','');
 const res=await db.prepare('SELECT id,trade_date AS date,open,high,low,close,volume FROM kr_registered_history_v17 WHERE trade_date>=? AND trade_date<=? ORDER BY trade_date DESC LIMIT 8001').bind(start,end).all();
 if(!Array.isArray(res.results)||res.results.length>8000)throw Error('registered_history_read_limit');
 const byId={};
 for(const {id,...q} of res.results){
  const match=/^KR:(KRX-ETF|KOSPI|KOSDAQ):([0-9A-Z]{6})$/.exec(id);
  if(!match||!validateKRBar({...q,code:match[2]},end))continue;
  const list=byId[id]||(byId[id]=[]);
  if(list.length<60)list.push({...q,code:match[2]});
 }
 for(const list of Object.values(byId))list.reverse();
 return byId;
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
   let byId={};
   try{byId=await readRegisteredKRHistory(env.DB);}catch(_){/* Old deployment or unavailable new table: keep legacy history readable. */}
   const collectionBudget=[];
   if(env.KR_REGISTERED_BACKFILL_AUTHORIZED==='true')collectionBudget.push(historyBudgetRuntime.publicHistoryBudget(await historyRateDecision(env,historyBudgetRuntime.historyBudgetDecision(env,'KR_BACKFILL',Date.now()))));
   if(env.V17_HISTORY_BUDGET_GUARD==='true')collectionBudget.push(historyBudgetRuntime.publicHistoryBudget(historyBudgetRuntime.historyBudgetDecision(env,'KR_REGISTERED_WRITE',Date.now())));
   return reply(200,{schema:'kr-history-cache-v17',cachedOnly:true,calendarConfirmed:false,bySymbol,byId,...(collectionBudget.length?{collectionBudget}:{})});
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
export default {async scheduled(event,env,ctx){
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
  let body,status=200,usedUnified=false,registeredPlan=null;
  if(unified){
   try{
   const registry=await forwardQuote(new Request(ORIGIN+'/quote/watchlist'),env,'watchlist');
   if(!registry.ok)throw Error('unified_registry_unavailable');
   registeredPlan=krScheduledPlan(await registry.json());
   const plan=unifiedKRPlan(registeredPlan);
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
    console.log('KR_HISTORY_SCHEDULED',body.latestExpected,saved.accepted,saved.conflicts);
    console.log('KR_HISTORY_LATEST_DIAG',body.latestExpected,rows.filter(q=>q.date===body.latestExpected).length,Array.isArray(body.errors)?body.errors.length:-1);
    if(usedUnified&&env.KR_HISTORY_BACKFILL_AUTHORIZED==='true'&&body.historyRepair==='dates-v1'){
     const sessions=repairSessions(body.latestExpected);
     if(sessions){
      // Respect upstream rate limits and ETF authentication failures; retry
      // missing OHLCV independently of stock-market timeouts.
      const blocked=Array.isArray(body.errors)&&body.errors.some(e=>e?.status===429||e?.venue==='KRX-ETF'&&[401,403].includes(e.status));
      if(blocked)console.log('KR_HISTORY_TARGETED_DEFER',body.latestExpected);
      else{
       const legacySafe=await targetedKRHistory(env,body.latestExpected,sessions);
       // No new cron: only the existing 22:00 KST weekday slot, after the
       // original repair and only when current/legacy provider outcomes are safe.
       if(legacySafe&&p.hour==='22'&&registeredPlan&&Array.isArray(body.errors)&&body.errors.length===0&&env.KR_REGISTERED_BACKFILL_AUTHORIZED==='true'){
        try{
         const outcome=await registeredKRBackfill(env,registeredPlan,body.latestExpected,sessions,now);
         console.log('KR_REGISTERED_BACKFILL',outcome);
         if(outcome==='storage_capacity')console.log('KR_REGISTERED_REPAIR_CLEANUP',await cleanupRegisteredRepairMetadata(env,now,outcome));
        }
        catch(_){console.log('KR_REGISTERED_BACKFILL','unavailable');}
       }
      }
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
  if(!['/sync','/quote/valuation','/quote/daily','/quote/kr-history','/quote/kr-dynamic','/quote/watchlist'].includes(url.pathname)||url.search)return reply(404,{error:'path'});
  if(request.method==='OPTIONS')return new Response(null,{status:204,headers});
  if(request.method!=='GET')return reply(405,{error:'read_only'});
  const previewSecret=env.V17_PREVIEW_READ_TOKEN;
  if(typeof previewSecret!=='string'||previewSecret.length<32||previewSecret===env.PORTFOLIO_SYNC_TOKEN)return reply(503,{error:'preview_auth_not_configured'});
  if(!await authorized(request,{PORTFOLIO_SYNC_TOKEN:previewSecret}))return reply(401,{error:'authorization'});
  try{
   if(['/quote/kr-history','/quote/kr-dynamic'].includes(url.pathname))return readKRCache(url.pathname,request,env,reply);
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
