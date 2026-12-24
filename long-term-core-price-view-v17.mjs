// Existing authenticated daily caches only; display-only price research.
import {instrument,holdingId} from "./instrument-registry.mjs";
import {validateKRBar} from "./kr-history-store-v17.mjs";
export const CORE_US=Object.freeze(['SCHD','AGNC','JEPQ','SPYM']);
const positive=n=>typeof n==='number'&&Number.isFinite(n)&&n>0;
const dateOK=d=>typeof d==='string'&&/^\d{8}$/.test(d);
const pct=(a,b)=>(a/b-1)*100;
const emptyMetrics={return20:null,drawdown20:null,maGap20:null};
function priceMetrics(closes){
 if(!Array.isArray(closes)||closes.length!==40||closes.some(c=>!positive(c)))return null;
 const recent=closes.slice(-20),last=recent.at(-1),ma=recent.reduce((s,c)=>s+c,0)/20;
 const values=[pct(last,closes.at(-21)),pct(last,Math.max(...recent)),pct(last,ma)];
 return values.every(Number.isFinite)?{return20:values[0],drawdown20:values[1],maGap20:values[2]}:null;
}

function usPriceRow(symbol,{daily,expected,audit,includeSeries=false}){
  const q=daily?.bySymbol?.[symbol];
  const empty=(status,date=null)=>({symbol,status,date,return20:null,drawdown20:null,maGap20:null});
  if(!dateOK(expected)||daily?.schema!=='us-private-daily-v17'||daily.cachedOnly!==true||daily.expectedDate!==expected||q?.symbol!==symbol)return empty('unavailable');
  if(dateOK(q.date)&&q.date<expected)return empty('stale',q.date);
  if(q.date!==expected||q.expectedDate!==expected||q.currency!=='USD'||q.status!=='ready'||q.barCount!==40||!Array.isArray(q.bars)||q.bars.length!==40||typeof audit!=='function')return empty('unavailable');
  let confirmed;try{confirmed=audit(q,symbol);}catch{return empty('unverified',q.date);}
  if(confirmed?.ok!==true||symbol==='SPCX'&&q.bars.some(b=>b.date<'20260612'))return empty('unverified',q.date);
  const closes=q.bars.map(b=>b?.close);
  if(closes.some(c=>!positive(c))||closes.at(-1)!==q.close)return empty('unverified',q.date);
  const metrics=priceMetrics(closes);
  return metrics?{symbol,status:"ready",date:q.date,...metrics,...(includeSeries?{series:q.bars.map(b=>({date:b.date,close:b.close})),historyPreview:{basis:'US_SPLIT_ADJUSTED_CACHE',bars:q.bars.map(({date,open,high,low,close})=>({date,open,high,low,close}))}}: {})}:empty("unverified",q.date);
}
export function corePriceRows(input={}){return CORE_US.map(symbol=>usPriceRow(symbol,input));}

// Deduplicate same instrument across accounts; cache is by symbol, so ambiguous venues are blocked.
function registeredInstruments({model,registryConfirmed=false,excluded=new Set()},market){
 if(!registryConfirmed||!model?.state?.catalog||!model.state.holdings)return [];
 const selected=new Map();
 for(const [key,h] of Object.entries(model.state.holdings)){
  if(h?.archived!==false||excluded.has(key))continue;
  try{
   const i=instrument(model.state.catalog[h.instrumentId]);
   if(i.market!==market||h.instrumentId!==i.id||holdingId(h.account,i)!==key)continue;
   selected.set(i.id,i);
  }catch{/* Invalid registry rows are not evaluated. */}
 }
 return [...selected.values()];
}
export function registeredUSPriceRows(input={}){
 const rank=s=>CORE_US.includes(s)?CORE_US.indexOf(s):CORE_US.length;
 return registeredInstruments(input,"US").sort((a,b)=>rank(a.symbol)-rank(b.symbol)).map(i=>({id:i.id,...(input.includeSeries?{market:i.market,currency:i.currency,venue:i.venue,name:i.name}:{}),...usPriceRow(i.symbol,input)}));
}
export function registeredKRPriceRows(input={}){
 const {history,quotes,phase}=input,selected=registeredInstruments(input,"KR"),counts=new Map();
 for(const i of selected)counts.set(i.symbol,(counts.get(i.symbol)||0)+1);
 const sessions=phase?.sessions,expected=phase?.expected;
 const calendarOK=phase?.confirmed===true&&Array.isArray(sessions)&&sessions.length===40&&sessions.at(-1)===expected&&sessions.every((d,i)=>dateOK(d)&&(!i||d>sessions[i-1]));
 const cacheOK=history?.schema==="kr-history-cache-v17"&&history.cachedOnly===true;
 const needed=new Set(calendarOK?sessions:[]);
 return selected.map(i=>{
  const base={id:i.id,symbol:i.symbol,name:i.name,...(input.includeSeries?{market:i.market,currency:i.currency,venue:i.venue}:{})};
  const empty=(status,date=null)=>({...base,status,date,...emptyMetrics});
  if(counts.get(i.symbol)>1)return empty("unverified");
  if(!calendarOK)return empty("unavailable");
  const q=quotes?.byId?.[i.id];
  if(q?.id!==i.id||q.symbol!==i.symbol||q.venue!==i.venue||q.currency!=="KRW"||!positive(q.close)||!dateOK(q.date))return empty("unavailable");
  if(q.date<expected)return empty("stale",q.date);
  if(q.date!==expected||!cacheOK)return empty("unavailable");
  const legacyVenue=i.venue==="KRX-ETF"&&["329200","0167B0","469070","0131V0","455030","278530"].includes(i.symbol);
  const legacy=legacyVenue||!Object.hasOwn(history,"byId")?history.bySymbol?.[i.symbol]:null;
  const registered=history.byId?.[i.id];
  const rows=[...(Array.isArray(legacy)?legacy:[]),...(Array.isArray(registered)?registered:[])];
  if(!rows.length)return empty("unavailable");
  const map=new Map();
  for(const row of rows){
   if(!needed.has(row?.date))continue;
   const b=validateKRBar(row,expected);
   if(!b||b.symbol!==i.symbol)return empty("unverified",q.date);
   if(map.has(b.date)&&JSON.stringify(map.get(b.date))!==JSON.stringify(b))return empty("unverified",q.date);
   map.set(b.date,b);
  }
  if(sessions.some(d=>!map.has(d)))return empty("unavailable",q.date);
  if(map.get(expected).close!==q.close)return empty("unverified",q.date);
  const metrics=priceMetrics(sessions.map(d=>map.get(d).close));
  return metrics?{...base,status:"ready",date:expected,...metrics,...(input.includeSeries&&(legacyVenue||Array.isArray(registered))?{series:sessions.map(date=>({date,close:map.get(date).close})),historyPreview:{basis:'KR_RAW_CACHE',bars:sessions.map(date=>{const {open,high,low,close}=map.get(date);return {date,open,high,low,close};})}}: {})}:empty("unverified",q.date);
 });
}
export function paintRegisteredUSPriceView(doc,host,rows){
 return paintCorePriceView(doc,host,rows,{title:"등록 미국 종목 · 최근 가격 흐름",basis:"달러 분할 보정 가격 기준 (배당·환율 제외)",empty:"등록 종목 또는 연결 확인 대기"});
}
export function paintRegisteredKRPriceView(doc,host,rows){
 return paintCorePriceView(doc,host,rows,{id:"v17-kr-price-view",title:"등록 국내 종목 · 최근 가격 흐름",basis:"원화 원시 종가 기준 (분할·배당 미보정)",empty:"등록 종목 또는 연결 확인 대기"});
}
export function paintCorePriceView(doc,host,rows,opts={}){

 const section=doc.createElement('section');section.id=opts.id||'v17-core-price-view';section.setAttribute('aria-label',opts.title||'장기 적립 4종목 가격 흐름');
 const add=(parent,tag,content,cls)=>{const e=doc.createElement(tag);e.textContent=content;if(cls)e.className=cls;parent.append(e);return e;};
 const title=add(section,'h3',opts.title||'장기 적립 4종목 · 최근 가격 흐름');title.style.margin='12px 0 6px';
 const count=rows.filter(r=>r.status==='ready').length;
 add(section,'p',rows.length?'최신 확정 일봉 '+count+'/'+rows.length+' 확인 · '+(opts.basis||'달러 기준 가격 변화율 (분배금·환율 제외)'):(opts.empty||'자료 대기'),'sub');
 if(!rows.length){const old=host.querySelector?.('#'+section.id);if(old)old.replaceWith(section);else host.append(section);return section;}
 const grid=add(section,'div','');grid.style.cssText='display:grid;grid-template-columns:minmax(66px,1fr) repeat(3,minmax(0,1fr));gap:5px 7px;align-items:baseline;font-variant-numeric:tabular-nums;';
 grid.setAttribute('role','table');grid.setAttribute('aria-label','20거래일 가격 변화 비교');
 const header=add(grid,'div','');header.setAttribute('role','row');header.style.display='contents';
 for(const s of ['종목/기준일','20일 변화','고점 대비','20일선 대비']){const e=add(header,'span',s,'sub');e.setAttribute('role','columnheader');e.style.textAlign=s==='종목/기준일'?'left':'right';}
 const format=n=>Number.isFinite(n)?(n>0?'+':'')+(Math.abs(n)<0.005?0:n).toFixed(2)+'%':'—';
 for(const r of rows){
  const row=add(grid,'div','');row.setAttribute('role','row');row.style.display='contents';
  const name=add(row,'div',r.name||r.symbol);name.style.overflowWrap='anywhere';name.setAttribute('role','rowheader');
  if(r.name)add(name,'div',r.symbol,'sub');
  const date=r.date?r.date.slice(4,6)+'/'+r.date.slice(6):'';
  add(name,'div',r.status==='ready'?date:r.status==='stale'?'지연 '+date:r.status==='unverified'?'검증 대기':'자료 대기','sub');
  for(const n of [r.return20,r.drawdown20,r.maGap20]){
   const cell=add(row,'span',format(n),'sub');cell.setAttribute('role','cell');cell.style.textAlign='right';cell.style.whiteSpace='nowrap';
  }
 }
 add(section,'p','20일 변화: 20거래일 전 종가 대비 · 고점 대비: 최근 20개 종가 최고값 대비 · 20일선 대비: 최근 20개 종가 평균 대비. 실제 투자수익률 및 매수 신호 아님.','sub');
 const old=host.querySelector?.('#'+section.id);if(old)old.replaceWith(section);else host.append(section);
 return section;
}
