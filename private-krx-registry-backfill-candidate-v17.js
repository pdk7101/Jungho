/* Private, owner-authenticated KRX daily ETF data bridge.
 * This Worker is NOT a public market data service. Never cache, log or publish prices.
 * Cloudflare secrets: KRX_AUTH_KEY, KRX_VIEW_TOKEN (minimum 20 random characters).
 * The KRX API service must be authorized for personal use. Respect KRX terms.
 */
const ORIGIN='https://pdk7101.github.io';
const KRX_ENDPOINT='https://data-dbg.krx.co.kr/svc/apis/etp/etf_bydd_trd';
const FUNDS=[['reit','329200'],['sol','0167B0'],['robot','469070'],
 ['space','0131V0'],['sofr','455030'],['tr','278530']];
const EXTRA=[['biotech','0229F0'],['media','228810']];
const EXTRA_IDS=new Set(EXTRA.map(([id])=>id));
const CODE=new Map([...FUNDS,...EXTRA].map(([id,code])=>[code,id]));
function kst(date){
 return Object.fromEntries(new Intl.DateTimeFormat('en-CA',{
  timeZone:'Asia/Seoul',year:'numeric',month:'2-digit',day:'2-digit',
  hour:'2-digit',minute:'2-digit',hourCycle:'h23'
 }).formatToParts(date).map(x=>[x.type,x.value]));
}
function targetDay(){
 const p=kst(new Date()),m=Number(p.hour)*60+Number(p.minute);
 const t=new Date(p.year+'-'+p.month+'-'+p.day+'T12:00:00Z');
 if(m<990)t.setUTCDate(t.getUTCDate()-1);
 while([0,6].includes(t.getUTCDay()))t.setUTCDate(t.getUTCDate()-1);
 return t;
}
const int=v=>{const n=Number(v);return Number.isInteger(n)?n:null};
const numeric=v=>{
 if(v===null||v===undefined||String(v).trim()==='')return null;
 const n=Number(String(v).replace(/,/g,''));
 return Number.isFinite(n)?n:null;
};
const pos=v=>{const n=numeric(v);return n!==null&&n>0?n:null};
const nonNeg=v=>{const n=numeric(v);return n!==null&&n>=0?n:null};
function match(day,body){
 if(!Array.isArray(body?.OutBlock_1))throw Error('KRX 응답 형식 검증 실패');
 const rows=[];
 for(const r of body.OutBlock_1){
  const code=[r.ISU_SRT_CD,r.ISU_CD,r.ISU_SHORT_CD,r.SRT_CD]
   .filter(x=>x!==null&&x!==undefined)
   .map(x=>String(x).trim().toUpperCase().replace(/^A(?=[0-9A-Z]{6}$)/,''))
   .find(x=>CODE.has(x));
  if(!code)continue;
  if(String(r.BAS_DD??'').replace(/-/g,'')!==day)continue;
  const open=pos(r.TDD_OPNPRC),high=pos(r.TDD_HGPRC),low=pos(r.TDD_LWPRC),
   close=pos(r.TDD_CLSPRC),volume=nonNeg(r.ACC_TRDVOL);
  if(!open||!high||!low||!close||high<Math.max(open,close)||low>Math.min(open,close)||low>high)continue;
  rows.push({id:CODE.get(code),code,date:day,open,high,low,close,volume,
   officialMetrics:{nav:pos(r.NAV),marketCapKRW:pos(r.MKTCAP),
    assetsKRW:pos(r.INVSTASST_NETASST_TOTAMT),
    shares:pos(r.LIST_SHRS),tradingValueKRW:nonNeg(r.ACC_TRDVAL)}});
 }
 return rows;
}
function headers(origin){
 const h={'Content-Type':'application/json; charset=utf-8','Cache-Control':'private, no-store, max-age=0',
  'X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer','Vary':'Origin'};
 if(origin===ORIGIN){
  h['Access-Control-Allow-Origin']=ORIGIN;
  h['Access-Control-Allow-Headers']='Authorization, Content-Type';
  h['Access-Control-Allow-Methods']='GET, POST, OPTIONS';
  h['Access-Control-Max-Age']='600';
 }
 return h;
}
const reply=(status,body,origin)=>new Response(JSON.stringify(body),{status,headers:headers(origin)});
function tokenMatches(given,expected){
 if(typeof given!=='string'||typeof expected!=='string'||given.length!==expected.length||given.length<20)return false;
 // Fixed-work comparison does not leak the first differing character.
 let d=0;
 for(let i=0;i<given.length;i++)d|=given.charCodeAt(i)^expected.charCodeAt(i);
 return d===0;
}
async function daily(day,key,timeoutMs=12000){
 const response=await fetch(KRX_ENDPOINT+'?basDd='+day,{
  headers:{AUTH_KEY:key,Accept:'application/json'},
  signal:AbortSignal.timeout(timeoutMs)
 });
 if(!response.ok)throw Error('KRX HTTP '+response.status);
 return match(day,await response.json());
}
// Separate stock-market services may require their own KRX approval.
const STOCKS=[['hongah','003280','stk_bydd_trd'],['sensor','321370','ksq_bydd_trd']];
async function stockClose(id,code,service,days,key){
 for(const day of days){
  try{
   const r=await fetch('https://data-dbg.krx.co.kr/svc/apis/sto/'+service+'?basDd='+day,{
    headers:{AUTH_KEY:key,Accept:'application/json'},signal:AbortSignal.timeout(5000)
   });
   if(!r.ok)return {id,error:'KRX HTTP '+r.status+' · 주식 API 승인 또는 호출 상태 확인'};
   const data=await r.json();
   if(!Array.isArray(data?.OutBlock_1))return {id,error:'주식 API 응답 형식 또는 승인 확인'};
   const row=data.OutBlock_1.find(x=>
    [x.ISU_SRT_CD,x.ISU_CD,x.ISU_SHORT_CD,x.SRT_CD].some(v=>String(v??'').trim().replace(/^A(?=\\d{6}$)/,'')===code)&&
    (String(x.BAS_DD??'').replace(/-/g,'')===day));
   const close=pos(row?.TDD_CLSPRC);
   if(close)return {id,code,date:day,close};
  }catch(_){return {id,error:'주식 API 연결 또는 응답 확인 실패'};}
 }
 return {id,error:'최근 공식 종가 미확인'};
}
async function pageRows(page,key,latestOnly=false){
 const end=targetDay(),start=new Date(end);
 start.setUTCDate(start.getUTCDate()-(page*20));
 const dates=[];
 for(let i=0;i<(latestOnly?1:20);i++){
  const d=new Date(start);d.setUTCDate(d.getUTCDate()-i);
  if([0,6].includes(d.getUTCDay()))continue;
  dates.push(d.toISOString().slice(0,10).replace(/-/g,''));
 }
 // Limit parallel KRX calls to avoid bursts.
 const rows=[],errs=[];let cursor=0;
 const jobs=Array.from({length:3},async()=>{
  while(cursor<dates.length){
   const day=dates[cursor++];
   try{rows.push(...await daily(day,key));}
   catch(err){console.log('KRX_HISTORY_UPSTREAM_FAILURE',day,err?.name==='TimeoutError'||err?.name==='AbortError'?'timeout':/^KRX HTTP [0-9]{3}$/.test(String(err?.message))?String(err.message):'network_or_schema');errs.push({day,reason:/^KRX HTTP (401|403|429)$/.test(String(err.message))?
    String(err.message):'KRX 자료 확인 실패'});}
  }
 });
 await Promise.all(jobs);
 return {rows:rows.sort((a,b)=>a.date.localeCompare(b.date)),errors:errs,
  latestExpected:end.toISOString().slice(0,10).replace(/-/g,'')};
}
// v17 dynamic daily-close route, independent of the existing history route.
// Authorized private request only: no database, public storage, or shared price cache.
const MARKETS=Object.freeze({'KRX-ETF':'etp/etf_bydd_trd','KOSPI':'sto/stk_bydd_trd','KOSDAQ':'sto/ksq_bydd_trd'});
function dynamicPlan(input){
 if(!input||Object.keys(input).join(',')!=='instruments'||!Array.isArray(input.instruments)||input.instruments.length<1||input.instruments.length>100)throw Error('invalid_request');
 const groups=new Map();
 for(const i of input.instruments){
  if(!i||Object.keys(i).sort().join(',')!=='symbol,venue'||!Object.hasOwn(MARKETS,i.venue)||typeof i.symbol!=='string'||!/^[0-9A-Z]{6}$/.test(i.symbol))throw Error('invalid_request');
  if(!groups.has(i.venue))groups.set(i.venue,new Set());
  groups.get(i.venue).add(i.symbol);
 }
 return [...groups].map(([venue,codes])=>({venue,codes:[...codes].sort()}));
}
function candidateDays(now=new Date()){
 // After 16:30 KST try today's official rows; missing rows fall back to dated prior closes.
 // Candidate dates are not proof of an exchange session.
 const p=kst(now),d=new Date(p.year+'-'+p.month+'-'+p.day+'T12:00:00Z');
 if(Number(p.hour)*60+Number(p.minute)<990)d.setUTCDate(d.getUTCDate()-1);
 const days=[];
 while(days.length<3){if(![0,6].includes(d.getUTCDay()))days.push(d.toISOString().slice(0,10).replace(/-/g,''));d.setUTCDate(d.getUTCDate()-1);}
 return days;
}
function extractDynamic(group,day,body){
 if(!Array.isArray(body?.OutBlock_1))throw Error('invalid_response');
 const wanted=new Set(group.codes),found=new Map(),ambiguous=new Set();
 for(const r of body.OutBlock_1){
  const code=[r.ISU_SRT_CD,r.ISU_CD,r.ISU_SHORT_CD,r.SRT_CD].map(x=>String(x??'').trim().toUpperCase().replace(/^A(?=[0-9A-Z]{6}$)/,'')).find(x=>wanted.has(x));
  // For the new route require a matching source date, never assume a requested date was returned.
  if(!code||String(r.BAS_DD??'').replace(/-/g,'')!==day)continue;
  const close=pos(r.TDD_CLSPRC);
  if(!close||ambiguous.has(code))continue;
  if(found.has(code)&&found.get(code).close!==close){found.delete(code);ambiguous.add(code);continue;}
  found.set(code,{id:'KR:'+group.venue+':'+code,venue:group.venue,symbol:code,date:day,close,currency:'KRW',source:'KRX 공식 일별매매정보'});
 }
 return [...found.values()];
}
// Use the same official stock response for OHLCV and valuation, with no extra provider call.
function stockHistoryRows(group,day,body){
 if(!Array.isArray(body?.OutBlock_1))throw Error('invalid_response');
 const service=MARKETS[group.venue]?.split('/').at(-1);
 const wanted=STOCKS.filter(([,code,s])=>s===service&&group.codes.includes(code));
 const rows=[],seen=new Map(),conflicts=new Set();
 for(const r of body.OutBlock_1){
  const match=wanted.find(([,code])=>[r.ISU_SRT_CD,r.ISU_CD,r.ISU_SHORT_CD,r.SRT_CD].some(v=>String(v??'').trim().replace(/^A(?=[0-9A-Z]{6}$)/,'')===code));
  if(!match||String(r.BAS_DD??'').replace(/-/g,'')!==day)continue;
  const open=pos(r.TDD_OPNPRC),high=pos(r.TDD_HGPRC),low=pos(r.TDD_LWPRC),close=pos(r.TDD_CLSPRC),volume=nonNeg(r.ACC_TRDVOL);
  if(!open||!high||!low||!close||!Number.isSafeInteger(volume)||high<Math.max(open,close)||low>Math.min(open,close)||low>high)continue;
  const row={id:match[0],code:match[1],date:day,open,high,low,close,volume};
  if(seen.has(row.code)&&JSON.stringify(seen.get(row.code))!==JSON.stringify(row))conflicts.add(row.code);else seen.set(row.code,row);
 }
 for(const [code,row] of seen)if(!conflicts.has(code))rows.push(row);
 return rows;
}
// Collect only newly registered symbols from the existing authenticated response.
function registeredHistoryRows(group,day,body){
 if(!Array.isArray(body?.OutBlock_1))throw Error('invalid_response');
 const known=new Set([...CODE.keys(),...STOCKS.map(([,code])=>code)]);
 const wanted=new Set(group.codes.filter(code=>!known.has(code)));
 if(!wanted.size)return [];
 const seen=new Map(),conflicts=new Set();
 for(const r of body.OutBlock_1){
  if(String(r.BAS_DD??'').replace(/-/g,'')!==day)continue;
  const code=[r.ISU_SRT_CD,r.ISU_CD,r.ISU_SHORT_CD,r.SRT_CD].map(v=>String(v??'').trim().toUpperCase().replace(/^A(?=[0-9A-Z]{6}$)/,'')).find(v=>wanted.has(v));
  if(!code)continue;
  const open=pos(r.TDD_OPNPRC),high=pos(r.TDD_HGPRC),low=pos(r.TDD_LWPRC),close=pos(r.TDD_CLSPRC),volume=nonNeg(r.ACC_TRDVOL);
  if(!open||!high||!low||!close||!Number.isSafeInteger(volume)||high<Math.max(open,close)||low>Math.min(open,close)||low>high)continue;
  const row={id:'KR:'+group.venue+':'+code,venue:group.venue,code,date:day,open,high,low,close,volume};
  if(seen.has(code)&&JSON.stringify(seen.get(code))!==JSON.stringify(row))conflicts.add(code);else seen.set(code,row);
 }
 return [...seen.values()].filter(r=>!conflicts.has(r.code));
}
async function dynamicCloses({groups,days,key,fetchImpl=fetch,envExtraHistoryEnabled=false}){
 const byId={},errors=[],historyRows=[],newHistoryRows=[];let requests=0,rateLimited=false;
 for(const group of groups){
  const pending=new Set(group.codes);let retriedCandidate=false;
  for(let index=0;index<days.length;index++){
   const day=days[index];
   if(!pending.size||rateLimited)break;
   requests++;
   try{
    const url='https://data-dbg.krx.co.kr/svc/apis/'+MARKETS[group.venue]+'?basDd='+day;
    const r=await fetchImpl(url,{headers:{AUTH_KEY:key,Accept:'application/json'},redirect:'manual',signal:AbortSignal.timeout(index===0&&retriedCandidate?15000:10000)});
    if(!r.ok){console.log('KRX_UPSTREAM_FAILURE',group.venue,day,'http',r.status);errors.push({venue:group.venue,date:day,status:r.status});if(r.status===429)rateLimited=true;if([401,403,429].includes(r.status))break;continue;}
    const body=await r.json();
    const rows=extractDynamic({...group,codes:[...pending]},day,body);
    if(day===days[0]&&rows.length<pending.size){
     const sourceRows=body.OutBlock_1;
     const matchingDate=sourceRows.filter(x=>String(x?.BAS_DD??'').replace(/-/g,'')===day).length;
     console.log('KRX_CANDIDATE_DIAGNOSTIC',group.venue,day,sourceRows.length,matchingDate,pending.size,rows.length);
    }
    if(index===0&&retriedCandidate)console.log('KRX_CANDIDATE_RETRY_RESULT',group.venue,day,pending.size,rows.length);
    if(group.venue==='KRX-ETF')historyRows.push(...match(day,body));
    else if(envExtraHistoryEnabled)historyRows.push(...stockHistoryRows(group,day,body));
    if(envExtraHistoryEnabled)newHistoryRows.push(...registeredHistoryRows(group,day,body));
    for(const q of rows){byId[q.id]=q;pending.delete(q.symbol);}
   }catch(err){
    const timeout=err?.name==='TimeoutError'||err?.name==='AbortError';
    console.log('KRX_UPSTREAM_FAILURE',group.venue,day,timeout?'timeout':'network_or_schema');
    // Retry the exact candidate once only on timeout, never on auth/rate limits or malformed data.
    if(timeout&&index===0&&!retriedCandidate){retriedCandidate=true;console.log('KRX_CANDIDATE_RETRY',group.venue,day,15000);index--;continue;}
    errors.push({venue:group.venue,date:day,status:'unavailable'});break;
   }
  }
  for(const symbol of pending)byId['KR:'+group.venue+':'+symbol]={symbol,venue:group.venue,error:'official_close_unconfirmed'};
 }
 return {schema:'krx-dynamic-close-v17',source:'KRX 공식 일별매매정보',asOfCandidate:days[0],byId,errors,requests,realTime:false,historyRows,registeredHistoryRows:newHistoryRows,historyRepair:'dates-v1'};
}
async function dynamicRequest(request,env,origin){
 if(env.KRX_DYNAMIC_ENABLED!=='true')return reply(503,{error:'dynamic_route_disabled'},origin);
 if(!request.headers.get('Content-Type')?.toLowerCase().startsWith('application/json')||!request.body)return reply(400,{error:'invalid_request'},origin);
 let raw='',size=0,groups;
 const reader=request.body.getReader(),decoder=new TextDecoder();
 try{
  for(;;){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>8192)throw Error('too_large');raw+=decoder.decode(value,{stream:true});}
  groups=dynamicPlan(JSON.parse(raw+decoder.decode()));
 }catch(_){return reply(400,{error:'invalid_request'},origin);}
 finally{await reader.cancel().catch(()=>{});}
 return reply(200,await dynamicCloses({groups,days:candidateDays(),key:String(env.KRX_AUTH_KEY),envExtraHistoryEnabled:env.KR_EXTRA_HISTORY_AUTHORIZED==='true'}),origin);
}
// Authenticated history repair: at most two exact completed candidate dates per call.
// candidateDays excludes today's date before the conservative close gate.
function repairDates(input,latest){
 if(typeof input!=='string'||!/^\d{8}(,\d{8})?$/.test(input))return null;
 const dates=input.split(','),parse=x=>new Date(x.slice(0,4)+'-'+x.slice(4,6)+'-'+x.slice(6)+'T00:00:00Z');
 const end=parse(latest);
 if(new Set(dates).size!==dates.length||dates.some(x=>{
  const d=parse(x);return !Number.isFinite(+d)||d.toISOString().slice(0,10).replaceAll('-','')!==x||[0,6].includes(d.getUTCDay())||d>end||end.getTime()-d.getTime()>100*86400000;
 }))return null;
 return dates;
}
// Reuse the already authorized market endpoints; group requests are fixed
// allowlists and never accept arbitrary provider URLs or symbols.
const EXTRA_HISTORY_GROUPS={etf:'KRX-ETF',kospi:'KOSPI',kosdaq:'KOSDAQ'};
async function extraHistoryDay(day,key,timeoutMs,group){
 if(group==='etf')return (await daily(day,key,timeoutMs)).filter(q=>EXTRA_IDS.has(q.id));
 const venue=EXTRA_HISTORY_GROUPS[group],wanted=STOCKS.filter(([,code,service])=>service===MARKETS[venue].split('/').at(-1));
 const res=await fetch('https://data-dbg.krx.co.kr/svc/apis/'+MARKETS[venue]+'?basDd='+day,{headers:{AUTH_KEY:key,Accept:'application/json'},redirect:'manual',signal:AbortSignal.timeout(timeoutMs)});
 if(!res.ok)throw Error('KRX HTTP '+res.status);
 const body=await res.json();if(!Array.isArray(body?.OutBlock_1))throw Error('invalid_response');
 return stockHistoryRows({venue,codes:wanted.map(([,code])=>code)},day,body);
}
// Optional extension of the existing group repair: no second provider call.
function registeredRepairCodes(raw){
 if(typeof raw!=='string'||raw.length>699||!raw)return null;
 const codes=raw.split(',');
 return codes.length<=100&&new Set(codes).size===codes.length&&codes.every(c=>/^[0-9A-Z]{6}$/.test(c))?codes:null;
}
async function registeredRepairDay(day,key,ms,group,codes,fetchImpl=fetch){
 const venue=EXTRA_HISTORY_GROUPS[group];
 const r=await fetchImpl('https://data-dbg.krx.co.kr/svc/apis/'+MARKETS[venue]+'?basDd='+day,{headers:{AUTH_KEY:key,Accept:'application/json'},redirect:'manual',signal:AbortSignal.timeout(ms)});
 if(!r.ok)throw Error('KRX HTTP '+r.status);
 const body=await r.json(),wanted=venue==='KRX-ETF'?EXTRA.map(([,c])=>c):STOCKS.filter(([,c,service])=>service===MARKETS[venue].split('/').at(-1)).map(([,c])=>c);
 const legacy=venue==='KRX-ETF'?match(day,body).filter(q=>EXTRA_IDS.has(q.id)):stockHistoryRows({venue,codes:wanted},day,body);
 return [...legacy,...registeredHistoryRows({venue,codes},day,body)];
}
/** @param {(day: string, key: string, timeoutMs: number) => Promise<Array<{id: string, date: string}>>} [load] */
async function repairHistory(dates,key,load=daily,group=null){
 const rows=[],errors=[];let retryUsed=false;
 for(const day of dates){
  try{
   let data;
   try{data=await load(day,key,12000);}
   catch(err){
    if(retryUsed||!['TimeoutError','AbortError'].includes(err?.name))throw err;
    retryUsed=true;
    console.log('KRX_HISTORY_REPAIR_RETRY',day,25000);
    data=await load(day,key,25000);
   }
   if(!Array.isArray(data))throw Error('invalid_response');
   const dated=data.filter(q=>q?.date===day&&(group||!EXTRA_IDS.has(q.id)));
   rows.push(...dated);
   if(!dated.length)errors.push({day,reason:'empty'});
  }catch(err){
   const status=/^KRX HTTP (401|403|429)$/.exec(String(err?.message));
   errors.push({day,reason:status?'http_'+status[1]:err?.name==='TimeoutError'||err?.name==='AbortError'?'timeout':'unavailable'});
   if(status)break;
  }
 }
 return {schema:'krx-history-dates-v17',dates,rows,errors};
}
export default {
 async fetch(request,env){
  const origin=request.headers.get('Origin')||'';
  if(origin!==ORIGIN)return reply(403,{error:'허용되지 않은 접근 경로'},origin);
  const u=new URL(request.url);
  if(request.method==='OPTIONS')return new Response(null,{status:204,headers:headers(origin)});
  const dynamic=u.pathname==='/api/krx-dynamic-close'&&request.method==='POST'&&!u.search;
  const repair=u.pathname==='/api/krx-history-dates'&&request.method==='GET';
  if(!dynamic&&!repair&&(request.method!=='GET'||u.pathname!=='/api/krx-history'))
   return reply(404,{error:'지원하지 않는 요청'},origin);
  const expected=String(env.KRX_VIEW_TOKEN||'');
  const given=(request.headers.get('Authorization')||'').replace(/^Bearer /,'');
  if(!tokenMatches(given,expected))return reply(401,{error:'개인 접근 토큰 확인 실패'},origin);
  if(!env.KRX_AUTH_KEY)return reply(503,{error:'KRX 인증키 Worker Secret 미설정'},origin);
  if(dynamic)return dynamicRequest(request,env,origin);
  if(repair){
   if(env.KRX_DYNAMIC_ENABLED!=='true')return reply(503,{error:'dynamic_route_disabled'},origin);
   const dates=repairDates(u.searchParams.get('dates'),candidateDays()[0]);
   const group=u.searchParams.get('group'),keys=[...u.searchParams.keys()],extra=u.searchParams.has('symbols'),codes=extra?registeredRepairCodes(u.searchParams.get('symbols')):null;
   if(!dates||keys.length!==(group?2:1)+(extra?1:0)||u.searchParams.getAll('dates').length!==1||(group&&(!Object.hasOwn(EXTRA_HISTORY_GROUPS,group)||u.searchParams.getAll('group').length!==1))||(extra&&(!group||!codes||u.searchParams.getAll('symbols').length!==1)))return reply(400,{error:'invalid_dates'},origin);
   if(extra&&env.KR_REGISTRY_HISTORY_BACKFILL_AUTHORIZED!=='true')return reply(503,{error:'registry_history_disabled'},origin);
   if(group&&env.KR_EXTRA_HISTORY_AUTHORIZED!=='true')return reply(503,{error:'extra_history_disabled'},origin);
   return reply(200,await repairHistory(dates,String(env.KRX_AUTH_KEY),extra?(d,k,ms)=>registeredRepairDay(d,k,ms,group,codes):group?(d,k,ms)=>extraHistoryDay(d,k,ms,group):daily,group),origin);
  }
  const page=int(u.searchParams.get('page'));
  if(page===null||page<0||page>4)return reply(400,{error:'조회 범위 오류'},origin);
  try{
   const latestOnly=u.searchParams.get('latestOnly')==='1';
   if(latestOnly&&page!==0)return reply(400,{error:'조회 범위 오류'},origin);
   const result=await pageRows(page,String(env.KRX_AUTH_KEY),latestOnly);
   if(result.errors.some(x=>/KRX HTTP (401|403|429)/.test(x.reason)))
    return reply(502,{error:'KRX 인증·이용 승인 또는 API 호출 제한 확인 필요'},origin);
   if(result.errors.length)return reply(502,{error:'KRX 일별 자료 일부 수집 실패 · 해당 페이지 보류'},origin);
   const days=[...new Set([result.latestExpected,result.rows.at(-1)?.date].filter(Boolean))];
   const stocks=page===0?await Promise.all(STOCKS.map(([id,code,service])=>stockClose(id,code,service,days,String(env.KRX_AUTH_KEY)))):[];
   const extras=page===0?result.rows.filter(x=>EXTRA_IDS.has(x.id)).map(({id,code,date,close})=>({id,code,date,close})):[];
   return reply(200,{ok:true,source:'한국거래소(KRX) ETF 일별매매정보',
    page,latestExpected:result.latestExpected,rows:result.rows.filter(x=>!EXTRA_IDS.has(x.id)),
    extraQuotes:[...extras,...stocks.filter(x=>!x.error)],extraErrors:stocks.filter(x=>x.error),errors:result.errors},origin);
  }catch(_){
   return reply(502,{error:'KRX 공식 자료 조회 실패'},origin);
  }
 }
};
