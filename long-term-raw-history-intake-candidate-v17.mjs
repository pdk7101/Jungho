// Read-only normalization of saved provider responses. No API calls, credentials, storage or orders.
import {parseKrxHistoryDate} from './long-term-krx-history-adapter-candidate-v17.mjs';
import {buildBacktestDraft,cachePreview} from './long-term-backtest-data-intake-candidate-v17.mjs';
const LIMIT=16*1024*1024,MAX_BARS=2500;
const mapping={'KRX-ETF':'ETF',KOSPI:'KOSPI',KOSDAQ:'KOSDAQ'};
const paths={'KRX-ETF':'etp/etf_bydd_trd',KOSPI:'sto/stk_bydd_trd',KOSDAQ:'sto/ksq_bydd_trd'};
const idOK=r=>r&&r.id===r.market+':'+r.venue+':'+r.symbol&&r.currency===(r.market==='KR'?'KRW':'USD')&&/^(?:KR:(?:KRX-ETF|KOSPI|KOSDAQ):[A-Z0-9]{6}|US:US:[A-Z][A-Z0-9.-]{0,14})$/.test(r.id);
const exclude=r=>r.excluded===true||r.market==='US'&&['CONY','SPCX'].includes(r.symbol);
const int=n=>Number.isSafeInteger(n)&&n>=0;
const pos=n=>typeof n==='number'&&Number.isFinite(n)&&n>0;
const dateOK=d=>{if(typeof d!=='string'||!/^\d{8}$/.test(d))return false;const t=Date.parse(d.slice(0,4)+'-'+d.slice(4,6)+'-'+d.slice(6)+'T00:00:00Z');return Number.isFinite(t)&&new Date(t).toISOString().slice(0,10).replaceAll('-','')===d&&![0,6].includes(new Date(t).getUTCDay());};
const bytes=s=>new TextEncoder().encode(s).length;
const day=t=>new Date(t).toISOString().slice(0,10).replaceAll('-','');
const ET=new Intl.DateTimeFormat('en-CA',{timeZone:'America/New_York',year:'numeric',month:'2-digit',day:'2-digit'});
function sourceOK(s,provider,venue,symbol){
 try{const u=new URL(s);if(u.protocol!=='https:'||u.username||u.password||u.search||u.hash||u.port)return false;
 return provider==='KRX'?['data-dbg.krx.co.kr','openapi.krx.co.kr'].includes(u.hostname)&&u.pathname.endsWith('/'+paths[venue]):u.hostname==='data.alpaca.markets'&&u.pathname==='/v2/stocks/'+encodeURIComponent(symbol)+'/bars';}catch{return false;}
}
function alpacaRows(r,latest){
 if(r.feed!=='sip'||r.adjustment!=='raw'||r.timeframe!=='1Day'||!dateOK(r.from)||!dateOK(r.to)||r.from>r.to||r.to>latest||r.payload?.symbol!==r.symbol||!Array.isArray(r.payload?.bars)||!r.payload.bars.length||r.payload.bars.length>MAX_BARS||r.payload.next_page_token!=null)throw Error('alpaca_scope_or_incomplete_page');
 const bars=[];
 for(const b of r.payload.bars){
  if(typeof b?.t!=='string'||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/.test(b.t))throw Error('alpaca_timestamp');
  const t=new Date(b.t);if(!Number.isFinite(+t))throw Error('alpaca_timestamp');
  const p=Object.fromEntries(ET.formatToParts(t).map(x=>[x.type,x.value])),date=p.year+p.month+p.day;
  if(!dateOK(date)||date<r.from||date>r.to||date>latest||![b.o,b.h,b.l,b.c].every(pos)||b.h<Math.max(b.o,b.c)||b.l>Math.min(b.o,b.c)||!int(b.v))throw Error('alpaca_bar_invalid');
  bars.push({date,open:b.o,high:b.h,low:b.l,close:b.c,volume:b.v});
 }
 return bars;
}
export function normalizeSavedRawHistory({rows,texts,existing={},now=Date.now()}={}){
 if(!int(now)||!Number.isFinite(new Date(now).getTime())||!Array.isArray(rows)||!Array.isArray(texts)||!texts.length||texts.length>100||texts.some(x=>typeof x!=='string')||texts.reduce((n,t)=>n+bytes(t),0)>LIMIT)throw Error('input_limit');
 const active=new Map(rows.filter(r=>idOK(r)&&!exclude(r)).map(r=>[r.id,r]));
 const out=Object.create(null),seen=new Map(),missing=[];
 const add=(row,b,source)=>{
  if(!dateOK(b?.date)||b.date>=day(now)||![b.open,b.high,b.low,b.close].every(pos)||b.high<Math.max(b.open,b.close)||b.low>Math.min(b.open,b.close)||!int(b.volume)||!sourceOK(source,row.market==='KR'?'KRX':'ALPACA',row.venue,row.symbol))throw Error('invalid_saved_bar');
  const id=row.id,entry=out[id]??=(Object.assign(Object.create(null),{instrumentId:id,currency:row.currency,bars:[]}));
  const sig=JSON.stringify([b.open,b.high,b.low,b.close,b.volume]);
  const k=id+'|'+b.date,prior=seen.get(k);
  if(prior!==undefined&&prior!==sig)throw Error('conflicting_raw_bar');
  if(prior===undefined){seen.set(k,sig);entry.bars.push({instrumentId:id,date:b.date,open:b.open,high:b.high,low:b.low,close:b.close,volume:b.volume,source,verified:false});}
 };
 for(const [id,v] of Object.entries(existing)){
  const row=active.get(id);if(!row)continue;
  if(v?.instrumentId!==id||v.currency!==row.currency||!Array.isArray(v.bars)||v.bars.length>MAX_BARS)throw Error('existing_scope');
  for(const b of v.bars)add(row,b,b.source);
 }
 for(const text of texts){
  if(bytes(text)>4*1024*1024)throw Error('file_limit');
  const r=JSON.parse(text);
  if(r?.schema!=='v17-raw-provider-response'||!int(r.retrievedAt)||r.retrievedAt>now||!['KRX','ALPACA'].includes(r.provider)||r.priceBasis!=='raw'||!sourceOK(r.source,r.provider,r.venue,r.symbol))throw Error('source_scope');
  if(r.provider==='KRX'){
   if(!Object.hasOwn(mapping,r.venue)||!dateOK(r.date)||r.date>=day(r.retrievedAt)||!Array.isArray(r.codes)||!r.codes.length||r.codes.length>100)throw Error('kr_scope');
   const selected=r.codes.map(s=>active.get('KR:'+r.venue+':'+s));if(selected.some(x=>!x))throw Error('unregistered_or_excluded');
   const parsed=parseKrxHistoryDate({venue:mapping[r.venue],date:r.date,codes:r.codes,payload:r.payload});if(parsed.invalid.length)throw Error('invalid_krx_bar');
   for(const b of parsed.bars)add(active.get('KR:'+r.venue+':'+b.symbol),b,r.source);
   for(const s of parsed.missing)missing.push({instrumentId:'KR:'+r.venue+':'+s,date:r.date,reason:'not_in_saved_response'});
  }else{
   const row=active.get('US:US:'+r.symbol);if(!row)throw Error('unregistered_or_excluded');
   if(r.retrievedAt<86400000)throw Error('retrieved_at');const latest=day(r.retrievedAt-86400000);
   for(const b of alpacaRows(r,latest))add(row,b,r.source);
  }
 }
 for(const v of Object.values(out)){v.bars.sort((a,b)=>a.date.localeCompare(b.date));if(v.bars.length>MAX_BARS)throw Error('bar_limit');}
 if(bytes(JSON.stringify(out))>LIMIT)throw Error('memory_limit');
 return {datasets:out,missing,providerCalls:0,actualOrder:false,attestationOnly:true};
}
// Preserve actual saved price fields but never attest completeness, raw provenance, or risk data.
export function buildRawHistoryDraft(row,datasets){
 if(!idOK(row)||exclude(row))throw Error('registered_identity_required');
 const d=JSON.parse(buildBacktestDraft(row)),raw=datasets?.[row.id];
 if(!raw?.bars?.length)return JSON.stringify(d,null,2);
 if(raw.instrumentId!==row.id||raw.currency!==row.currency)throw Error('identity_mismatch');
 const map=new Map();
 // The KR reference cache is raw; US split-adjusted prices must never be mixed with raw responses.
 if(row.market==='KR')for(const b of cachePreview(row)?.bars??[])map.set(b.date,{...b,instrumentId:row.id,verified:false});
 for(const b of raw.bars){const prev=map.get(b.date);if(prev&&['open','high','low','close'].some(k=>prev[k]!==b[k]))throw Error('cache_provider_conflict');map.set(b.date,{instrumentId:row.id,date:b.date,open:b.open,high:b.high,low:b.low,close:b.close,verified:false});}
 d.bars=[...map.values()].sort((a,b)=>a.date.localeCompare(b.date));if(d.bars.length>MAX_BARS)throw Error('bar_limit');
 d.calendar.sessions=d.bars.map(b=>b.date);d.corporateReview.from=d.calendar.sessions[0];d.corporateReview.to=d.calendar.sessions.at(-1);
 d.cacheReference={basis:'SAVED_RAW_PROVIDER_DRAFT',notes:'실제 저장 응답의 원시 가격 후보. 공식 출처·누락 거래일·분할·분배·위험·환율 독립 검토 필요. 기존 검토 자료는 변경하지 않음.',sources:[...new Set(raw.bars.map(b=>b.source))]};
 return JSON.stringify(d,null,2);
}
export function rawCoverage(rows,datasets={}){
 const result={KR:{registered:0,rawImported:0},US:{registered:0,rawImported:0}};
 const seen=new Set();for(const r of rows??[]){if(!idOK(r)||exclude(r)||seen.has(r.id))continue;seen.add(r.id);result[r.market].registered++;if(datasets[r.id]?.instrumentId===r.id&&datasets[r.id].bars?.length)result[r.market].rawImported++;}
 return result;
}
