import {createReadFacade} from './research/v17-read-facade.mjs';
import {dashboardCollectionBridge} from './research/dashboard-collection-bridge.mjs';
import {paintResearchAlerts} from './research/dashboard-alert-view.mjs';
import {closeContext,tradingDate} from './scripts/us-close-calendar.mjs';
import {resolveKRCalendar,krHistorySessions,confirmKRCloseDate,KR_REVIEWED_SCHEDULE_2026} from './kr-calendar-v17.mjs';
import {validateKRBar} from './kr-history-store-v17.mjs';
// Combined reference view, independently calculated from confirmed per-position records.
// Never adds to old account totals, writes storage, or creates orders.
import {aliases} from './legacy-registry-preview.mjs';
import {effectiveRemovedList,REMOVED_LIST_KEY} from './registry-ui-preview.mjs?v=remove20261215';
import {instrument,holdingId} from './instrument-registry.mjs';
import {confirmedLegacy,consolidated,loadPublishedReference,mergeReferenceDaily} from './registry-consolidated-v17.mjs';
import {sharedRegistryRead,sharedOwnerWrite,watchClient} from './registry-cloud-client-v17.mjs';
import {positionClient} from './registry-position-client-v17.mjs';
import {confirmedPayouts,unifiedPayouts} from './payout-unified-v17.mjs';
import {krUnifiedClosePlan} from './kr-unified-close-plan-v17.mjs';
import {krDecision} from './kr-decision-v17.mjs';
import {createKRCapEngine} from './kr-cap-engine-v17.mjs';
import {evaluateKRClose} from './kr-close-entry-v17.mjs';
// Use the same bounded reviewed schedule for both the displayed date and the actual plan.
export function dashboardKRPlan(input={}){
 const now=input.now??new Date(),calendar=KR_REVIEWED_SCHEDULE_2026;
 return {calendar:resolveKRCalendar(now,calendar),plan:krUnifiedClosePlan({...input,now,calendar})};
}
const TARGET='https://jungho-v17.pdk7101.workers.dev';
// A local holding edit/conflict must not block authenticated read-only price retrieval.
// confirmedLegacy remains required for account totals and investment decisions.
export function canAutoLoadMarketData(storage){return !!sharedRegistryRead(storage);}
const basisKeys=['isa-rules','isa-unattended-order-plan-v1','isa-private-positions-v1','isa-private-toss-domestic-holdings-v1','isa-us-holdings-v1'];
const names={'kiwoom-isa':'키움 ISA','toss-kr':'토스 국내','toss-us':'토스 미국',all:'전체'};
const krIds={tsofr:'sofr',treit:'reit',ttr:'tr',tspace:'space',trobot:'robot'};
const positive=n=>typeof n==='number'&&Number.isFinite(n)&&n>0;
const day=(now)=>{const x=Object.fromEntries(new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Seoul',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date(now)).map(p=>[p.type,p.value]));return x.year+x.month+x.day;};
import {validFx,inputNumber,editNewBasis} from './registry-valuation-v17.mjs';
const syncItem=(storage,key)=>globalThis.window?.ISA_SYNC_CONNECTION?globalThis.window.ISA_SYNC_CONNECTION.getItem(storage,key):storage.getItem(key);

export function cachedCommonFx(common,now=Date.now()){
 if(common?.version!==1)return null;
 const rows=Object.values(common.us||{});if(!rows.length)return null;
 const first=rows[0],rate=first?.fxRate,observedAt=first?.fxAt,stamp=Date.parse(observedAt);
 if(!Number.isFinite(stamp)||stamp>now||!rows.every(q=>q.fxRate===rate&&q.fxAt===observedAt))return null;
 const fx={rate,observedAt,date:day(stamp),source:'서버 공통 저장 참고환율',manual:false};
 return validFx(fx,now)?fx:null;
}
export {confirmedLegacy};
// Expose only field names and validation states, never private setting values or credentials.
export function diagnoseKRSettings(storage){
 const fail=reason=>({config:null,reason});
 try{
  const c=JSON.parse(syncItem(storage,'isa-portfolio-sync-config-v1')),b=JSON.parse(syncItem(storage,'isa-portfolio-sync-base-v1'));
  const url='https://jungho-portfolio-sync.pdk7101.workers.dev/sync',keys=['isa-rules','isa-unattended-order-plan-v1'],labels=['매수상한·예산 설정','정기매수 계획'];
  if(c?.url!==url||b?.url!==url)return fail('기존 동기화 연결 기준 미확인');
  if(!Number.isSafeInteger(b.revision)||b.revision<1)return fail('동기화 버전 미확인');
  for(let i=0;i<keys.length;i++){
   const k=keys[i];
   if(typeof b.data?.[k]!=='string')return fail('서버 저장 '+labels[i]+' 없음 또는 형식 오류');
   if(storage.getItem(k)!==b.data[k])return fail('기기와 서버 '+labels[i]+' 불일치');
  }
  const settings=JSON.parse(b.data[keys[0]]),plan=JSON.parse(b.data[keys[1]]);
  const pos=v=>(typeof v==='number'||typeof v==='string'&&v.trim()!=='')&&Number.isFinite(Number(v))&&Number(v)>0;
  if(!['ma','manual','both'].includes(settings?.capMode))return fail('매수상한 방식 확인 필요');
  const fieldLabels={robotCap:'로봇 상한',spaceCap:'우주항공 상한',solCap:'SOL 상한',trBase:'200TR 감시 기준'};
  for(const k of Object.keys(fieldLabels))if(!pos(settings[k]))return fail(fieldLabels[k]+' 누락 또는 형식 오류');
  if(!Object.hasOwn(settings,'dailyBudget')||!(settings.dailyBudget===''||pos(settings.dailyBudget)))return fail('일 투자예산 항목 누락 또는 형식 오류');
  const trQtyValid=pos(plan?.trQty)&&Number.isSafeInteger(Number(plan.trQty));
  const qtyLabels={robotDaily:'로봇',spaceDaily:'우주항공',solDaily:'SOL',reitDaily:'리츠',sofrWeekly:'SOFR'};
  const problems=Object.keys(qtyLabels).filter(k=>Number(plan?.[k])!==1).map(k=>qtyLabels[k]+' 정기매수 계획 수량이 기존 연동 규칙과 불일치 또는 누락');
  if(plan?.solMode!=='standby')problems.push('SOL 대체매수 방식이 기존 연동 규칙과 불일치 또는 누락');
  if(!trQtyValid)problems.push('200TR 감시 수량 확인 필요');
  if(problems.some(s=>s!=='200TR 감시 수량 확인 필요'))return {config:null,reason:problems.join(' / '),ruleReplayConfig:{revision:b.revision,settings,trQty:null,trQtyUnconfirmed:true,fixedRuleOnly:true,problems}};
  if(!trQtyValid)return {config:null,replayConfig:{revision:b.revision,settings,trQty:null,trQtyUnconfirmed:true},reason:'200TR 감시 수량 확인 필요'};
  return {config:{revision:b.revision,settings,trQty:Number(plan.trQty)},reason:'국내 투자 설정 동기화 확인'};
 }catch(_){return fail('투자 설정 읽기 또는 JSON 형식 오류');}
}
export function confirmedKRSettings(storage){return diagnoseKRSettings(storage).config;}
// Advisory direction needs the synchronized price/strategy settings, not order quantities.
export function confirmedKRSignalSettings(storage){
 const fail=reason=>({config:null,reason});
 try{
  const c=JSON.parse(syncItem(storage,'isa-portfolio-sync-config-v1')),b=JSON.parse(syncItem(storage,'isa-portfolio-sync-base-v1'));
  const url='https://jungho-portfolio-sync.pdk7101.workers.dev/sync',key='isa-rules';
  if(c?.url!==url||b?.url!==url||!Number.isSafeInteger(b.revision)||b.revision<1)return fail('동기화 연결·버전 확인 대기');
  if(typeof b.data?.[key]!=='string'||storage.getItem(key)!==b.data[key])return fail('매수 기준 설정 동기화 확인 대기');
  const settings=JSON.parse(b.data[key]),pos=v=>(typeof v==='number'||typeof v==='string'&&v.trim()!=='')&&Number.isFinite(Number(v))&&Number(v)>0;
  if(!['ma','manual','both'].includes(settings?.capMode)||!['robotCap','spaceCap','solCap','trBase'].every(k=>pos(settings[k])))return fail('매수상한·감시 기준 확인 대기');
  // Keep the optional budget setting intact. It is not an order authorization without user quantity.
  return {config:{revision:b.revision,settings,signalOnly:true},reason:'매수 기준 동기화 확인 · 수량은 직접 결정'};
 }catch(_){return fail('매수 기준 설정 읽기 오류');}
}

export function commonKR(common,now=Date.now()){
 const byId={},today=day(now);let asOfCandidate=null;
 const clock=Object.fromEntries(new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Seoul',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).formatToParts(new Date(now)).map(x=>[x.type,x.value]));
 const afterClose=Number(clock.hour)*60+Number(clock.minute)>=990;
 if(common?.version!==1)return {byId,asOfCandidate};
 for(const a of aliases.filter(x=>x.market==='KR')){
  const id=instrument(a).id,q=common.kr?.[krIds[a.legacyId]||a.legacyId];
  const date=typeof q?.date==='string'?q.date.replaceAll('-',''):null,stamp=Date.parse(q?.date||'');
  if(q?.source!=='KRX 공식 확정 종가'||!positive(q.amount)||!/^\d{8}$/.test(date||'')||(date>today||date===today&&!afterClose)||!Number.isFinite(stamp)||now-stamp>14*86400000)continue;
  byId[id]={id,symbol:a.symbol,venue:a.venue,currency:'KRW',date,close:q.amount};
  if(!asOfCandidate||date>asOfCandidate)asOfCandidate=date;
 }
 return {byId,asOfCandidate};
}
export function mergeKR(base,dynamic,now=Date.now()){
 const byId={...base.byId},today=day(now);
 const clock=Object.fromEntries(new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Seoul',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).formatToParts(new Date(now)).map(x=>[x.type,x.value]));
 if(dynamic?.schema==='kr-dynamic-cache-v17'&&dynamic.cachedOnly===true)for(const [id,q] of Object.entries(dynamic.byId||{})){
  const m=/^KR:(KRX-ETF|KOSPI|KOSDAQ):([0-9A-Z]{6})$/.exec(id);
  if(!m||q?.id!==id||q.currency!=='KRW'||q.source!=='KRX 공식 일별매매정보'||!positive(q.close)||!/^\d{8}$/.test(q.date)||q.date>today||q.date===today&&Number(clock.hour)*60+Number(clock.minute)<990)continue;
  const stamp=Date.parse(q.date.slice(0,4)+'-'+q.date.slice(4,6)+'-'+q.date.slice(6,8)+'T00:00:00+09:00');
  if(!Number.isFinite(stamp)||now-stamp>14*86400000||stamp>now)continue;
  const old=byId[id];
  if(old?.date===q.date&&old.close!==q.close){delete byId[id];continue;}
  if(!old||q.date>old.date)byId[id]={...q,venue:m[1],symbol:m[2]};
 }
 return {byId,asOfCandidate:Object.values(byId).map(q=>q.date).sort().at(-1)||null};
}
// Reuse authenticated D1 bars only when the reviewed exchange sessions and
// independently received official close agree. Never fill missing dates or
// substitute a valuation-only price for OHLCV. Keep the established calculator.
// Reuse a complete, authenticated direct KRX snapshot when the D1 cache
// is behind. Do not create bars from a valuation-only close or overwrite
// a conflicting official bar. All downstream rules use the same history.
// During trading/publication delay, recover the previous completed session only.
// Never accept a current-day bar ahead of the existing close gate.
export function completedKRHistoryPhase(now=new Date()){
 const phase=krHistorySessions(now,KR_REVIEWED_SCHEDULE_2026);
 if(phase.confirmed||phase.reason!=='장중 또는 확정 종가 대기')return phase;
 const d=day(now);
 return krHistorySessions(new Date(d.slice(0,4)+'-'+d.slice(4,6)+'-'+d.slice(6,8)+'T00:00:00+09:00'),KR_REVIEWED_SCHEDULE_2026);
}
// Accept the latest eligible completed session or its immediate predecessor.
// Today's collection threshold is not a reason to discard yesterday's
// independently confirmed close and matching official OHLCV.
export function receivedKRHistoryPhase(date,now=new Date()){
 const latest=completedKRHistoryPhase(now);
 if(!latest.confirmed||!/^\d{8}$/.test(date||''))return null;
 if(date===latest.expected)return latest;
 if(date!==latest.sessions.at(-2))return null;
 const at=new Date(date.slice(0,4)+'-'+date.slice(4,6)+'-'+date.slice(6,8)+'T18:00:00+09:00');
 const previous=krHistorySessions(at,KR_REVIEWED_SCHEDULE_2026);
 return previous.confirmed&&previous.expected===date?previous:null;
}
export function mergeVerifiedKRHistory(history,direct,quotes,now=new Date()){
 const latest=completedKRHistoryPhase(now);
 if(!latest.confirmed||direct?.officialConfirmed!==true||!String(direct.source||'').startsWith('KRX')||!receivedKRHistoryPhase(direct.latestExpected,now)||!Array.isArray(direct.items))return history;
 const stamp=Date.parse(direct.fetchedAt);
 if(!Number.isFinite(stamp)||stamp>+now+300000||+now-stamp>12*86400000)return history;
 const base=history?.schema==='kr-history-cache-v17'&&history.cachedOnly===true?history.bySymbol||{}:{};
 const bySymbol={...base};let changed=false;
 for(const a of aliases.filter(a=>a.account==='kiwoom-isa')){
  const item=direct.items.find(x=>x.id===a.legacyId&&x.code===a.symbol),q=quotes?.byId?.[instrument(a).id];
  const phase=receivedKRHistoryPhase(q?.date,now);
  if(!phase||item?.ok!==true||item.date!==phase.expected||item.date>direct.latestExpected||q.symbol!==a.symbol||q.close!==item.close||!Array.isArray(item.bars))continue;
  const map=new Map();let bad=false;
  for(const row of item.bars){
   const b=validateKRBar(row,phase.expected);
   if(!b||b.symbol!==a.symbol||!phase.sessions.includes(b.date)||map.has(b.date)){bad=true;break;}
   map.set(b.date,b);
  }
  if(bad||phase.sessions.some(date=>!map.has(date))||map.get(phase.expected)?.close!==q.close)continue;
  const old=Array.isArray(base[a.symbol])?base[a.symbol]:[];
  if(old.some(row=>map.has(row?.date)&&JSON.stringify(validateKRBar(row,phase.expected))!==JSON.stringify(map.get(row.date))))continue;
  if(phase.sessions.every(date=>old.some(row=>row.date===date)))continue;
  const dates=new Set(old.map(row=>row.date));
  bySymbol[a.symbol]=[...old,...phase.sessions.filter(date=>!dates.has(date)).map(date=>({...map.get(date),code:a.symbol}))].sort((a,b)=>a.date.localeCompare(b.date));
  changed=true;
 }
 return changed?{schema:'kr-history-cache-v17',cachedOnly:true,calendarConfirmed:false,bySymbol}:history;
}
// Common evidence contract: no strategy, account state, network or storage changes.
function auditKRWindow(history,q,symbol,phase){
 const fail=reason=>({ok:false,reason,date:null});
 if(!phase.confirmed||phase.sessions.length!==40||history?.schema!=='kr-history-cache-v17'||history.cachedOnly!==true)return fail('packet');
 const raw=history.bySymbol?.[symbol];
 if(q?.date!==phase.expected||q.symbol!==symbol||!positive(q.close)||!Array.isArray(raw))return fail('close');
 const map=new Map();
 for(const row of raw){
  if(!phase.sessions.includes(row?.date))continue;
  const b=validateKRBar(row,phase.expected);
  if(!b||b.symbol!==symbol)return fail('invalid_bar');
  if(map.has(b.date)&&JSON.stringify(map.get(b.date))!==JSON.stringify(b))return fail('conflict');
  map.set(b.date,b);
 }
 if(phase.sessions.some(date=>!map.has(date)))return fail('missing_session');
 if(map.get(phase.expected)?.close!==q.close)return fail('close_mismatch');
 return {ok:true,reason:'verified',date:phase.expected,bars:phase.sessions.map(date=>map.get(date))};
}
export function auditedKRChartSnapshot(history,quotes,calculate,now=new Date()){
 const phase=completedKRHistoryPhase(now);
 if(!phase.confirmed||phase.sessions.length!==40||history?.schema!=='kr-history-cache-v17'||history.cachedOnly!==true||typeof calculate!=='function')return null;
 const items=[];
 for(const a of aliases.filter(a=>a.account==='kiwoom-isa')){
  const q=quotes?.byId?.[instrument(a).id];
  const evidence=auditKRWindow(history,q,a.symbol,phase);
  if(!evidence.ok)continue;
  try{
   const bars=evidence.bars.map(b=>({...b,id:a.legacyId,code:a.symbol,officialMetrics:{}}));
   const item=calculate(a.legacyId,a.symbol,bars);
   if(item?.ok===true&&item.date===phase.expected&&item.close===q.close)items.push(item);
  }catch(_){/* retain the previous verified chart */}
 }
 return items.length?{schema:'v17-audited-kr-charts',expectedDate:phase.expected,items}:null;
}
export function unifiedReference(model,{legacy,records,registryConfirmed=false,positionConfirmed=false,inputs={}}={}){
 const seen=new Set();let ambiguous=false;
 for(const h of Object.values(model.state.holdings)){
  const i=model.state.catalog[h.instrumentId];if(!i||h.archived)continue;
  const key=h.account+'|'+i.market+'|'+i.symbol;
  if(seen.has(key))ambiguous=true;seen.add(key);
 }
 const ready=registryConfirmed&&!ambiguous;
 const data=consolidated(model,{legacyBasis:legacy?.basis||{},legacyConfirmed:!!legacy,newBasis:records||{},newConfirmed:positionConfirmed,registryConfirmed:ready,inputs});
 return {...data,ambiguous,legacyRevision:legacy?.revision??null,registryConfirmed:ready,positionConfirmed};
}
const won=n=>n===null?'미확인':Math.round(n).toLocaleString('ko-KR')+'원';
// Read-only projection of the established per-position calculation. Replace, never add to, old whole-account totals.
// Display existing per-position amounts only. Same account/instrument appears once;
// a shared instrument held in two accounts remains two distinct holdings.
// Read-only readiness, not a signal or an order. Count distinct registered
// instruments once, using only validated dated quotes already in memory.
export function closeReadinessSummary({model,registryConfirmed=false,kr,daily,referenceDaily,now=new Date()}={}){
 if(!model||!registryConfirmed)return [];
 const set=new Map();
 for(const h of Object.values(model.state.holdings||{})){
  const i=model.state.catalog[h.instrumentId];if(!h.archived&&i&&['KR','US'].includes(i.market))set.set(i.id,i);
 }
 const krCal=resolveKRCalendar(now,KR_REVIEWED_SCHEDULE_2026),usCal=closeContext(now);
 const ny=Object.fromEntries(new Intl.DateTimeFormat('en-CA',{timeZone:'America/New_York',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).formatToParts(now).map(x=>[x.type,x.value]));
 const minute=Number(ny.hour)*60+Number(ny.minute);
 const usTrading=tradingDate(usCal.today),usOpen=usTrading&&minute>=570&&minute<usCal.closeMinute;
 const usSettling=usTrading&&minute>=usCal.closeMinute&&minute<usCal.closeMinute+30;
 const out=[];
 for(const market of ['KR','US']){
  const items=[...set.values()].filter(i=>i.market===market);if(!items.length)continue;
  const expected=market==='KR'?krCal.expected:usCal.expected;
  const dates=items.map(i=>{
   if(market==='KR'){const q=kr?.byId?.[i.id];return q?.symbol===i.symbol&&positive(q.close)&&/^\d{8}$/.test(q.date||'')&&KR_REVIEWED_SCHEDULE_2026.sessions[q.date]&&q.date<=day(now)?q.date:null;}
   const q=daily?.bySymbol?.[i.symbol];
   return daily?.schema==='us-private-daily-v17'&&daily.cachedOnly===true&&daily.expectedDate===expected&&q?.symbol===i.symbol&&q.currency==='USD'&&positive(q.close)&&(q.valuationSource==='Alpaca SIP raw daily'||q.source==='Alpaca SIP raw daily')&&tradingDate(q.date)&&expected&&q.date<=expected?q.date:null;
  });
  const count=expected?dates.filter(x=>x===expected).length:0,valid=dates.filter(Boolean).sort();
  const phase=market==='KR'&&!krCal.confirmed?krCal.reason:market==='US'&&usOpen?'미국 정규장 진행 중':market==='US'&&usSettling?'장 마감 후 30분 검증 대기':null;
  const merged=market==='US'?mergeReferenceDaily(referenceDaily?.expectedDate===expected?referenceDaily:null,daily):null;
  const referenceCount=market==='US'&&expected&&merged?.expectedDate===expected?items.filter(i=>{const q=merged.bySymbol?.[i.symbol];return q?.symbol===i.symbol&&q.currency==='USD'&&positive(q.close)&&q.date===expected;}).length:0;
  const prior=market==='KR'&&phase==='장중 또는 확정 종가 대기'?completedKRHistoryPhase(now):null;
  const priorExpected=prior?.confirmed?prior.expected:null;
  const priorCount=priorExpected?dates.filter(x=>x===priorExpected).length:0;
  out.push({market,expected,count,total:items.length,oldest:valid[0]||null,newest:valid.at(-1)||null,phase,ready:!!expected&&count===items.length&&!phase,referenceCount,priorExpected,priorCount});
 }
 return out;
}
function paintCloseReadiness(doc,args){
 const host=doc.getElementById('v17-close-readiness');if(!host)return;
 const rows=closeReadinessSummary(args);host.replaceChildren();
 const header=doc.getElementById('ieum-close-header');
 if(header)header.textContent=rows.length?rows.map(r=>(r.market==='KR'?'국내':'미국')+' '+r.count+'/'+r.total+(r.priorExpected?' · 직전 '+r.priorCount+'/'+r.total+' 참고':r.ready?'':r.phase?' 참고':' 미확보')).join(' · '):'확정 종가 확인 중';
 if(!rows.length){host.textContent='국내·미국 확정 종가 기준일 확인 중';return;}
 const fmt=d=>d?d.slice(0,4)+'-'+d.slice(4,6)+'-'+d.slice(6):'미확인';
 for(const r of rows){
  const p=doc.createElement('p');p.dataset.state=r.ready?'ready':'waiting';
  p.textContent=(r.market==='KR'?'국내':'미국')+' · '+(r.phase?r.phase+' · ':'')+'확정 종가 '+r.count+'/'+r.total+' · 기준 '+fmt(r.expected)+(r.ready?' · 확보 완료':r.phase?' · 직전 자료 참고': ' · 미확보 종목 있음')+(r.oldest&&!r.ready?' · 확보일 '+fmt(r.oldest)+(r.newest!==r.oldest?'~'+fmt(r.newest):''):'');
  if(r.priorExpected)p.textContent+=' · 직전 완료 거래일 '+fmt(r.priorExpected)+' 종가 '+r.priorCount+'/'+r.total+' (참고)';
  if(r.market==='US'&&r.referenceCount>r.count)p.textContent+=' · 통합 평가용 당일 종가 '+r.referenceCount+'/'+r.total+' (공식 수집 확인과 별도)';
  host.append(p);
 }
}
export function stockSummaryRows(result,model){
 if(!result?.registryConfirmed||result.ambiguous||!model)return [];
 const seen=new Set(),out=[];
 for(const r of result.rows||[]){
  const h=model.state.holdings[r.id],i=model.state.catalog[h?.instrumentId];
  if(!i||h.archived||seen.has(r.id)||!names[r.account]||h.account!==r.account)continue;
  seen.add(r.id);
  const confirmed=r.kind==='new'?result.positionConfirmed===true:Number.isSafeInteger(result.legacyRevision)&&result.legacyRevision>0;
  const cost=confirmed&&Number.isFinite(r.cost)&&r.cost>=0?r.cost:null,value=confirmed&&Number.isFinite(r.value)&&r.value>=0?r.value:null;
  const profit=cost===null||value===null?null:value-cost;
  out.push({id:r.id,account:r.account,name:i.market==='US'?i.symbol:i.name||i.symbol,cost,value,profit,returnPct:profit!==null&&cost>0?profit/cost*100:null,date:confirmed?r.quoteDate:null});
 }
 return out;
}
function paintStockSummary(doc,result,model,excluded=new Set()){
 const host=doc.getElementById('account-stock-summary-rows');if(!host)return;
 host.replaceChildren();
 const rows=stockSummaryRows(result,model).filter(r=>!excluded.has(r.id));
 const add=(p,tag,txt)=>{const n=doc.createElement(tag);n.textContent=txt;p.append(n);return n;};
 if(!rows.length){add(host,'p','확인된 종목별 기록 대기');return;}
 add(host,'p','공통 보유기록·평가가격 기준 · 배당 제외 · 계좌 직접입력 금액과 다를 수 있음');
 for(const account of ['toss-kr','toss-us','kiwoom-isa']){
  const group=rows.filter(r=>r.account===account);if(!group.length)continue;
  add(host,'h4',names[account]+' · '+group.length+'종목');
  const table=add(host,'table','');table.setAttribute('aria-label',names[account]+' 종목별 참고 평가');
  const head=add(add(table,'thead',''),'tr','');
  for(const label of ['종목','총투자금','평가금액','평가손익'])add(head,'th',label).scope='col';
  const body=add(table,'tbody','');
  for(const r of group){
   const tr=add(body,'tr','');add(tr,'th',r.name).scope='row';
   add(tr,'td',won(r.cost));add(tr,'td',won(r.value));
   const td=add(tr,'td',r.profit===null?'미확인':(r.profit>0?'+':'')+won(r.profit));td.dataset.profit=r.profit===null?'unknown':r.profit<0?'loss':r.profit>0?'gain':'flat';
   if(r.returnPct!==null)add(td,'small',(r.returnPct>0?'+':'')+r.returnPct.toFixed(2)+'%');
  }
 }
}
// Display-only removal: no alterations to the model, balances, decisions or payout history.
export function removedCardSelectors(excluded){
 const selectors=[];
 for(const a of aliases){
  if(!excluded.has(holdingId(a.account,instrument(a))))continue;
  if(a.account==='kiwoom-isa')selectors.push('#funds .fund[data-id="'+a.legacyId+'"]');
  else if(a.account==='toss-kr')selectors.push('[data-toss-div-card="'+a.legacyId+'"]');
  else if(a.symbol==='SPCX')selectors.push('#us-other-holding-card');
  else selectors.push('#us-cards .us-card[data-us="'+a.legacyId+'"]');
 }
 return selectors;
}
function paintRemovedCards(doc,excluded){
 if(!doc.head)return;
 let style=doc.getElementById('v17-removed-card-style');
 if(!style){style=doc.createElement('style');style.id='v17-removed-card-style';doc.head.append(style);}
 const selectors=removedCardSelectors(excluded);
 style.textContent=selectors.length?selectors.join(',')+'{display:none!important}':'';
}
export function unifiedAccountDisplay(result,model){
 const active=Object.values(model?.state?.holdings||{}).filter(h=>!h.archived&&model.added.includes(h.id));
 if(!active.length)return null;
 const ids=new Set(active.map(h=>h.id));
 const rows=result?.rows||[];
 const ready=result?.registryConfirmed===true&&result?.positionConfirmed===true&&!result.ambiguous&&Number.isSafeInteger(result.legacyRevision)&&result.legacyRevision>0&&rows.filter(r=>r.kind==='new').length===ids.size&&rows.filter(r=>r.kind==='new').every(r=>ids.has(r.id))&&new Set(rows.map(r=>r.id)).size===rows.length&&rows.every(r=>['kiwoom-isa','toss-kr','toss-us'].includes(r.account)&&Number.isFinite(r.cost)&&r.cost>=0&&Number.isFinite(r.value)&&r.value>=0&&(r.qty===0||/^\d{8}$/.test(r.quoteDate||'')));
 if(!ready)return {status:'pending',newCount:active.length};
 const group=accounts=>{
  const r=rows.filter(x=>accounts.includes(x.account)),dates=[...new Set(r.filter(x=>x.qty>0).map(x=>x.quoteDate))].sort().map(x=>x.slice(0,4)+'-'+x.slice(4,6)+'-'+x.slice(6));
  const invested=r.reduce((s,x)=>s+x.cost,0),value=r.reduce((s,x)=>s+x.value,0);
  return {invested,value,count:r.length,date:dates[0]||null,priceRange:dates.length?dates[0]+(dates.length>1?' ~ '+dates.at(-1):''):null};
 };
 const toss=group(['toss-kr','toss-us']),kiwoom=group(['kiwoom-isa']);
 if(![toss,kiwoom].every(x=>Number.isFinite(x.invested)&&Number.isFinite(x.value)))return {status:'pending',newCount:active.length};
 return {status:'ready',newCount:active.length,toss,kiwoom};
}

 // Read-only cards for newly registered US positions. Use the same confirmed
 // valuation rows as the combined reference, never the legacy card ledger.
// Strategy identity is separate from history evidence and account/owner settings.
 // Descriptors are routing metadata, not verified signals or a permission to trade.
const strategyProfile=(id,route,legacyId=null,replay='not-supported')=>Object.freeze({id,route,legacyId,replay});
const UNKNOWN_PROFILE=strategyProfile('unassigned','wait');
const US_PROFILES=Object.freeze({
 SCHD:strategyProfile('us-core-technical','legacy-us','schd','engine'),
 SPYM:strategyProfile('us-core-technical','legacy-us','spym','engine'),
 AGNC:strategyProfile('us-mortgage-reit','legacy-us','agnc','engine'),
 CONY:strategyProfile('us-cony','legacy-us','cony','paused'),
 SPCX:strategyProfile('us-reference-only','reference','spacex','reference'),
 JEPQ:strategyProfile('us-jepq-accumulation','jepq',null)
});
const ISA_PROFILES=Object.freeze({
 reit:strategyProfile('kr-linked-reit','isa-plan','reit'),
 sol:strategyProfile('kr-sol-technical','isa-plan','sol'),
 robot:strategyProfile('kr-growth-technical','isa-plan','robot'),
 space:strategyProfile('kr-growth-technical','isa-plan','space'),
 sofr:strategyProfile('kr-scheduled-sofr','isa-plan','sofr'),
 tr:strategyProfile('kr-target-tr','isa-plan','tr')
});
const KR_RECOVERY_PROFILE=strategyProfile('kr-recovery-review','kr-review');
const ACCOUNT_POLICY=Object.freeze({'kiwoom-isa':'isa-settings-and-budget','toss-kr':'confirmed-basis-review-only','toss-us':'us-confirmed-basis-and-existing-owner-rules'});
// The input must identify a canonical registered instrument; the caller still
// has to independently confirm registry, holding, evidence and owner settings.
export function resolveAnalysisProfile({account,market,venue,symbol}={}){
 const unknown={profile:UNKNOWN_PROFILE,accountPolicy:null};
 let i;
 try{i=instrument({market,venue,symbol,name:symbol});holdingId(account,i);}catch(_){return unknown;}
 if(i.market!==market||i.venue!==venue||i.symbol!==symbol)return unknown;
 const accountPolicy=ACCOUNT_POLICY[account];
 if(account==='toss-us')return {profile:Object.hasOwn(US_PROFILES,symbol)?US_PROFILES[symbol]:UNKNOWN_PROFILE,accountPolicy};
 // The existing Toss KR rule is account-wide and review-only, even for new instruments.
 if(account==='toss-kr')return {profile:KR_RECOVERY_PROFILE,accountPolicy};
 const a=aliases.find(a=>a.account===account&&a.market===market&&a.venue===venue&&a.symbol===symbol);
 return {profile:a&&Object.hasOwn(ISA_PROFILES,a.legacyId)?ISA_PROFILES[a.legacyId]:UNKNOWN_PROFILE,accountPolicy};
}
const JEPQ_PRICE_RULE=Object.freeze({stopAbove:1.05,stopBelow:.90,buyFrom:.95,buyThrough:1.03,volumeRisk:1.5,eps:1e-10});
// JEPQ only: proposed technical accumulation rule, direction only, no orders.
export function jepqPriceDirection(close,ma20,{volumeRatio,deadCross,ma5,maRising}={}){
 const wait=reason=>({type:'wait',reason});
 if(!positive(close)||!positive(ma20)||!positive(ma5)||!Number.isFinite(volumeRatio)||volumeRatio<0||typeof deadCross!=='boolean'||typeof maRising!=='boolean')return wait('거래량·이동평균 지표 확인 대기');
 const ratio=close/ma20,{stopAbove,stopBelow,buyFrom,buyThrough,volumeRisk,eps}=JEPQ_PRICE_RULE;
 if(ratio>stopAbove+eps)return {type:'stop',reason:'20일선 대비 5% 초과 · 추격매수 중지'};
 if(ratio<stopBelow-eps)return {type:'stop',reason:'20일선 대비 10% 초과 하락 · 추가매수 중지'};
 if(deadCross||(volumeRatio>=volumeRisk&&close<ma20&&ma5<ma20&&!maRising))return wait('데드크로스 또는 거래량 급증·약세 위험 확인 대기');
 if(ratio>=buyFrom-eps&&ratio<=buyThrough+eps)return {type:'buy',reason:'20일선 -5%~+3% · 위험 조건 미감지 · 소액 정액 적립 검토'};
 return wait('20일선 기준 매수 가격 구간 대기');
}
export function jepqSavedDirection({daily,basis,confirmed=false,now=new Date()}={}){
 const wait=reason=>({type:'wait',reason,date:null});
 const q=daily?.bySymbol?.JEPQ;
 if(!confirmed||!basis||!Number.isFinite(basis.qty)||basis.qty<0||(basis.qty>0&&!positive(basis.avgKRW)))return wait('서버 보유기록 확인 대기');
 const evidence=auditUSWindow(daily,'JEPQ',now);
 if(!evidence.ok)return wait(evidence.reason==='packet'?'최신 확정 일봉 확인 대기':'분할 보정 일봉·저장 지표 검증 대기');
 const m=evidence.audit.rows[0].metrics;
 // USD daily close and USD averages use the same adjustment basis, independent of FX.
 return {...jepqPriceDirection(q.close,m.ma20,m),date:evidence.date};
}
export function newUSCardRows(model,result,daily,now=new Date()){
 if(!model||!result?.registryConfirmed||result.ambiguous)return [];
 const out=[];
 for(const r of result.rows||[]){
  if(r.kind!=='new'||r.account!=='toss-us'||!model.added.includes(r.id))continue;
  const h=model.state.holdings[r.id],i=model.state.catalog[h?.instrumentId];
  if(!h||h.archived||i?.market!=='US')continue;
  const q=daily?.bySymbol?.[i.symbol],expected=closeContext(now).expected;
  const valid=!!expected&&daily?.schema==='us-private-daily-v17'&&daily.cachedOnly===true&&daily.expectedDate===expected&&q?.symbol===i.symbol&&q.date===expected&&q.currency==='USD'&&q.status==='ready'&&verifiedUSSplit(q)&&auditSavedUS(q,i.symbol,now).ok;
  const rate=r.quote?.fxRate;
  const ma=valid&&positive(rate)&&r.quote?.date===q.date&&r.quote?.kind==='us-daily-reference-fx'&&r.quote.usd===q.close?{ma5:q.trend.ma5*rate,ma20:q.trend.ma20*rate,date:q.date}:null;
  const direction=i.symbol==='JEPQ'?jepqSavedDirection({daily,basis:r,confirmed:result.positionConfirmed===true,now}):null;
  out.push({bandMetrics:valid&&i.symbol==='JEPQ'?auditSavedUS(q,i.symbol,now).rows[0]?.metrics:null,direction,id:r.id,symbol:i.symbol,name:i.name,qty:r.qty??null,avgKRW:r.avgKRW??null,cost:r.cost??null,value:r.value??null,profit:r.profit??null,returnPct:r.returnPct??null,payout:r.netDistributionsKRW??null,quote:r.quote??null,ma,positionConfirmed:result.positionConfirmed===true});
 }
 return out;
}
export function paintNewUSCards(doc,rows){
 const host=doc.getElementById('us-cards');if(!host)return;
 let extra=doc.getElementById('v17-new-us-cards');
 if(!extra){extra=doc.createElement('div');extra.id='v17-new-us-cards';host.append(extra);}
 extra.replaceChildren();extra.hidden=!rows.length;
 const heading=doc.getElementById('v17-us-card-heading');if(heading)heading.textContent='미국 주식 · '+(5+rows.length)+'종목';
 const add=(p,tag,cls,s)=>{const e=doc.createElement(tag);e.className=cls;e.textContent=s;p.append(e);return e;};
 const money=n=>Number.isFinite(n)?won(n):'미확인';
 const signed=n=>Number.isFinite(n)?(n>0?'+':'')+won(n):'미확인';
 const precise=n=>Number.isFinite(n)?n.toLocaleString('ko-KR',{minimumFractionDigits:2,maximumFractionDigits:2})+'원':'미확인';
 const fmtDate=s=>typeof s==='string'&&/^\d{8}$/.test(s)?s.slice(0,4)+'-'+s.slice(4,6)+'-'+s.slice(6):s||'미확인';
 for(const r of rows){
  const card=add(extra,'article','us-card us-list-row','');card.setAttribute('data-v17-new-us',r.symbol);
  const top=add(card,'div','us-list-top',''),title=add(top,'span','v17-us-title','');
  const direction=r.symbol==='JEPQ'&&['buy','stop','wait'].includes(r.direction?.type)?r.direction:{type:'wait',reason:r.symbol==='JEPQ'?'검증 일봉 확인 대기':'별도 매수 기준 미설정'};
  add(title,'strong','us-list-ticker',r.symbol);add(title,'strong','us-card-signal-action state-'+direction.type,directionLabel(direction.type));
  add(top,'b','us-list-price',money(r.quote?.amountKRW));
  add(card,'span','us-list-source',r.quote?(r.quote.kind==='us-daily-reference-fx'?'미국 확정 일봉 × 참고환율':'참고 평가가격')+' · '+fmtDate(r.quote.date)+(r.quote.fxDate?' · 환율 '+fmtDate(r.quote.fxDate):''):'공식 참고가격 확인 대기');
  const signal=add(card,'div','us-card-signal state-'+direction.type,'');add(signal,'span','us-card-signal-note',(r.symbol==='JEPQ'?'기술적 참고 · 정기적립 실행 여부와 별개 · ':'')+direction.reason+(direction.date?' · '+fmtDate(direction.date)+' 확정 일봉':'')+' · 실제 주문 아님');
  const m=add(card,'div','us-card-ma20','');const mh=add(m,'div','us-ma-heading','');add(mh,'b','','20일 이동평균선');add(mh,'strong','',precise(r.ma?.ma20));
  if(r.ma&&positive(r.ma.ma20)&&positive(r.quote?.amountKRW)){
   const diff=r.quote.amountKRW-r.ma.ma20,relative=diff/r.ma.ma20*100;
   const cmp=add(m,'div','us-ma-comparison','비교가격 '+money(r.quote.amountKRW)+' · 20일선 대비 ');add(cmp,'b',diff>=0?'us-positive':'us-negative',signed(diff)+' ('+(relative>0?'+':'')+relative.toFixed(2)+'%)');
   add(m,'div','us-ma-foot','5일선 '+precise(r.ma.ma5)+' · 기준 '+fmtDate(r.ma.date)+' 확정 일봉');
   add(m,'div','us-ma-foot','달러 이평선의 원화 환산값');
  }else add(m,'div','us-ma-foot','검증된 이동평균선 확인 대기');
  // The verified price-only illustration does not require private holdings.
  // It never promotes the gated current direction or invents a missing average.
  if(r.symbol==='JEPQ'){
   let shown=false;
   if(r.ma&&r.bandMetrics&&positive(r.quote?.fxRate)&&r.quote.date===r.ma.date){
    const t=r.bandMetrics,rate=r.quote.fxRate,ma20=r.ma.ma20;
    const html=doc.defaultView?.ISA_US_SIGNAL?.priceBand?.({price:r.quote.amountKRW,ma5:r.ma.ma5,ma20,avg:r.positionConfirmed?r.avgKRW:null,edges:[.90,.95,1,1.03,1.05].map(v=>ma20*v),classify:p=>jepqPriceDirection(p/rate,t.ma20,t).type,date:r.ma.date});
    if(html){const wrap=doc.createElement('div');wrap.innerHTML=html;const band=wrap.firstElementChild;
     if(!r.direction?.date)add(band,'div','sub','보유기록 미확인 · 기술적 참고 구간 · 현재 판단 보류');
     m.replaceWith(band);shown=true;}
   }
   if(!shown){add(m,'div','sub','가격별 판단 구간 · 검증된 확정 일봉·참고환율 확인 대기');}
  }
  const holdings=add(card,'div','us-card-holding','');
  add(holdings,'div','', '보유 '+(Number.isFinite(r.qty)?r.qty+'주':'미확인')+' · 평단 '+precise(r.avgKRW));
  add(holdings,'div','us-card-pnl', '투자원금 '+money(r.cost)+' · 참고 평가 '+money(r.value));
  add(holdings,'div','us-card-pnl '+(Number.isFinite(r.profit)?r.profit<0?'us-negative':'us-positive':''),'평가손익 '+signed(r.profit)+(Number.isFinite(r.returnPct)?' ('+(r.returnPct>0?'+':'')+r.returnPct.toFixed(2)+'%)':''));
  add(holdings,'div','us-card-dividend', '누적 세후 배당·분배금 '+money(r.payout));
  add(holdings,'small','sub',r.positionConfirmed?'신규 종목 통합 참고 평가에 포함 · 상단 합산 상태 별도 표시':'서버 투자기록 확인 대기');
 }
}

// Single daily receipt entry, routed to the established market-specific save
// handlers. No new storage keys, migrations, account overrides or cloud writes.
// Read existing validated ledgers only. Never merge opening balances into dated rows.
export function receiptHistoryRows(win,selection){
 try{
  if(!selection||typeof selection.id!=='string')return null;
  let rows;
  if(selection.market==='kr'){
   const all=win.ISA_KR_DIVIDENDS?.ledger?.();
   if(!Array.isArray(all))return null;
   rows=all.filter(r=>r.symbol===selection.id);
  }else if(selection.market==='us'||selection.market==='new'){
   const id=selection.market==='new'?'v17:'+selection.id.toLowerCase():selection.id.toLowerCase();
   rows=win.ISA_US_KRW?.distributionStats?.(id)?.rows;
   if(!Array.isArray(rows))return null;
   rows=rows.filter(r=>r.id===id);
  }else return null;
  return rows.filter(r=>{
   if(!/^\d{4}-\d{2}-\d{2}$/.test(r.date||'')||!Number.isFinite(r.net)||r.net<=0)return false;
   const d=new Date(r.date+'T00:00:00Z');
   return Number.isFinite(+d)&&d.toISOString().slice(0,10)===r.date;
  }).map(r=>({date:r.date,net:r.net,reinvest:Number.isFinite(r.reinvest)&&r.reinvest>=0?r.reinvest:null})).sort((a,b)=>b.date.localeCompare(a.date));
 }catch(_){return null;}
}
// Read only the established sync snapshots. Historical backup rows may have
// been intentionally removed; never restore them or count them as live receipts.
export function receiptBackupHistory(win,selection,current=[],now=new Date()){
 if(!selection||typeof selection.id!=='string'||!['kr','us','new'].includes(selection.market)||!Array.isArray(current))return [];
 const kr=selection.market==='kr',id=kr?selection.id:selection.market==='new'?'v17:'+selection.id.toLowerCase():selection.id.toLowerCase();
 const ledgerKey=kr?'isa-kr-distribution-ledger-v1':'isa-us-distributions-krw-v1';
 const sources=[['isa-portfolio-sync-base-v1','동기화 저장본'],['isa-portfolio-sync-backup-v1','이전 백업'],['isa-portfolio-sync-initial-backup-v1','최초 백업']];
 const today=day(now),active=new Set(current.map(r=>r.date)),found=new Map();
 for(const [key,source] of sources){
  try{
   const snap=JSON.parse(win.localStorage.getItem(key)||'null'),raw=snap?.data?.[ledgerKey];
   if(typeof raw!=='string')continue;
   const rows=JSON.parse(raw);if(!Array.isArray(rows)||rows.length>500)continue;
   for(const r of rows){
    if(!r||(kr?r.symbol:typeof r.id==='string'?r.id.toLowerCase():null)!==id||typeof r.key!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(r.date||'')||active.has(r.date)||r.date.replaceAll('-','')>today)continue;
    const d=new Date(r.date+'T00:00:00Z'),net=Number(r.net);
    if(!Number.isFinite(+d)||d.toISOString().slice(0,10)!==r.date||r.net===null||!Number.isFinite(net)||net<=0||net>1e9)continue;
    const reinvest=r.reinvest==null?null:Number(r.reinvest);
    const entry={date:r.date,net,reinvest:Number.isFinite(reinvest)&&reinvest>=0&&reinvest<=net?reinvest:null,source};
    if(!found.has(r.date))found.set(r.date,new Map());
    const variants=found.get(r.date),sig=JSON.stringify([entry.net,entry.reinvest]);
    if(!variants.has(sig))variants.set(sig,entry);
   }
  }catch(_){}
 }
 return [...found.values()].flatMap(m=>m.size===1?[...m.values()]:[...m.values()].map(r=>({...r,conflict:true}))).sort((a,b)=>b.date.localeCompare(a.date));
}
export function paintReceiptBackupHistory(doc,host,rows){
 if(!host||!rows.length)return;
 const add=(p,tag,value)=>{const n=doc.createElement(tag);n.textContent=value;p.append(n);return n;};
 const heading=add(host,'p','과거 백업 지급내역 · 참고용');heading.style.cssText='font-size:.83rem;font-weight:700;margin:10px 0 4px';
 const note=add(host,'p','현재 장부에 없는 과거 기록 · 누적금에 추가하지 않음');note.className='sub';note.style.margin='0 0 4px';
 for(const r of rows){
  const p=add(host,'p',r.date+' · '+r.net.toLocaleString('ko-KR',{maximumFractionDigits:2})+'원'+(r.reinvest===null?'':' · 재투자 '+r.reinvest.toLocaleString('ko-KR',{maximumFractionDigits:2})+'원')+' · '+r.source+(r.conflict?' · 금액 불일치':''));
  p.className='sub';p.style.margin='3px 0';
 }
}
// Presentation-only union of the active ledger and user-supplied reference.
// Monthly aggregates never become invented receipt dates or ledger entries.
export function unifiedReceiptRows(selection,current,backup,source){
 const rows=(current||[]).map(r=>({...r})),reference=(backup||[]).map(r=>({...r,referenceLabel:r.conflict?'백업 불일치':'백업 참고'}));
 const key=selection?.market==='us'?'us:'+selection.id.toLowerCase():selection?.market==='kr'?selection.id:null;
 const dates=key?Object.entries(source?.dates?.[key]||{}):[];
 const months=key?Object.entries(source?.months?.[key]||{}):[];
 for(const [date,net] of dates){
  const live=rows.filter(r=>r.date===date);
  if(live.some(r=>Math.abs(r.net-net)<.005))continue;
  const found=reference.find(r=>r.date===date&&Math.abs(r.net-net)<.005);
  if(found){found.referenceLabel=live.length?'원본 불일치':'원본 확인';continue;}
  rows.push({date,net,reinvest:null,referenceLabel:live.length?'원본 불일치':'원본 확인',conflict:live.length>0});
 }
 // A matching source record supersedes an identical backup row only in the view.
 for(const r of reference)if(!rows.some(v=>v.date===r.date&&Math.abs(v.net-r.net)<.005))rows.push(r);
 for(const [month,net] of months){
  const dated=rows.filter(r=>r.date.length===10&&r.date.startsWith(month+'-'));
  const sum=dated.reduce((n,r)=>n+r.net,0);
  if(dated.length&&!dated.some(r=>r.conflict)&&Math.abs(sum-net)<.005)continue;
  rows.push({date:month,net,reinvest:null,month:true,overlap:dated.length>0,referenceLabel:dated.length?'월합계 · 중복 가능':'월합계 · 일자 미확인'});
 }
 return rows.length?rows.sort((a,b)=>b.date.localeCompare(a.date)):current===null?null:[];
}
export function paintReceiptHistory(doc,host,rows,payout){
 if(!host)return;
 host.replaceChildren();
 const add=(parent,tag,value)=>{const n=doc.createElement(tag);n.textContent=value;parent.append(n);return n;};
 const money=n=>n.toLocaleString('ko-KR',{maximumFractionDigits:2})+'원';
 const title=add(host,'strong','날짜별 지급내역'+(Array.isArray(rows)?' · '+(rows.some(r=>r.month)?rows.filter(r=>!r.month).length+'건 / '+rows.filter(r=>r.month).length+'개월':rows.length+'건'):''));
 title.style.fontSize='.84rem';
 if(rows===null){const n=add(host,'p','지급내역 확인 대기');n.className='sub';return;}
 if(!rows.length){const n=add(host,'p',Number.isFinite(payout?.amount)&&payout.amount>0?'누적액만 등록됨 · 날짜별 기록 없음':'날짜별 지급기록 없음');n.className='sub';n.style.margin='4px 0';return;}
 const list=doc.createElement('div');list.style.cssText='max-height:210px;overflow-y:auto;';host.append(list);
 const table=doc.createElement('table');table.style.cssText='width:100%;border-collapse:collapse;font-size:.78rem;font-variant-numeric:tabular-nums;';list.append(table);
 const row=(parent,tag,values)=>{const tr=doc.createElement('tr');parent.append(tr);values.forEach((v,i)=>{const cell=add(tr,tag,v);cell.style.cssText='padding:5px 2px;border-bottom:1px solid #35435a;text-align:'+(i?'right':'left')+';white-space:nowrap;';if(tag==='th')cell.setAttribute('scope','col');});};
 const head=doc.createElement('thead');table.append(head);row(head,'th',['지급일','세후 수령액','재투자']);
 const body=doc.createElement('tbody');table.append(body);
 for(const r of rows){
  row(body,'td',[r.date,money(r.net),r.reinvest===null?'미입력':money(r.reinvest)]);
  if(r.referenceLabel){
   const tr=body.lastElementChild||body.children?.[body.children.length-1],cell=tr?.firstElementChild||tr?.children?.[0];
   if(cell){const note=add(cell,'small',r.referenceLabel);note.style.cssText='display:block;white-space:normal;font-size:.68rem;color:#a8b5ce;';}
  }
 }
 if(rows.some(r=>r.referenceLabel)){
  const n=add(host,'p','월별·원본·백업 기록은 표시용이며 누적액에 다시 합산하지 않음');n.className='sub';n.style.margin='4px 0';
 }

 if(!rows.some(r=>r.overlap||r.conflict||r.referenceLabel==='백업 참고'||r.referenceLabel==='백업 불일치')&&Number.isFinite(payout?.amount)&&Math.abs(payout.amount-rows.reduce((sum,r)=>sum+r.net,0))>.005){
  const n=add(host,'p','날짜별 기록 합계와 누적액 차이 있음 · 기존 누적 기준 별도');n.className='sub';n.style.margin='4px 0';
 }
}
// User-supplied historical reference only. Keep private amounts in the user's
// browser, not the repository, and never feed them into balances or signals.
const RECEIPT_SOURCE_KEY='isa-receipt-source-reference-v1';
export function validateReceiptSource(raw){
 if(!raw||raw.v!==1||!raw.months||!raw.dates)return null;
 const keyOk=k=>/^(?:us:[a-z0-9.\-]+|(?:kiwoom|toss):[a-z0-9]+)$/.test(k);
 const result={v:1,months:{},dates:{}};
 let count=0;
 for(const kind of ['months','dates']){
  const group=raw[kind];if(!group||typeof group!=='object'||Array.isArray(group))return null;
  for(const [key,entries] of Object.entries(group)){
   if(!keyOk(key)||!entries||typeof entries!=='object'||Array.isArray(entries))return null;
   result[kind][key]={};
   for(const [date,net] of Object.entries(entries)){
    if(++count>600||!Number.isFinite(net)||net<=0||net>1e9)return null;
    if(kind==='months'){if(!/^20\d{2}-(?:0[1-9]|1[0-2])$/.test(date))return null;}
    else{if(!/^20\d{2}-\d{2}-\d{2}$/.test(date))return null;const d=new Date(date+'T00:00:00Z');if(!Number.isFinite(+d)||d.toISOString().slice(0,10)!==date)return null;}
    result[kind][key][date]=net;
   }
  }
 }
 return count?result:null;
}
export function readReceiptSource(win){
 try{return validateReceiptSource(JSON.parse(win.localStorage.getItem(RECEIPT_SOURCE_KEY)||'null'));}catch(_){return null;}
}
export function importReceiptSource(win){
 const prefix='#receipt-reference=';
 if(!String(win.location?.hash||'').startsWith(prefix))return '';
 try{
  const raw=decodeURIComponent(win.location.hash.slice(prefix.length));
  if(raw.length>30000)throw Error('size');
  const data=validateReceiptSource(JSON.parse(raw));if(!data)throw Error('format');
  const prev=readReceiptSource(win)||{v:1,months:{},dates:{}};
  for(const kind of ['months','dates'])for(const [key,rows] of Object.entries(data[kind])){
   for(const [date,net] of Object.entries(rows))if(prev[kind][key]?.[date]!==undefined&&prev[kind][key][date]!==net)throw Error('conflict');
   prev[kind][key]={...prev[kind][key],...rows};
  }
  const checked=validateReceiptSource(prev);if(!checked)throw Error('combined');
  win.localStorage.setItem(RECEIPT_SOURCE_KEY,JSON.stringify(checked));
  if(JSON.stringify(readReceiptSource(win))!==JSON.stringify(checked))throw Error('save');
  return '엑셀 과거 지급내역 참고자료 저장 완료 · 누적액 변경 없음';
 }catch(_){return '과거 지급내역 참고자료 확인 실패 · 기존 기록 유지';}
 finally{try{win.history.replaceState(win.history.state,'',win.location.pathname+win.location.search);}catch(_){}}
}
export function paintReceiptSource(doc,host,selection,source,current=[],backup=[]){
 if(!host||!source||!selection||selection.market==='new')return;
 const key=selection.market==='us'?'us:'+selection.id.toLowerCase():selection.id;
 const months=Object.entries(source.months[key]||{}).sort((a,b)=>b[0].localeCompare(a[0]));
 const dates=Object.entries(source.dates[key]||{}).sort((a,b)=>b[0].localeCompare(a[0]));
 if(!months.length&&!dates.length)return;
 const add=(p,tag,value)=>{const n=doc.createElement(tag);n.textContent=value;p.append(n);return n;};
 const money=n=>n.toLocaleString('ko-KR',{maximumFractionDigits:2})+'원';
 const wrap=doc.createElement('section');wrap.style.cssText='margin:10px 0 0;min-width:0;';host.append(wrap);
 const line=(text)=>{const n=add(wrap,'p',text);n.className='sub';n.style.margin='4px 0';return n;};
 const title=add(wrap,'strong','엑셀 과거 지급내역 · 참고');title.style.fontSize='.84rem';
 if(dates.length){
  line('원본 지급일 '+dates.length+'건 · 합계 '+money(dates.reduce((n,r)=>n+r[1],0)));
  for(const [date,net] of dates){
   const match=[...current,...backup].filter(r=>r.date===date);
   if(match.some(r=>Math.abs(r.net-net)<.005))continue;
   line(date+' · '+money(net)+(match.length?' · 기존 금액과 불일치':' · 원본 확인 / 장부 미등록'));
  }
 }
 if(months.length){
  line('월별 합계 · 실제 지급일 미확인 · '+money(months.reduce((n,r)=>n+r[1],0)));
  for(const [month,net] of months)line(month+' · '+money(net));
 }
 line('기존 누적 분배금에 다시 더하지 않음');
}
function mountReceiptEntry(doc,win,group,heading){
 const $=id=>doc.getElementById(id),kr=$('kr-div-symbol'),us=$('us-distribution-ticker');
 if(!kr||!us||$('v17-receipt-entry'))return;
 const box=doc.createElement('div');box.id='v17-receipt-entry';box.className='panel';
 box.innerHTML='<div class="kr-div-form"><label class="kr-div-wide">계좌·종목<select id="v17-receipt-symbol"></select></label>'+
 '<label class="kr-div-wide" id="v17-receipt-date-label">실제 지급일<input type="date" id="v17-receipt-date"></label>'+
 '<label>세후 실수령액 (원)<input type="number" min="0.01" step="0.01" inputmode="decimal" id="v17-receipt-net" placeholder="이번 입금액"></label>'+
 '<label>재투자 금액 (원)<input type="number" min="0" step="0.01" inputmode="decimal" id="v17-receipt-reinvest" value="0"></label></div>'+
 '<input type="hidden" id="v17-receipt-gross" value=""><input type="hidden" id="v17-receipt-tax" value="">'+
 '<button type="button" id="v17-receipt-save">입금액 저장</button><div id="v17-receipt-new-slot" hidden></div>'+
 '<p id="v17-receipt-current" aria-live="polite" style="display:flex;justify-content:space-between;gap:8px;align-items:center"></p>'+ 
 '<section id="v17-receipt-history" aria-label="선택 종목 날짜별 지급내역" aria-live="polite" style="min-width:0;margin:10px 0 0"></section>'+ 
 '<p class="sub" id="v17-receipt-result" role="status"></p>';
 heading.after(box);
 const picker=$('v17-receipt-symbol');
 const kiwoomOptions=doc.createElement('optgroup');kiwoomOptions.label='키움ISA';kiwoomOptions.dataset.market='kiwoom';
 const tossKR=doc.createElement('optgroup');tossKR.label='토스증권 · 국내';tossKR.dataset.market='kr';
 const tossUS=doc.createElement('optgroup');tossUS.label='토스증권 · 미국';tossUS.dataset.market='us';
 for(const old of kr.options){const option=old.cloneNode(true),isKiwoom=old.value.startsWith('kiwoom:');option.dataset.market=isKiwoom?'kiwoom':'kr';(isKiwoom?kiwoomOptions:tossKR).append(option);}
 for(const old of us.options){const option=doc.createElement('option');option.value='us:'+old.value;option.textContent=old.textContent;option.dataset.market='us';tossUS.append(option);}
 picker.append(kiwoomOptions,tossKR,tossUS);
 const date=$('v17-receipt-date');date.value=($('kr-div-date')?.value||$('us-distribution-date')?.value||'');date.max=date.value;
 const keys=['net','gross','tax','reinvest'];
 const selected=()=>{const v=picker.value;if(v.startsWith('new:'))return {id:v.slice(4),market:'new'};return v.startsWith('us:')?{id:v.slice(3),market:'us',account:'us'}:{id:v,market:'kr',account:v.startsWith('kiwoom:')?'kiwoom':'domestic'};};
 const amount=x=>x?.market==='new'?box.newReceiptAmount?.(x.id):x?.market==='us'?win.ISA_US_KRW?.netDividend?.(x.id):win.ISA_KR_DIVIDENDS?.getNet?.(x.id);
 const syncPicker=()=>{const x=selected();if(x.market==='new')return;const p=x.market==='us'?us:kr;p.value=x.id;p.dispatchEvent(new Event('change'));};
 const money=n=>Number.isFinite(n)?won(n):'미입력';
 function update(){
  const x=selected(),p=amount(x);
  const historyHost=$('v17-receipt-history'),receiptRows=receiptHistoryRows(win,x);
  const backupRows=receiptBackupHistory(win,x,receiptRows||[]);
  paintReceiptHistory(doc,historyHost,unifiedReceiptRows(x,receiptRows,backupRows,readReceiptSource(win)),p);
  $('v17-receipt-save').disabled=x.market==='new'&&!box.newReceiptReady?.(x.id);
  const line=$('v17-receipt-current'),label=doc.createElement('span'),total=doc.createElement('strong');
  label.textContent='누적 세후 분배금';total.textContent=money(p?.amount);total.style.color='#86efac';total.style.fontSize='1.2rem';line.replaceChildren(label,total);
  const warning=p?.unlinked?'기존 누적 기준 지급일 확인 필요':p?.kind==='ledger'?'날짜별 입력분 · 과거 누락 가능':'';
  if(warning){const note=doc.createElement('small');note.textContent=warning;note.className='sub';total.append(doc.createElement('br'),note);}

 }
 box.updateReceipt=update;
 picker.addEventListener('change',()=>{syncPicker();update();$('v17-receipt-result').textContent='';});
 $('v17-receipt-save').addEventListener('click',()=>{
  const x=selected(),result=$('v17-receipt-result'),v=Object.fromEntries(keys.map(k=>[k,$('v17-receipt-'+k).value.trim()]));
  const net=Number(v.net);
  if(!date.value||!date.checkValidity()||!v.net||!Number.isFinite(net)||net<=0||net>1e9||
    keys.slice(1).some(k=>v[k]&&(!Number.isFinite(Number(v[k]))||Number(v[k])<0||Number(v[k])>1e9))||
    (v.reinvest&&Number(v.reinvest)>net)||(v.gross&&v.tax&&(Number(v.tax)>Number(v.gross)||Math.abs(Number(v.gross)-Number(v.tax)-net)>2))){
   result.textContent='지급일과 세후 실수령액 및 선택 금액을 확인하세요.';return;
  }
  if(x.market==='new'){
   const msg=box.saveNewReceipt?.(x.id,date.value,net,Number(v.reinvest||0));
   result.textContent=msg||'저장 연결 확인 필요';
   if(msg?.startsWith('입금 기록 저장'))keys.forEach(k=>{$('v17-receipt-'+k).value=k==='reinvest'?'0':'';});
   update();return;
  }
  const prefix=x.market==='us'?'us-dist-':'kr-div-',oldDate=$(x.market==='us'?'us-distribution-date':'kr-div-date');
  const oldFields=keys.map(k=>$(prefix+k));
  if(oldFields.some(f=>!f||f.value.trim()!=='')){result.textContent='기존 상세 입력창에 저장하지 않은 금액이 있습니다. 먼저 확인해 주세요.';return;}
  const ledgerKey=x.market==='us'?'isa-us-distributions-krw-v1':'isa-kr-distribution-ledger-v1';
  const before=win.localStorage.getItem(ledgerKey),previous=amount(x)?.amount;
  syncPicker();oldDate.value=date.value;
  oldFields.forEach((f,i)=>{f.value=v[keys[i]];});
  $(x.market==='us'?'us-dist-add':'kr-div-save').click();
  const after=win.localStorage.getItem(ledgerKey),current=amount(x)?.amount;
  const msg=$(x.market==='us'?'us-dist-message':'kr-div-status')?.textContent||'기존 저장 결과 확인 필요';
  oldFields.forEach(f=>{f.value='';});
  if(before!==after){
   let saved=false;try{saved=JSON.parse(after).some(row=>(x.market==='us'?row.id:row.symbol)===x.id&&row.date===date.value&&Number(row.net)===net);}catch(_){}
   if(saved){
    keys.forEach(k=>{$('v17-receipt-'+k).value=k==='reinvest'?'0':'';});
    result.textContent=Number.isFinite(previous)&&current===previous?'기록 저장 · 누적액 기준에 이미 포함되었거나 기준일 확인 필요':'입금 기록 저장 · 동기화는 연결 상태에서 확인';
   }else result.textContent='저장 상태 확인 필요 · 기존 기록을 확인해 주세요.';
  }else result.textContent=msg;
  update();
 });
 $('v17-receipt-net').addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();$('v17-receipt-save').click();}});
 doc.addEventListener('isa-kr-dividends-updated',update);
 win.addEventListener('isa-us-valuation-refreshed',update);
 const imported=importReceiptSource(win);syncPicker();update();if(imported)$('v17-receipt-result').textContent=imported;
}
// Layout only: move existing editor nodes, preserving IDs, listeners and storage paths.
export function mountInvestmentNotePreviewLink(doc,win,actions){
 const origin=win.location?.origin??'';
 const personal=origin==='https://pdk7101.github.io'&&/^\/Jungho\/(?:index\.html)?$/.test(win.location?.pathname??'');
 if((!personal&&!/^https:\/\/(?:[a-z0-9-]+\.)?jungho-v17-preview\.pages\.dev$/.test(origin))||!actions||doc.getElementById('v17-invest-note-link'))return;
 const link=doc.createElement('a');link.id='v17-invest-note-link';link.className='outline';link.href='./research/note-ui-preview.html?storage='+(personal?'personal':'local');link.textContent='투자일지';actions.append(link);
}
export function mountManagementLayout(doc,win){
 const $=id=>doc.getElementById(id);
 const settings=$('dashboard-settings'),account=$('account-summary'),holdings=$('holdings-settings'),kr=$('kr-dividend-panel'),us=$('us-distribution-details');
 if(!settings||!account||!holdings||!kr||$('v17-management-hub'))return;
 const hub=doc.createElement('section');hub.id='v17-management-hub';hub.className='panel';hub.setAttribute('aria-labelledby','v17-management-title');
 const title=doc.createElement('h2');title.id='v17-management-title';title.textContent='투자기록 관리';
 const actions=doc.createElement('div');actions.className='v17-management-actions';
 const group=doc.createElement('details');group.id='v17-payout-inputs';group.className='panel';
 const groupTitle=doc.createElement('summary');groupTitle.textContent='세후 배당·분배금 입력';group.append(groupTitle);
 account.before(hub);hub.append(title,actions,settings);
 const note=doc.createElement('p');note.className='sub v17-management-note';
 note.textContent=win.location?.origin==='https://jungho-v17-preview.pages.dev'?'미리보기는 클라우드 읽기 전용 · 입력은 이 기기에만 저장됩니다. 실제 동기화 수정은 운영 화면에서 하세요.':'보유수량·원화 평단·세후 실제 입금액을 관리합니다. 실제 증권사 주문은 변경하지 않습니다.';
 actions.after(note);
 if(win.location?.origin==='https://jungho-v17-preview.pages.dev'){
  const a=doc.createElement('a');a.href='https://pdk7101.github.io/Jungho/';a.textContent='운영 입력 화면';note.append(' · ',a);
 }
 const heading=settings.querySelector(':scope > summary');if(heading)heading.textContent='입력 및 관리 설정';
 const holdTitle=holdings.querySelector(':scope > summary');if(holdTitle)holdTitle.textContent='보유수량·원화 평단';
 settings.insertBefore(holdings,heading?.nextSibling||null);holdings.after(group);
 group.append(kr);if(us)group.append(us);
 const krTitle=kr.querySelector(':scope > summary');if(krTitle)krTitle.textContent='국내 · 키움 ISA / 토스';
 const usTitle=us?.querySelector(':scope > summary');if(usTitle)usTitle.textContent='미국 · 토스';
 const baseline=$('account-dividend-edit');if(baseline)group.append(baseline);
 if(krTitle)krTitle.textContent='국내 기존 누적 기준·월별 지급내역 (상세)';
 if(usTitle)usTitle.textContent='미국 기존 지급내역·복원 (상세)';
 mountReceiptEntry(doc,win,group,groupTitle);
 if(win.location?.origin==='https://pdk7101.github.io'){
  const details=doc.createElement('details');details.className='panel';const summary=doc.createElement('summary');summary.textContent='기존 지급기록 확인·보정';details.append(summary);
  for(const node of [kr,us,baseline])if(node)details.append(node);
  details.id='v17-payout-recovery';group.append(details);
 }

 const quick=(label,target)=>{
  const b=doc.createElement('button');b.type='button';b.className='outline';b.textContent=label;b.setAttribute('aria-controls',target.id);
  b.addEventListener('click',()=>{if(win.location?.origin==='https://jungho-v17-preview.pages.dev'){settings.open=true;target.open=true;}else{const opening=!target.open;for(const other of [holdings,group])if(other!==target)other.open=false;target.hidden=!opening;target.open=opening;settings.open=false;if(!opening)return;}target.scrollIntoView?.({block:'nearest'});});actions.append(b);
 };
 quick('수량·평단',holdings);quick('분배금 입력',group);
 mountInvestmentNotePreviewLink(doc,win,actions);
 if(win.location?.origin!=='https://jungho-v17-preview.pages.dev'){
  if(heading)heading.textContent='관리 설정';
  // Keep native details and their toggle events; only hide closed duplicate headings.
  settings.before(holdings,group);
  const buttons=Array.from(actions.querySelectorAll('button'));
  for(const [i,target] of [holdings,group].entries()){
   const button=buttons[i];
   const paint=()=>{target.hidden=!target.open;button.setAttribute('aria-expanded',String(target.open));};
   button.setAttribute('aria-expanded','false');
   target.addEventListener('toggle',paint);
   paint();
  }
 }

 const extension=$('v17-extension'),intro=extension?.querySelector(':scope > .flex'),link=intro?.querySelector('a');
 if(link){link.textContent='종목 추가·삭제';actions.append(link);intro.hidden=true;}
 // Production menu cleanup: preserve existing nodes, IDs and listeners.
 if(win.location?.origin!=='https://jungho-v17-preview.pages.dev'){
  const advanced=doc.createElement('details');advanced.id='v17-advanced-settings';advanced.className='panel';
  const label=doc.createElement('summary');label.textContent='고급 설정 (필요할 때만)';advanced.append(label);
  for(const id of ['cap-settings','watch-budget-settings']){
   const node=$(id);if(node&&node.parentElement===settings)advanced.append(node);
  }
  // Keep connection controls available for recovery without duplicating routine status menus.
  const recovery=doc.createElement('details');recovery.className='panel';recovery.id='v17-connection-recovery';
  const recoveryTitle=doc.createElement('summary');recoveryTitle.textContent='연결 복구';recovery.append(recoveryTitle);
  for(const id of ['toss-broker-config','krx-private-config','personal-us-live']){
   const node=$(id);if(node&&node.parentElement===settings){recovery.append(node);node.open=false;}
  }
  const duplicate=$('krx-last-status');if(duplicate&&duplicate.parentElement===settings){duplicate.hidden=true;duplicate.open=false;}
  if(recovery.children.length>1)advanced.append(recovery);
  const payoutRecovery=$('v17-payout-recovery');if(payoutRecovery)advanced.append(payoutRecovery);
  if(advanced.children.length>1)settings.append(advanced);
  advanced.open=false;
 }
 // Secondary settings stay available, but do not interrupt daily input.
 const sub=settings.querySelector(':scope > p.sub');if(sub)sub.hidden=true;
 settings.open=false;holdings.open=false;group.open=false;kr.open=false;if(us)us.open=false;
 // Compact daily view: preserve actual nodes, event handlers and error recovery.
 // Diagnostics and secondary reference calculations remain accessible on demand.
 if(win.location?.origin!=='https://jungho-v17-preview.pages.dev')note.hidden=true;
 const fold=(id,label,node,after)=>{
  if(!node)return after;
  const d=doc.createElement('details');d.className='panel';d.id=id;
  const s=doc.createElement('summary');s.textContent=label;d.append(s);
  after.after(d);d.append(node);d.open=false;return d;
 };
 const auto=$('v17-auto-status');
 const unified=$('v17-unified-panel');if(unified)unified.open=false;
 if(win.location?.origin==='https://pdk7101.github.io'){
  const advanced=$('v17-advanced-settings')||settings;
  const diagnostic=doc.createElement('details');diagnostic.className='panel';diagnostic.id='v17-status-fold';
  const diagnosticTitle=doc.createElement('summary');diagnosticTitle.textContent='자동 조회·연결 상태';diagnostic.append(diagnosticTitle);if(auto)diagnostic.append(auto);advanced.append(diagnostic);
  const referenceFold=doc.createElement('details');referenceFold.className='panel';referenceFold.id='v17-reference-fold';
  const referenceTitle=doc.createElement('summary');referenceTitle.textContent='상세 평가·자료 확인';referenceFold.append(referenceTitle);if(extension)referenceFold.append(extension);advanced.append(referenceFold);
  if(intro){intro.hidden=true;intro.style.setProperty('display','none','important');}
 }else{
  const statusFold=fold('v17-status-fold','자동 조회·연결 상태',auto,account);
  fold('v17-reference-fold','추가 종목·상세 평가',extension,statusFold);
 }
 // One reversible display switch; no persisted settings or data changes.
 const main=account.closest('main');
 if(main){
  main.classList.add('v17-compact-cards');
  const toggle=doc.createElement('button');toggle.type='button';toggle.className='outline';toggle.id='v17-card-density';
  toggle.textContent='카드 상세 설명 보기';toggle.setAttribute('aria-pressed','false');
  toggle.addEventListener('click',()=>{
   const compact=main.classList.toggle('v17-compact-cards');
   toggle.textContent=compact?'카드 상세 설명 보기':'카드 상세 설명 접기';
   toggle.setAttribute('aria-pressed',String(!compact));
  });
  const funds=$('funds');if(funds)funds.before(toggle);
 }

}

// Preserve the original vertical scale and font proportions while expanding
// the plot horizontally to the rendered SVG viewport.
export function detailChartGeometry(width,height,baseHeight,right){
 const w=width*baseHeight/height,left=48,margin=340-right;
 if(!Number.isFinite(w)||w<=left+margin+20)return null;
 const ratio=(w-margin-left)/(right-left);
 return {width:w,x:v=>v<=left?v:v>=right?v+w-340:left+(v-left)*ratio,ratio};
}
function fitDetailChart(svg,cache){
 const rect=svg.getBoundingClientRect();
 if(rect.width<=0||rect.height<=0)return;
 let model=cache.get(svg);
 if(!model){
  const vb=svg.getAttribute('viewBox')?.split(/\s+/).map(Number);
  if(vb?.length!==4||vb[2]!==340||![150,184].includes(vb[3]))return;
  model={height:vb[3],right:vb[3]===150?322:326,nodes:Array.from(svg.querySelectorAll('line,text,polyline,circle,rect')).map(n=>({n,attrs:Object.fromEntries(['x','x1','x2','cx','width','points'].filter(k=>n.hasAttribute(k)).map(k=>[k,n.getAttribute(k)]))}))};
  cache.set(svg,model);
 }
 const g=detailChartGeometry(rect.width,rect.height,model.height,model.right);if(!g)return;
 const view='0 0 '+g.width.toFixed(3)+' '+model.height;
 if(svg.getAttribute('viewBox')===view)return;
 svg.setAttribute('viewBox',view);
 for(const {n,attrs} of model.nodes){
  for(const [k,v] of Object.entries(attrs)){
   if(k==='points'){n.setAttribute(k,v.trim().split(/\s+/).map(p=>{const [x,y]=p.split(',');return g.x(Number(x)).toFixed(2)+','+y;}).join(' '));}
   else if(k==='width'){n.setAttribute(k,(Number(v)*g.ratio).toFixed(2));}
   else if(k==='x'&&attrs.width!==undefined){const w=Number(attrs.width);n.setAttribute(k,(g.x(Number(v)+w/2)-w*g.ratio/2).toFixed(2));}
   else n.setAttribute(k,g.x(Number(v)).toFixed(2));
  }
 }
}
export function mountUnifiedCharts(doc,win){
 if(win.location?.origin!=='https://pdk7101.github.io')return null;
 const $=id=>doc.getElementById(id),kr=$('detail'),us=$('us-chart-panel'),old=$('selection');
 if(!kr||!us||!old||$('v17-chart-hub'))return null;
 const hub=doc.createElement('details');hub.id='v17-chart-hub';hub.className='detail';
 const title=doc.createElement('summary');title.textContent='종목별 차트·상세 분석';
 const picker=doc.createElement('select');picker.id='v17-chart-symbol';picker.setAttribute('aria-label','종목 선택');picker.style.margin='10px 0';
 const extra=doc.createElement('div');extra.className='us-detail';extra.hidden=true;
 kr.before(hub);hub.append(title,picker,kr,us,extra);
 for(const node of [kr,us]){
  node.open=true;node.style.cssText='margin:0;padding:0;border:0;background:transparent;box-shadow:none';
  const summary=node.querySelector(':scope > summary');if(summary)summary.style.display='none';
 }
 old.style.display='none';
 const fallback=aliases.map(a=>instrument(a));
 let entries=new Map(),context=null,active=null,selecting=false;
 const label=i=>i.market==='US'?i.symbol:i.name;
 const append=(parent,tag,value,cls='')=>{const el=doc.createElement(tag);el.textContent=value;if(cls)el.className=cls;parent.append(el);return el;};
 const fmt=n=>Number.isFinite(n)?won(n):'미확인';
 function updateOptions(){
  const all=context?.model?.state?.catalog,holdings=context?.model?.state?.holdings;
  const available=all&&holdings&&context.registryConfirmed?Object.values(holdings).filter(h=>!h.archived).map(h=>all[h.instrumentId]).filter(Boolean):[...fallback,...entries.values()];
  entries=new Map(available.map(i=>[i.id,i]));
  const signature=JSON.stringify([...entries.keys()]);
  if(picker.dataset.signature===signature)return;
  picker.dataset.signature=signature;picker.replaceChildren();
  for(const [id,i] of entries){const option=doc.createElement('option');option.value=id;option.textContent=label(i);picker.append(option);}
  if(!entries.has(active))active=entries.keys().next().value||null;
  picker.value=active||'';
 }
 // Display only existing consolidated amounts, never derive an investment signal.
 function financialDetail(i,host){
  for(const old of host.querySelectorAll('[data-v17-detail-finance]'))old.remove();
  const c=context,holdings=c?.model?.state?.holdings,rows=c?.result?.rows||[];
  const matches=rows.filter(r=>holdings?.[r.id]?.instrumentId===i.id&&!holdings[r.id].archived);
  const money=n=>Number.isFinite(n)?won(n):'미확인';
  const signed=n=>Number.isFinite(n)?(n>0?'+':'')+won(n):'미확인';
  const pct=n=>Number.isFinite(n)?(n>0?'+':'')+n.toFixed(2)+'%':'';
  const dateText=x=>typeof x==='string'&&/^\d{8}$/.test(x)?x.slice(0,4)+'-'+x.slice(4,6)+'-'+x.slice(6):x||'미확인';
  const ledger=doc.createElement('div');ledger.className='us-ledger';ledger.dataset.v17DetailFinance='1';
  append(ledger,'b','원화 기준 평가손익 상세');
  if(!matches.length||!c?.result?.registryConfirmed){append(ledger,'p','확인된 계좌별 투자기록 대기','us-small');host.append(ledger);return;}
  for(const r of matches){
   const a=aliases.find(a=>holdingId(a.account,instrument(a))===r.id);
   const avg=r.avgKRW??c?.legacy?.basis?.[r.id]?.avgKRW??null;
   const q=r.quote,profit=Number.isFinite(r.value)&&Number.isFinite(r.cost)?r.value-r.cost:null;
   let pay=null;
   if(r.kind==='new')pay=r.netDistributionsKRW;
   else if(a&&c?.payoutConfirmed){
    const p=a.market==='US'?win.ISA_US_KRW?.netDividend?.(a.legacyId):win.ISA_KR_DIVIDENDS?.getNet?.(a.account==='kiwoom-isa'?'kiwoom:'+a.legacyId:a.legacyId);
    if(!p?.unlinked&&Number.isFinite(p?.amount)&&p.amount>=0)pay=p.amount;
   }
   const total=Number.isFinite(profit)&&Number.isFinite(pay)?profit+pay:null;
   append(ledger,'p',names[r.account]+' · 참고 평가가격 '+money(q?.amountKRW)+' · 가격 기준 '+dateText(r.quoteDate)+(q?.fxDate?' · 환율 기준 '+dateText(q.fxDate):''),'us-small');
   const grid=append(ledger,'div','','us-fin-grid');
   for(const [name,value,ratio] of [['현재 보유수량',Number.isFinite(r.qty)?r.qty.toLocaleString('ko-KR',{maximumFractionDigits:6})+'주':'미확인',''],['원화 평균매수가',money(avg),''],['매수 누적원가',money(r.cost),''],['현재 평가금액',money(r.value),''],['평가손익',signed(profit),r.cost>0&&Number.isFinite(profit)?pct(profit/r.cost*100):''],['분배금 포함 참고 총손익',signed(total),r.cost>0&&Number.isFinite(total)?pct(total/r.cost*100):'']]){
    const cell=append(grid,'div',name);append(cell,'strong',value);if(ratio)append(cell,'small',ratio);
   }
   append(ledger,'p','누적 세후 배당·분배금 '+money(pay),'us-small');
  }
  append(ledger,'p','기존 공통 참고 평가 기준 · 매수 누적원가는 보유수량×평단 · 지급금 미확인 시 총손익 미표시 · 실제 계좌 수익률과 다를 수 있음','us-small');
  host.append(ledger);
 }
 function addExtraSubtitle(i){append(extra,'p',(i.market==='US'?'미국 주식 · ':'국내 주식 · ')+i.symbol,'us-small');}
 function extraUSDecision(i,card,date){
  const signal=card?.querySelector('.us-card-signal'),action=card?.querySelector('.us-card-signal-action'),type=['buy','stop','wait'].find(t=>action?.classList.contains('state-'+t)||signal?.classList.contains('state-'+t))||'wait';
  const block=append(extra,'div','','us-decision-block us-decision-'+type),head=append(block,'div','','us-decision-head');
  append(head,'b',label(i)+' · 기술적 참고: '+directionLabel(type));append(head,'span',directionLabel(type),'us-decision-kind');
  append(block,'p',signal?.querySelector('.us-card-signal-note')?.textContent||'기존 투자 판단 자료 확인 대기');
  if(date)append(block,'p','차트 확정 일봉 기준 '+date+' · 실제 주문 아님','us-small');
 }
 function extraKRDecision(i){
  if(i.market!=='KR')return;
  const advice=context?.krChartAdvice?.[i.id]||{label:'보류',reason:'기존 투자 판단 자료 확인 대기'};
  const block=doc.createElement('div');block.className='us-decision-block '+(advice.label==='매도 검토'?'us-decision-sell':'us-decision-wait');
  const head=append(block,'div','','us-decision-head');append(head,'b',label(i)+' · 기술적 참고: '+advice.label);append(head,'span',advice.label,'us-decision-kind');
  append(block,'p',advice.reason);append(block,'p','토스 국내 기존 평단 회복 기준 · '+(advice.date?'확정 종가 '+advice.date:'최신 확정 종가 확인 대기')+' · 실제 주문 아님','us-small');extra.append(block);

 }
 function extraDetail(i){
  extra.replaceChildren();append(extra,'h3',label(i));addExtraSubtitle(i);
  const now=new Date(),c=context;let bars=null,metrics=null,price=null,date=null;
  if(i.market==='US'){
   const q=c?.daily?.bySymbol?.[i.symbol],a=auditSavedUS(q,i.symbol,now);
   if(c?.daily?.schema==='us-private-daily-v17'&&c.daily.cachedOnly===true&&a.ok&&!(i.symbol==='SPCX'&&q.bars.some(b=>b.date<'20260612'))){
    bars=q.bars;metrics=a.rows[0].metrics;price=q.close;date=q.date;
   }
  }else if(c?.history?.schema==='kr-history-cache-v17'&&c.history.cachedOnly===true){
   const phase=krHistorySessions(now,KR_REVIEWED_SCHEDULE_2026);
   const limit=phase.confirmed?phase.expected:day(now);
   const candidates=[...new Set((c.history.bySymbol?.[i.symbol]||[]).map(b=>b.date))].filter(d=>/^\d{8}$/.test(d)&&d<=limit&&KR_REVIEWED_SCHEDULE_2026.sessions[d]&& (phase.confirmed||d<limit)).sort().reverse().slice(0,20);
   for(const d of candidates){
    const source=c.history.bySymbol[i.symbol],a=replaySavedBars({rows:source,market:'KR',symbol:i.symbol,expected:d,limit:1})[0];
    if(!a?.complete||!a.metrics)continue;
    const map=new Map(source.map(b=>[b.date,validateKRBar(b,d)]).filter(([,b])=>b?.symbol===i.symbol));
    const list=[...map.values()].sort((a,b)=>a.date.localeCompare(b.date)).slice(-40);
    if(list.length!==40||list.at(-1)?.date!==d||list.at(-1)?.close!==a.close)continue;
    bars=list;metrics=a.metrics;price=a.close;date=d;break;
   }
  }
  if((!bars||!metrics)&&i.market==='KR'){
   const partial=partialKRChart(c?.history,i.symbol,now);
   if(partial){
    const last=partial.latest,fmtDate=d=>d.slice(0,4)+'-'+d.slice(4,6)+'-'+d.slice(6);
    append(extra,'p',fmtDate(last.date)+' 확정 일봉 기준 · 확보된 자료 참고'+(partial.expected&&last.date!==partial.expected?' · 최신 확정 종가 대기':''),'us-small');
    const node=doc.createElement('div');node.innerHTML=partialKRChartSVG(partial.series);extra.append(node);
    append(extra,'p','빨강 종가 · 초록 5일선 · 노랑 20일선 · 회색 거래량 · 누락일은 공백','us-legend');
    const grid=doc.createElement('div');grid.className='us-statgrid';
    for(const [name,value] of [['종가',last.close],['5일 이동평균',last.ma5],['20일 이동평균',last.ma20],['20거래일 저가',null],['20거래일 고가',null],['하단 30% 기준',null],['하단 20% 기준',null]]){const cell=append(grid,'div',name);append(cell,'strong',Number.isFinite(value)?fmt(value):'연속 일봉 부족');}extra.append(grid);
    const inventory=chartHistoryInventory(c?.history,i.symbol,now);
    append(extra,'p','확보된 공식 일봉 '+partial.count+'일'+(inventory?' · 목표 40일 중 '+inventory.count+'일':'')+' · 투자 판단은 기존 기준 유지','us-small');extraKRDecision(i);financialDetail(i,extra);return;
   }
  }
  if(!bars||!metrics){const raw=i.market==='KR'?c?.history?.bySymbol?.[i.symbol]:c?.daily?.bySymbol?.[i.symbol]?.bars;const count=Array.isArray(raw)?new Set(raw.map(b=>b.date)).size:null;append(extra,'p',count===null?'서버 일봉 미연결 · '+i.symbol:'서버 일봉 '+count+'일 · 연속 40거래일 검증 필요','us-small');if(i.market==='KR'){const info=chartHistoryInventory(c?.history,i.symbol,now);if(info){append(extra,'p','필수 일봉 '+info.count+'/40 · 최근 확보 '+(info.latest||'없음')+' · 기준 '+info.expected,'us-small');append(extra,'p','누락 '+info.missing.length+'일'+(info.missing.length?' · 최근 누락 '+info.missing.at(-1):''),'us-small');}}append(extra,'p','확정 자료를 확인하기 전에는 차트를 추정하지 않습니다.','us-small');if(i.market==='KR')extraKRDecision(i);else extraUSDecision(i,null,null);financialDetail(i,extra);return;}
  append(extra,'p',date.slice(0,4)+'-'+date.slice(4,6)+'-'+date.slice(6)+' 확정 일봉 기준 · 최신 여부는 기준일 확인','us-small');
  const graph=win.ISA_US_APP?.chartForBars?.(bars,i.market);
  if(graph){const node=doc.createElement('div');node.innerHTML=graph;extra.append(node);append(extra,'p','빨강 종가 · 초록 5일선 · 노랑 20일선 · 회색 거래량'+(i.market==='US'?' (달러 차트)':''),'us-legend');}
  const metric=n=>i.market==='US'?(win.ISA_US_KRW?.metricPriceParts?.(n)||{value:Number.isFinite(n)?n.toFixed(2)+' USD':'미확인',note:''}):{value:fmt(n),note:''};
  const grid=doc.createElement('div');grid.className='us-statgrid';
  for(const [name,n] of [['종가',price],['5일 이동평균',metrics.ma5],['20일 이동평균',metrics.ma20],['20거래일 저가',metrics.low20],['20거래일 고가',metrics.high20],['하단 30% 기준',metrics.low20+(metrics.high20-metrics.low20)*.3],['하단 20% 기준',metrics.low20+(metrics.high20-metrics.low20)*.2]]){
   const cell=append(grid,'div',name),p=metric(n),strong=append(cell,'strong','');append(strong,'span',p.value);if(p.note)append(strong,'small',p.note,'us-usd-note');
  }
  extra.append(grid);
  const card=i.market==='US'?(i.symbol==='SPCX'?$('us-other-holding-card'):Array.from(doc.querySelectorAll('[data-v17-new-us]')).find(n=>n.dataset.v17NewUs===i.symbol)):null;
  if(i.market==='KR')extraKRDecision(i);else extraUSDecision(i,card,date);
  append(extra,'p','이평선 판단: 20일선 대비 '+((price/metrics.ma20-1)*100).toFixed(2)+'% · 거래량 '+(Number.isFinite(metrics.volumeRatio)?metrics.volumeRatio.toFixed(2)+'배':'미확인'),'us-small');
  if(i.market==='US')append(extra,'p','원화 이동평균과 박스권은 달러 지표에 동일 참고환율을 곱한 값입니다.','us-small');
  financialDetail(i,extra);
  const band=card?.querySelector('.v17-price-band');if(band)extra.append(band.cloneNode(true));
 }
 function show(id,rerender=false){
  const i=entries.get(id);if(!i)return;active=id;picker.value=id;
  const ka=aliases.find(a=>a.account==='kiwoom-isa'&&a.symbol===i.symbol&&a.market===i.market);
  const ua=aliases.find(a=>a.market==='US'&&a.symbol===i.symbol&&a.legacyId!=='spacex');
  const mode=ka?'kr':ua?'us':'extra';
  for(const [node,visible] of [[kr,mode==='kr'],[us,mode==='us'],[extra,mode==='extra']]){node.hidden=!visible;node.style.display=visible?'':'none';}
  if(rerender&&!selecting){selecting=true;try{if(ka)win.ISA_KR_APP?.selectChart?.(ka.legacyId);else if(ua)win.ISA_US_APP?.selectChart?.(ua.legacyId);}finally{selecting=false;}}
  if(mode==='extra')extraDetail(i);
  else if(mode==='kr'){const host=$('details');if(host)financialDetail(i,host);}
  paintSelection();fitCharts();
 }
 const safeShow=(...args)=>{try{show(...args);}catch(e){console.warn('Chart view unavailable',e);}};
 picker.addEventListener('change',()=>safeShow(picker.value,true));
 const cardSelector='.fund[data-id],.us-card[data-us],#us-other-holding-card,[data-v17-new-us],[data-toss-div-card]';
 function fromCard(card){
  if(!card)return null;
  const a=aliases.find(a=>card.dataset.id?a.account==='kiwoom-isa'&&a.legacyId===card.dataset.id:card.dataset.us?a.market==='US'&&a.legacyId===card.dataset.us:card.dataset.tossDivCard?a.account==='toss-kr'&&a.legacyId===card.dataset.tossDivCard:card.id==='us-other-holding-card'?a.symbol==='SPCX':false);
  return a?instrument(a).id:[...entries.values()].find(i=>i.market==='US'&&i.symbol===card.dataset.v17NewUs)?.id;
 }
 function paintSelection(){
  for(const card of doc.querySelectorAll(cardSelector)){
   const id=fromCard(card);if(!id||!entries.has(id))continue;
   const on=id===active;
   card.setAttribute('role','button');card.setAttribute('tabindex','0');card.setAttribute('aria-pressed',String(on));
   card.classList.toggle('v17-chart-selected',on);
   if(card.matches('.fund[data-id]'))card.classList.toggle('selected',on);
   if(card.matches('.us-card[data-us]'))card.classList.toggle('us-selected',on);
  }
 }
 function selectCard(e){
  if(e.type==='keydown'&&!['Enter',' '].includes(e.key))return;
  if(e.target?.closest?.('a,button,input,select,textarea'))return;
  const card=e.target?.closest?.(cardSelector),id=fromCard(card);
  if(!id||!entries.has(id))return;
  if(e.type==='keydown'&&e.target!==card)return;
  e.preventDefault();e.stopPropagation();safeShow(id,true);
 }
 doc.addEventListener('click',selectCard,true);doc.addEventListener('keydown',selectCard,true);
 const chartCache=new WeakMap();
 function fitCharts(){for(const svg of hub.querySelectorAll('svg.kr-trend-chart'))fitDetailChart(svg,chartCache);}
 if(typeof win.ResizeObserver==='function')new win.ResizeObserver(fitCharts).observe(hub);
 if(typeof win.MutationObserver==='function')new win.MutationObserver(fitCharts).observe(hub,{childList:true,subtree:true});
 hub.addEventListener('toggle',fitCharts);
 doc.addEventListener('isa-rendered',()=>{paintSelection();const i=entries.get(active),host=$('details');if(context&&i?.market==='KR'&&aliases.some(a=>a.account==='kiwoom-isa'&&a.symbol===i.symbol)&&host)financialDetail(i,host);});
 updateOptions();show(active,false);
 return {update(c){context=c;updateOptions();safeShow(active,false);}};
}


export function mountUnified(doc,win){
 // Preview-only presentation: keep legacy elements available to their scripts.
 if(win.location?.origin==='https://jungho-v17-preview.pages.dev'){
  for(const id of ['toss-broker-config','krx-private-config','personal-us-live','toss-broker-holdings-panel','krx-last-status','etf-flow-panel']){
   const node=doc.getElementById(id);
   if(node){node.hidden=true;node.style.setProperty('display','none','important');}
  }
  const unified=doc.getElementById('v17-unified-panel');
  if(unified){
   unified.open=false;
   const title=unified.querySelector(':scope > summary');if(title)title.textContent='상세 평가·자료 확인';
  }
  const extension=doc.getElementById('v17-extension');
  if(extension){
   const intro=extension.querySelector(':scope > .flex > div > p.sub');if(intro)intro.hidden=true;
   const link=extension.querySelector(':scope > .flex > a');if(link){link.textContent='종목 추가·삭제';link.style.whiteSpace='nowrap';}
   const heading=extension.querySelector(':scope > .flex > div > b');if(heading)heading.hidden=true;
  }
  const duplicateRefresh=doc.getElementById('v17-unified-refresh');if(duplicateRefresh)duplicateRefresh.hidden=true;
  const usChart=doc.getElementById('us-chart-panel'),krChart=doc.getElementById('detail');
  if(usChart&&krChart){
   const group=doc.createElement('details');group.className='panel';
   const title=doc.createElement('summary');title.textContent='차트·상세 분석';group.append(title);
   krChart.before(group);group.append(usChart,krChart);
   usChart.open=false;krChart.open=false;
   const usTitle=usChart.querySelector(':scope > summary');if(usTitle)usTitle.textContent='미국주식';
   const krTitle=krChart.querySelector(':scope > summary');if(krTitle)krTitle.textContent='국내주식 · 종가·이동평균';
  }
  const settings=doc.getElementById('dashboard-settings');
  if(settings){
   const heading=settings.querySelector(':scope > summary');if(heading)heading.textContent='관리 설정';
   const note=settings.querySelector(':scope > p.sub');if(note)note.hidden=true;
   const cap=doc.getElementById('cap-settings'),budget=doc.getElementById('watch-budget-settings');
   if(cap&&budget){
    const group=doc.createElement('details');group.className='panel';
    const title=doc.createElement('summary');title.textContent='투자 기준·예산 설정';group.append(title);
    cap.before(group);group.append(cap,budget);
   }
   const holdings=doc.getElementById('holdings-settings');
   const label=holdings?.querySelector(':scope > summary');if(label)label.textContent='보유종목·수량·평단 관리';
   const sync=doc.getElementById('portfolio-sync-panel');
   const syncLabel=sync?.querySelector(':scope > summary');if(syncLabel)syncLabel.textContent='개인 투자기록 자동 동기화 · 노트북 / 휴대폰';
  }
 }
 mountManagementLayout(doc,win);
 let chartHub=null;
 // Chart navigation is optional; it must not prevent account sync or valuation.
 try{chartHub=mountUnifiedCharts(doc,win);}catch(e){console.warn('Chart navigation unavailable',e);}

 const $=id=>doc.getElementById(id),root=$('v17-unified-rows');if(!root)return;
 let busy=false,position=null,model=null,records=null,reference=null,daily=null,live=null,common=null,dynamic=null,history=null,registryConfirmed=false,positionConfirmed=false,epoch=0,lastLoad=0;
 const status=$('v17-unified-status'),form=$('v17-unified-auth'),input=$('v17-unified-token'),refresh=$('v17-unified-refresh');
 let replayOpen=false,replayDetailOpen=false,cardSignals=null;
 // Production-only editor: reuse existing owner-write capability and revision checks.
 let positionRows={},editorSaving=false;
 const editors=new Map();
 const production=win.location?.origin==='https://pdk7101.github.io';
 const holdingsHost=$('holdings-settings'),payoutHost=$('v17-payout-inputs');
 const anchors={'kiwoom-isa':$('positionMessage'),'toss-kr':$('toss-domestic-message'),'toss-us':$('toss-other-us-message')};
 if(production&&holdingsHost){
  // Keep status nodes for existing writers and accessibility; show only actionable messages.
  const quiet=()=>{for(const id of ['positionMessage','us-holding-message','toss-domestic-message','toss-other-us-message']){
   const node=$(id);if(!node)continue;
   node.hidden=!/실패|오류|충돌|유효한|입력하세요|확인해 주세요|사용할 수 없|사라질 수|확인 필요|저장공간/.test(node.textContent||'');
  }};
  quiet();
  if(typeof MutationObserver!=='undefined'){const observer=new MutationObserver(quiet);for(const id of ['positionMessage','us-holding-message','toss-domestic-message','toss-other-us-message']){const node=$(id);if(node)observer.observe(node,{childList:true,characterData:true,subtree:true});}}
  const us=$('us-krw-editor'),other=$('toss-other-us-positions');
  if(us?.previousElementSibling?.tagName==='H3')us.previousElementSibling.textContent='미국 주식 · 토스';
  if(other?.previousElementSibling?.tagName==='H3')other.previousElementSibling.hidden=true;
 }
 function makeEditor(id,kind,h,i){
  const fields=kind==='basis'?[['qty','보유수량 (주)'],['avgKRW','원화 평단가 (원)']]:[['netDistributionsKRW','누적 세후 지급금 (원)']];
  const f=doc.createElement('form');f.className='us-krw-form-row';
  const title=doc.createElement('strong');title.textContent=(kind==='payout'?names[h.account]+' · ':'')+(i.name||i.symbol);f.append(title);
  const inputs={};
  for(const [key,name] of fields){const l=doc.createElement('label'),n=doc.createElement('input');l.textContent=name;n.type='number';n.min='0';n.step=key==='qty'&&i.market==='KR'?'1':'any';n.setAttribute('inputmode','decimal');l.append(n);f.append(l);inputs[key]=n;}
  if(kind==='payout'){const p=doc.createElement('small');p.className='sub';p.style.gridColumn='1/-1';p.textContent='이번 입금액이 아닌 누적 세후 금액을 입력하세요.';f.append(p);}
  const save=doc.createElement('button');save.type='submit';save.textContent='저장';
  const reset=doc.createElement('button');reset.type='button';reset.className='outline';reset.textContent='서버값 다시 읽기';
  const msg=doc.createElement('p');msg.className='sub';msg.style.gridColumn='1/-1';msg.setAttribute('role','status');f.append(save,reset,msg);
  const ed={panel:f,inputs,save,reset,msg,dirty:false,revision:null,id,kind};
  if(kind==='basis'){f.classList.add('v17-inline-basis');save.hidden=true;reset.hidden=true;msg.hidden=true;}
  const fill=()=>{const row=positionRows[id];ed.revision=row?.revision??0;ed.dirty=false;for(const [key,n] of Object.entries(inputs))n.value=row?.data?.[key]??'';};ed.fill=fill;
  for(const n of Object.values(inputs)){n.addEventListener('input',()=>{ed.dirty=true;});if(kind==='basis')n.addEventListener('change',()=>{if(ed.dirty){if(!save.disabled)f.requestSubmit();else{msg.hidden=false;msg.textContent='서버 확인 대기 · 입력 유지';save.hidden=false;reset.hidden=false;}}});}
  reset.addEventListener('click',async()=>{if(editorSaving||busy)return;if(ed.dirty&&!win.confirm('저장하지 않은 입력을 버리고 서버값을 다시 읽을까요?'))return;await load();if(registryConfirmed&&positionConfirmed){fill();msg.textContent='서버값 확인 완료';if(kind==='basis'){msg.hidden=true;save.hidden=true;reset.hidden=true;}}else msg.textContent='서버 조회 실패 · 입력 유지';});
  f.addEventListener('submit',async e=>{
   e.preventDefault();if(editorSaving||busy||!registryConfirmed||!positionConfirmed||!model?.added.includes(id))return;
   const revision=ed.revision,base=positionRows[id]?.data??{qty:null,avgKRW:null,netDistributionsKRW:null};
   if((positionRows[id]?.revision??0)!==revision){msg.textContent='다른 변경이 확인되었습니다. 서버값을 다시 읽으세요.';msg.hidden=false;reset.hidden=false;return;}
   let next;try{next=editNewBasis(model,{},id,{...base,...Object.fromEntries(Object.entries(inputs).map(([k,n])=>[k,inputNumber(n.value)]))})[id];}catch(_){msg.textContent='입력값을 확인하세요.';msg.hidden=false;return;}
   if(kind!=='basis'&&!win.confirm('선택한 종목의 투자기록을 저장할까요?'))return;
   if(JSON.stringify(next)===JSON.stringify(base)){fill();return;}
   editorSaving=true;paintEditors();if(kind==='basis'){msg.hidden=false;msg.textContent='서버 저장 중';}for(const n of Object.values(inputs))n.disabled=true;
   try{
    const reader=sharedRegistryRead(win.localStorage),owner=sharedOwnerWrite(win.localStorage);
    if(!reader||!owner||!await owner.enabled())throw Error('owner_required');
    const writer=positionClient({url:TARGET,sharedRead:reader,ownerWrite:owner});
    const saved=await writer.save(model,id,next,revision);
    positionRows={...positionRows,[id]:saved};records={...(records||{}),[id]:saved.data};fill();msg.textContent='서버 저장 확인 완료';if(kind==='basis'){msg.hidden=true;save.hidden=true;reset.hidden=true;}render();
   }catch(err){msg.textContent=err?.message==='basis_conflict'?'다른 기기 변경 · 입력 유지 · 서버값 재조회 필요':'저장 확인 실패 · 입력 유지 · 서버값 재조회 필요';positionConfirmed=false;if(kind==='basis'){msg.hidden=false;save.hidden=false;reset.hidden=false;}}
   finally{editorSaving=false;for(const n of Object.values(inputs))n.disabled=false;paintEditors();}
  });
  return ed;
 }
 function newReceiptTotal(id){
  const base=positionRows[id]?.data?.netDistributionsKRW??null;
  try{const rows=JSON.parse(win.localStorage.getItem('isa-us-distributions-krw-v1')||'[]').filter(r=>r.id==='v17:'+id.toLowerCase());if(!rows.length)return base;if(base!==null&&base!==0)return null;return rows.reduce((n,r)=>n+r.net,0);}catch(_){return null;}
 }
 function paintEditors(){
  if(!production)return;
  const ids=(model?.added||[]).filter(id=>model.state.holdings[id]&&!model.state.holdings[id].archived);
  const receipt=$('v17-receipt-entry'),picker=$('v17-receipt-symbol'),slot=$('v17-receipt-new-slot');
  if(receipt&&picker&&slot){
   const previous=picker.value;
   for(const opt of Array.from(picker.options))if(opt.value.startsWith('new:')&&!ids.includes(opt.value.slice(4)))opt.remove();
   for(const id of ids){const h=model.state.holdings[id],i=model.state.catalog[h.instrumentId];if(!i||Array.from(picker.options).some(o=>o.value==='new:'+id))continue;const option=doc.createElement('option');option.value='new:'+id;const market=h.account==='kiwoom-isa'?'kiwoom':h.account==='toss-us'?'us':'kr';option.dataset.market=market;option.textContent=i.market==='US'?i.symbol:(i.name||i.symbol);const target=Array.from(picker.querySelectorAll('optgroup')).find(g=>g.dataset.market===market);(target||picker).append(option);}
   if(Array.from(picker.options).some(o=>o.value===previous))picker.value=previous;
   receipt.newReceiptAmount=id=>({amount:positionConfirmed?newReceiptTotal(id):null});
   receipt.newReceiptReady=id=>registryConfirmed&&positionConfirmed&&!busy&&ids.includes(id);
   receipt.saveNewReceipt=(id,date,net,reinvest)=>{
    if(!receipt.newReceiptReady(id))return '서버 확인 대기 · 입력 유지';
    const opening=positionRows[id]?.data?.netDistributionsKRW;
    if(opening!=null&&opening!==0)return '기존 누적 지급액이 있습니다. 포함 지급일 확인 전 중복 방지를 위해 저장을 보류합니다.';
    try{
     const key='isa-us-distributions-krw-v1',raw=win.localStorage.getItem(key),rows=raw===null?[]:JSON.parse(raw),symbol='v17:'+id.toLowerCase();
     if(!Array.isArray(rows)||rows.length>=500)return '기존 지급기록 형식 또는 한도 확인 필요';
     if(rows.some(r=>r.id===symbol&&r.date===date))return '동일 종목·지급일 기록이 있습니다. 중복 저장하지 않았습니다.';
     const row={key:'v17-'+crypto.randomUUID(),id:symbol,date,net,gross:null,tax:null,reinvest};
     win.localStorage.setItem(key,JSON.stringify([...rows,row]));
     if(!JSON.parse(win.localStorage.getItem(key)).some(r=>r.key===row.key))throw Error('receipt');
     render();return '입금 기록 저장 · 기존 자동 동기화 연결';
    }catch(_){return '저장 확인 실패 · 입력 유지';}
   };
  }
  for(const id of ids){
   const h=model.state.holdings[id],i=model.state.catalog[h.instrumentId];if(!i)continue;
   for(const kind of ['basis']){
    const key=kind+'|'+id;
    if(!editors.has(key)){
     const anchor=anchors[h.account];if(kind==='basis'&&!anchor||kind==='payout'&&!payoutHost)continue;
     const ed=makeEditor(id,kind,h,i);editors.set(key,ed);
     if(kind==='basis')anchor.before(ed.panel);else (slot||payoutHost).append(ed.panel);
    }
   }
  }
  for(const [key,ed] of editors){
   ed.panel.hidden=ed.kind==='payout'&&slot?picker.value!=='new:'+ed.id:!ids.includes(ed.id)&&!ed.dirty;
   if(!ed.dirty&&!editorSaving&&registryConfirmed&&positionConfirmed&&ed.revision!==(positionRows[ed.id]?.revision??0))ed.fill();
   ed.save.disabled=editorSaving||busy||!registryConfirmed||!positionConfirmed||!ids.includes(ed.id)||(positionRows[ed.id]?.revision??0)!==ed.revision;
   ed.reset.disabled=editorSaving||busy;
   if(ed.kind==='basis'&&ed.dirty&&!editorSaving&&registryConfirmed&&positionConfirmed&&(positionRows[ed.id]?.revision??0)!==ed.revision){ed.msg.hidden=false;ed.msg.textContent='서버 기록 변경 · 입력 유지 · 다시 읽기 필요';ed.reset.hidden=false;}
  }
  receipt?.updateReceipt?.();
 }

 // Direction-only decisions apply to the full V17 dashboard, including production.
 // Keep replay visibility separate from live card safety and never change write permissions.
 const paintSignals=()=>paintKRSignalCards(doc,cardSignals);
 doc.addEventListener('isa-rendered',paintSignals);
 const render=()=>{
  paintEditors();
  cardSignals=null;paintSignals();
  const previousReplay=root.querySelector('#v17-saved-replay'),previousDetail=root.querySelector('#v17-saved-replay-detail');
  if(previousReplay)replayOpen=previousReplay.open;
  if(previousDetail)replayDetailOpen=previousDetail.open;
  root.replaceChildren();
  const payout=$('v17-unified-payout');
  const payoutRead=createReadFacade(win).read('dividends');
  const legacyPayout=confirmedPayouts(win.localStorage,payoutRead.status==='OK'?payoutRead.value:undefined);
  const effectiveRecords={...(records||{})};for(const id of model?.added||[])effectiveRecords[id]={...(effectiveRecords[id]||{qty:null,avgKRW:null}),netDistributionsKRW:newReceiptTotal(id)};
  const payment=unifiedPayouts(model,{legacy:legacyPayout,records:effectiveRecords,registryConfirmed,positionConfirmed});
  if(payout){payout.textContent=payment.recorded===null?'기존·신규 배당 자동 대조 대기':(payment.complete?'통합 누적 세후 배당·분배금 ':'중복 제외 기록된 세후 배당·분배금 ')+won(payment.recorded)+(payment.overlap>0?' · 중복 범위 확인 대기 '+won(payment.overlap):'')+(payment.unknown>0?' · 신규 미입력 '+payment.unknown+'건':'')+(payment.complete?'':' · 일부 기록 확인 필요');}
  if(!model){paintRemovedCards(doc,new Set());paintCloseReadiness(doc,{});paintStockSummary(doc,null,null);paintNewUSCards(doc,[]);win.ISA_ACCOUNT_SUMMARY?.setUnifiedReference?.(null);return;}
  const result=unifiedReference(model,{legacy:confirmedLegacy(win.localStorage),records:effectiveRecords,registryConfirmed,positionConfirmed,inputs:{kr:mergeKR(commonKR(common||win.ISA_SHARED_QUOTES?.valuationData?.()),dynamic),live,daily:mergeReferenceDaily(reference?.daily,daily),fx:reference?.fx,common:common||win.ISA_SHARED_QUOTES?.valuationData?.()}});
  const excluded=production?effectiveRemovedList(result,win.localStorage):new Set();
  paintRemovedCards(doc,excluded);
  paintStockSummary(doc,result,model,excluded);
  const newCards=newUSCardRows(model,result,daily,new Date()).filter(r=>!excluded.has(r.id));
  paintNewUSCards(doc,newCards);
  const usHeading=$('v17-us-card-heading');if(usHeading)usHeading.textContent='미국 주식 · '+(5-aliases.filter(a=>a.account==='toss-us'&&excluded.has(holdingId(a.account,instrument(a)))).length+newCards.length)+'종목';
  win.ISA_ACCOUNT_SUMMARY?.setUnifiedReference?.(unifiedAccountDisplay(result,model));
  const decisionNow=new Date(),kr=mergeKR(commonKR(common||win.ISA_SHARED_QUOTES?.valuationData?.()),dynamic),legacyKR=confirmedLegacy(win.localStorage);
  const direct=win.ISA_PRIVATE_KRX?.configured?.()?(win.ISA_PRIVATE_KRX.snapshot?.()||win.ISA_PRIVATE_KRX.lastGood?.()):null;
  const decisionHistory=mergeVerifiedKRHistory(history,direct,kr,decisionNow);
  const isaIds={'469070':'robot','0131V0':'space','0167B0':'sol','329200':'reit','455030':'sofr','278530':'tr'};
  const isaBasis={},isaQuotes={};
  for(const h of Object.values(model.state.holdings)){
   const i=model.state.catalog[h.instrumentId];
   if(h.archived||h.account!=='kiwoom-isa'||i?.market!=='KR'||!isaIds[i.symbol])continue;
   isaBasis[i.symbol]=legacyKR?.basis?.[h.id];
   isaQuotes[i.symbol]=kr.byId[i.id];
  }
  // Published calendar and actual closes are separate; settings must match the saved revision.
  const signalOnly=true;
  const krSettingsCheck=signalOnly?confirmedKRSignalSettings(win.localStorage):diagnoseKRSettings(win.localStorage),configKR=krSettingsCheck.config;
  const krSettingsReason=!configKR?krSettingsCheck.reason:!legacyKR||configKR.revision!==legacyKR.revision?'보유기록과 투자 설정 동기화 버전 미일치':!registryConfirmed?'종목 등록 조회 확인 대기':result.ambiguous?'중복 종목 분류 확인 대기':krSettingsCheck.reason;
  const {calendar,plan:isaPlan}=dashboardKRPlan({signalOnly,now:decisionNow,history:decisionHistory?.schema==='kr-history-cache-v17'&&decisionHistory.cachedOnly===true?decisionHistory.bySymbol:null,quotes:isaQuotes,basis:isaBasis,settings:configKR?.settings,trQty:configKR?.trQty,settingsConfirmed:!!configKR&&!!legacyKR&&configKR.revision===legacyKR.revision&&registryConfirmed&&!result.ambiguous});
  const expectedKR=calendar.expected;
  if(signalOnly){
   const confirmed=!!configKR&&!!legacyKR&&configKR.revision===legacyKR.revision&&registryConfirmed&&!result.ambiguous;
   cardSignals=buildKRCardSignals({current:isaPlan,expected:expectedKR,now:decisionNow,history:decisionHistory?.schema==='kr-history-cache-v17'&&decisionHistory.cachedOnly===true?decisionHistory.bySymbol:null,quotes:isaQuotes,basis:isaBasis,config:configKR,confirmed,officialHistory:decisionHistory?.schema==='kr-history-cache-v17'&&decisionHistory.cachedOnly===true,requireMatchingDate:true});
   if(!confirmed)for(const row of Object.values(cardSignals.rows))row.reason=krSettingsReason;
   paintSignals();
  }
  const krChartAdvice={};
  for(const [account,t] of [...Object.entries(result.accounts),['all',result.all]]){
   const p=doc.createElement('p');p.className='sub';
   p.textContent=names[account]+' · '+t.count+'건 · 원금 '+won(t.cost)+' · 참고 평가 '+won(t.value)+' · 손익 '+won(t.profit)+' · 수익률 '+(t.returnPct===null?'미확인':t.returnPct.toFixed(2)+'%')+' · 미확인 '+t.missing+'건 · 기준일 '+(t.dates.join(', ')||'미확인');
   root.append(p);
  }
  const audit=doc.createElement('details'),auditTitle=doc.createElement('summary');
  auditTitle.textContent='미국 평가금액 산출 근거';audit.append(auditTitle);
  for(const row of result.rows||[]){
   if(row.account!=='toss-us')continue;
   const h=model.state.holdings[row.id],i=model.state.catalog[h?.instrumentId],q=row.quote;
   const line=doc.createElement('p');line.className='sub';
   line.textContent=(i?.symbol||row.id)+' · '+(Number.isFinite(row.qty)&&positive(q?.usd)&&positive(q?.fxRate)?row.qty+'주 × '+q.usd+' USD × '+q.fxRate+'원 = '+won(row.value)+' · '+(q.source||'출처 미확인')+' · 가격일 '+q.date+' · 환율일 '+q.fxDate:'산출 근거 미확인');
   audit.append(line);
  }
  root.append(audit);
  if(payment.recorded!==null){
   for(const [account,pay] of Object.entries(payment.accounts)){
    const line=doc.createElement('p');line.className='sub';
    line.textContent=names[account]+' · 기록된 세후 지급금 '+won(pay.recorded)+(pay.unknown?' · 신규 미입력 '+pay.unknown+'건':'')+(pay.overlap>0?' · 중복 가능액 제외 '+won(pay.overlap):'');
    root.append(line);
   }
   const note=doc.createElement('p');note.className='sub';
   note.textContent=(legacyPayout.missing.length?'미확인: '+legacyPayout.missing.join(', ')+' · ':'')+(legacyPayout.provisional.length?'기준일 또는 지급내역 확인 필요: '+legacyPayout.provisional.join(', ')+' · ':'')+'재투자 및 외부 입출금 대조 전에는 실제 총수익률을 확정하지 않습니다.';
   root.append(note);
   if(Number.isFinite(result.all.profit)&&Number.isFinite(result.all.cost)&&result.all.cost>0){
    const simple=result.all.profit+payment.recorded,line=doc.createElement('p');line.className='sub';
    line.textContent='기록 지급금 단순 합산 참고 손익 '+won(simple)+' ('+(simple/result.all.cost*100).toFixed(2)+'%) · '+(payment.complete?'기록 기준':'일부 지급금 미확인')+' · 재투자 중복 가능, 실제 총수익률 아님';
    root.append(line);
   }
  }
  const closeArgs={model,registryConfirmed:result.registryConfirmed&&!result.ambiguous,kr,daily,referenceDaily:reference?.daily,now:decisionNow};
  paintCloseReadiness(doc,closeArgs);
  // Explicit in-memory research opt-in only; no URL, storage, or production activation.
  if(win.IEUM_RESEARCH_ALERT_PREVIEW===true){
   try{
    const rows=closeReadinessSummary(closeArgs);
    const parts=Object.fromEntries(new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Seoul',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(decisionNow).map(x=>[x.type,x.value]));
    const priorNow=new Date(parts.year+'-'+parts.month+'-'+parts.day+'T00:00:00+09:00');
    const prior=closeReadinessSummary({...closeArgs,now:priorNow}).find(r=>r.market==='KR');
    const emptyMarketsVerified=closeArgs.registryConfirmed?['KR','US'].filter(m=>!rows.some(r=>r.market===m)):[];
    const alerts=dashboardCollectionBridge({rows,registryConfirmed:result.registryConfirmed,positionConfirmed:result.positionConfirmed,ambiguous:result.ambiguous,emptyMarketsVerified,now:decisionNow,krCalendar:KR_REVIEWED_SCHEDULE_2026,krPrior:prior,krPriorVerified:prior?.ready===true});
    paintResearchAlerts(doc,alerts,{preview:true});
   }catch(e){console.warn('Research alert preview unavailable',e);}
  }
  const fundingLine=doc.createElement('p');fundingLine.className='sub';
  const fundingLimit=confirmedMonthlyLimit(win.localStorage,legacyKR?.revision);
  fundingLine.textContent='월 신규 투자예산 '+(fundingLimit===null?'설정 동기화 확인 대기':won(fundingLimit))+' · 실제 입금액 미확인 · 잔여 예산 산정 보류 · 분배금 및 계좌 이동 별도';
  root.append(fundingLine);
  if(savedReplayVisible(doc,win)){
   // A missing independent TR watch quantity is not a reason to skip the other five historical scenarios.
   // The current/live decision gate below still uses only configKR.
   const replayConfigKR=configKR||krSettingsCheck.replayConfig||krSettingsCheck.ruleReplayConfig;
   const replaySettingsConfirmed=!!replayConfigKR&&!!legacyKR&&replayConfigKR.revision===legacyKR.revision&&registryConfirmed&&!result.ambiguous;
   const usBasis={};
   for(const h of Object.values(model.state.holdings)){
    const i=model.state.catalog[h.instrumentId];
    if(!h.archived&&h.account==='toss-us'&&i?.market==='US')usBasis[i.symbol]=legacyKR?.basis?.[h.id];
   }
   mountSavedReplay(doc,root,{history:decisionHistory,daily,quotes:isaQuotes,basis:isaBasis,config:replayConfigKR,settingsReason:replaySettingsConfirmed?krSettingsReason:!configKR&&(krSettingsCheck.replayConfig||krSettingsCheck.ruleReplayConfig)?krSettingsReason+' · 다른 동기화 조건 확인 대기':krSettingsReason,settingsConfirmed:replaySettingsConfirmed,now:decisionNow,usBasis,usConfig:registryConfirmed&&!result.ambiguous?confirmedUSReplayConfig(win.localStorage,legacyKR?.revision):null,fx:reference?.fx,engine:win.ISA_US_SIGNAL,open:replayOpen,detailOpen:replayDetailOpen});
  }
  const historyPanel=doc.createElement('section');
  historyPanel.setAttribute('aria-label','국내 일봉 수집 상태');
  const historyTitle=doc.createElement('h3');historyTitle.textContent='국내 일봉 수집 상태';historyPanel.append(historyTitle);
  // Keep the complete diagnostic text available to assistive technology and copy tools,
  // but display one concise line per group on small and large screens.
  const statusText=krHistoryStatus(decisionHistory,{now:decisionNow,quotes:isaQuotes});
  const groups=statusText.split(' / ');
  const head=groups[0].split(' · ');
  const firstSymbol=head.findIndex(x=>/^(리츠|SOL|로봇|우주항공|SOFR|200TR) \d+\/40$/.test(x));
  const addHistoryLine=(value)=>{const line=doc.createElement('p');line.className='sub';line.textContent=value;line.style.margin='4px 0';historyPanel.append(line);};
  if(firstSymbol>=0){
   const summary=head.slice(0,firstSymbol);
   const dates=summary.filter(x=>/^(필요 종가|다음 거래일)/.test(x));
   const counts=summary.filter(x=>/^(필수 일봉|최신 종가|종가·일봉 일치)/.test(x));
   const notices=summary.filter(x=>!dates.includes(x)&&!counts.includes(x));
   if(notices.length)addHistoryLine(notices.join(' · '));
   if(dates.length)addHistoryLine('수집 목표 · '+dates.join(' · '));
   if(counts.length)addHistoryLine(counts.join(' · '));
   const rows=[head.slice(firstSymbol).join(' · '),...groups.slice(1)];
   const complete=rows.filter(x=>/\/40 · 필수 일봉 확보 · 종가 일치$/.test(x));
   if(complete.length)addHistoryLine(complete.map(x=>x.split(' · ')[0]).join(' · ')+' · 종가 일치');
   for(const item of rows.filter(x=>!complete.includes(x)))addHistoryLine(item);
  }else addHistoryLine(statusText);
  // Separate extra-chart inventory from the original six-symbol decision gate.
  // No disclosure control: the four short rows are always visible on mobile.
  const extraItems=[['0229F0','마이티 신약'],['228810','TIGER 미디어컨텐츠'],['003280','흥아해운'],['321370','센서뷰']].map(([symbol,name])=>({name,info:chartHistoryInventory(decisionHistory,symbol,decisionNow)}));
  const known=extraItems.filter(x=>x.info);
  const extraTitle=doc.createElement('h4');
  extraTitle.textContent='추가 국내 4종목 · '+(known.length===4?known.reduce((n,x)=>n+x.info.count,0)+'/160개':'확보 현황 확인 중');
  extraTitle.style.margin='10px 0 4px';historyPanel.append(extraTitle);
  // Keep each instrument's name and inventory aligned without extra taps.
  const extraList=doc.createElement('div');extraList.style.display='grid';extraList.style.gap='3px';
  for(const {name,info} of extraItems){
   const line=doc.createElement('p');line.className='sub';
   line.style.cssText='display:grid;grid-template-columns:minmax(0,1fr) auto;align-items:baseline;gap:6px;margin:0;font-variant-numeric:tabular-nums;';
   const label=doc.createElement('span');label.textContent=name;label.style.overflowWrap='anywhere';
   const value=doc.createElement('span');value.style.textAlign='right';
   value.textContent=info?info.count+'/40 · '+(info.latest?info.latest.slice(4,6)+'/'+info.latest.slice(6):'최근 없음')+(info.conflicts?' · 충돌 '+info.conflicts+'일':''):'검증 대기';
   line.setAttribute('aria-label',name+' · '+(info?info.count+'/40 · '+(info.missing.length?'누락 '+info.missing.length+'일':'확보 완료')+(info.latest?' · '+info.latest.slice(4,6)+'/'+info.latest.slice(6):' · 최근 없음')+(info.conflicts?' · 충돌 '+info.conflicts+'일':''):'일봉 검증 대기'));
   // Nonzero missing counts remain visible even on very narrow screens.
   if(info&&info.missing.length){const missing=doc.createElement('small');missing.textContent=' · 누락 '+info.missing.length;value.append(missing);}
   line.append(label,value);extraList.append(line);
  }
  historyPanel.append(extraList);
  root.append(historyPanel);
  if(signalOnly){
   const basisLine=doc.createElement('p');basisLine.className='sub';basisLine.textContent=krDisplayedBasisStatus(cardSignals);basisLine.style.margin='4px 0';historyTitle.after(basisLine);
  }
  const scheduleLine=doc.createElement('p');scheduleLine.className='sub';scheduleLine.textContent=calendar.confirmed?'공식 공지 기준 예정 거래일 '+expectedKR+' · 실제 확정 종가·일봉은 별도 검증':calendar.reason;root.append(scheduleLine);
  if(signalOnly){const note=doc.createElement('p');note.className='sub';note.textContent='국내 모으기 참고 · 종목·수량·실제 투자금액은 직접 선택 · 정기적립 실행 상태 및 예산 별도 확인';root.append(note);}
  for(const h of Object.values(model.state.holdings)){
   const i=model.state.catalog[h.instrumentId];if(h.archived||i?.market!=='KR')continue;
   const q=kr.byId[i.id],v=krDecision({account:h.account,symbol:i.symbol,quote:q,basis:legacyKR?.basis?.[h.id]??(positionConfirmed?records?.[h.id]:null),expected:expectedKR,confirmed:confirmKRCloseDate(calendar,q,i.symbol)&&registryConfirmed&&!result.ambiguous&&(!!legacyKR?.basis?.[h.id]||positionConfirmed&&!!records?.[h.id]),calendarConfirmed:calendar.confirmed});
   const planRow=h.account==='kiwoom-isa'?isaPlan.rows[isaIds[i.symbol]]:null;
   const cardRow=h.account==='kiwoom-isa'?cardSignals?.rows?.[isaIds[i.symbol]]:null;
   const cardView=cardRow?krSummaryCardView(cardRow):null;
   // Reuse the exact card's gated decision, never an independent stale plan.
   const advice=krUnifiedAdvice({signalOnly,cardView,planRow,fallback:v});
   if(h.account==='toss-kr')krChartAdvice[i.id]={...advice,date:q?.date||null};
   const line=doc.createElement('p');line.className='sub';line.textContent=names[h.account]+' · '+(i.name||i.symbol)+' · '+advice.label+' · '+advice.reason+' · 확정 종가 '+(q?.date||'미확인')+' · 실제 주문 아님';root.append(line);
  }
  try{chartHub?.update({model,result,registryConfirmed,legacy:legacyKR,daily,history:decisionHistory,krChartAdvice,payoutConfirmed:!!legacyPayout});}catch(e){console.warn('Chart data unavailable',e);}
  for(const h of Object.values(model.state.holdings)){
   const i=model.state.catalog[h.instrumentId];if(h.archived||h.account!=='toss-us'||i?.market!=='US')continue;
   const symbol=i.symbol,id=symbol.toLowerCase(),q=daily?.bySymbol?.[symbol],engine=win.ISA_US_SIGNAL,session=engine?.session?.(),fx=reference?.fx;
   let label='보류',reason='최신 분할·병합 보정 일봉 또는 투자 기준 확인 대기';
   if(symbol==='CONY'){label='중지';reason='기존 자동매수 중단 유지';}
   else if(symbol==='JEPQ'){const decision=newCards.find(c=>c.id===h.id)?.direction;label=directionLabel(decision?.type||'wait');reason=decision?.reason||'서버 보유기록·확정 일봉 확인 대기';}
   else if(registryConfirmed&&!result.ambiguous&&['SCHD','AGNC','SPYM'].includes(symbol)&&session?.calendarKnown&&!session.open&&q?.symbol===symbol&&verifiedUSSplit(q)&&q.date===session.expected&&q.currency==='USD'&&q.bars?.length===40&&q.bars.at(-1)?.close===q.close&&typeof q.trend?.maRising==='boolean'&&typeof q.trend?.deadCross==='boolean'&&positive(q.trend?.previousVolumeAverage)&&Number.isFinite(q.trend?.volume)&&positive(fx?.rate)&&Date.now()-Date.parse(fx.observedAt)>=0&&Date.now()-Date.parse(fx.observedAt)<=3*86400000){
    const b=confirmedLegacy(win.localStorage)?.basis?.[h.id];
    if(b&&Number.isFinite(b.qty)&&b.qty>=0&&(b.qty===0||positive(b.avgKRW))){
     const rawCap=engine.settings?.[id],cap=rawCap==null?null:Number(rawCap);
     const v=engine.evaluate(id,{x:{...q,ok:true},usdClose:q.close,usdPrice:q.close,krw:{amount:q.close*fx.rate,source:fx.source,manual:false},session,qty:b.qty,avg:b.avgKRW,priceKind:'usd-close'},cap);
     label=v.type==='buy'?'매수 검토':v.type==='stop'?'중지':'보류';reason=v.title;
    }
   }
   const line=doc.createElement('p');line.className='sub';line.textContent=symbol+' · '+label+' · '+reason+' · 확정 일봉 '+(q?.date||'미확인')+' · 실제 주문 아님';root.append(line);
  }
  const p=doc.createElement('p');p.className='sub';p.textContent=result.ambiguous?'동일 계좌·종목에 시장 분류가 중복되어 합산 보류':result.legacyRevision===null?'기존 동기화 기록 확인 전 합산 보류':'기존 동기화 버전 '+result.legacyRevision+' · 신규 배당은 위 누적 배당 영역에서 자동 대조';
  root.append(p);
 };
 async function load(){
  if(busy||editorSaving||doc.hidden)return;busy=true;lastLoad=Date.now();const start=epoch;refresh.disabled=true;registryConfirmed=false;positionConfirmed=false;render();
  try{
   const reader=sharedRegistryRead(win.localStorage);if(!reader)throw Error('sync_required');
   const client=watchClient({url:TARGET,sharedRead:reader});
   const next=await client.load();if(start!==epoch)throw Error('changed');model=next;
   const results=await Promise.allSettled([loadPublishedReference(),(win.location?.origin==='https://jungho-v17-preview.pages.dev'?Promise.resolve(null):client.quotes()),client.daily(),model.added.length? (position||positionClient({url:TARGET,sharedRead:reader})).load(model):Promise.resolve({}),reader('/valuation'),reader('/kr-dynamic'),reader('/kr-history')]);
   if(start!==epoch)throw Error('changed');registryConfirmed=true;
   reference=results[0].status==='fulfilled'?results[0].value:null;live=results[1].status==='fulfilled'?results[1].value:null;daily=results[2].status==='fulfilled'?results[2].value:null;
   // Reuse the authenticated /daily response: no extra fetch or storage write.
   const auditedCards=auditedUSCardSnapshot(daily,new Date());
   win.ISA_US_APP?.applyVerifiedPrivateDaily?.(auditedCards);
   common=results[4]?.status==='fulfilled'?results[4].value:null;
   const cachedFx=cachedCommonFx(common);if(cachedFx)reference={...(reference||{}),fx:cachedFx};
   dynamic=results[5]?.status==='fulfilled'?results[5].value:null;
   positionRows=results[3].status==='fulfilled'&&results[3].value!==null?results[3].value:{};
   records=Object.fromEntries(Object.entries(positionRows).map(([id,r])=>[id,r.data]));
   positionConfirmed=model.added.length===0||results[3].status==='fulfilled'&&results[3].value!==null;
   $('v17-unified-auth-settings').hidden=positionConfirmed;
   status.textContent=positionConfirmed?'서버 등록 및 신규 투자기록 확인 · 참고 평가':'신규 투자기록 조회 암호 필요 또는 조회 실패 · 합계 미확인';
   history=results[6]?.status==='fulfilled'?results[6].value:null;
   const krNow=new Date(),krPrices=mergeKR(commonKR(common),dynamic);
   const directKR=win.ISA_PRIVATE_KRX?.configured?.()?(win.ISA_PRIVATE_KRX.snapshot?.()||win.ISA_PRIVATE_KRX.lastGood?.()):null;
   const auditedKR=auditedKRChartSnapshot(mergeVerifiedKRHistory(history,directKR,krPrices,krNow),krPrices,win.ISA_PRIVATE_KRX?.calculate,krNow);
   if(auditedKR)win.ISA_KR_APP?.applyVerifiedPrivateHistory?.(auditedKR);
   const labels=['공개 참고자료','미국 장중','미국 공식 일봉','신규 투자기록','공통 평가가격','국내 종가','국내 일봉'];
   const safeError=e=>/^shared_read_\d{3}$/.test(e?.message||'')?'HTTP '+e.message.slice(-3):'조회 실패';
   status.textContent+=' · '+results.map((r,i)=>labels[i]+': '+(i===1&&win.location?.origin==='https://jungho-v17-preview.pages.dev'?'미리보기 조회 제외 · 공식 일봉 사용':r.status==='fulfilled'?'응답 확인':safeError(r.reason))).join(' / ');
   const usSymbols=[...new Set(Object.values(model.state.holdings).map(h=>model.state.catalog[h.instrumentId]).filter(i=>i?.market==='US').map(i=>i.symbol))];
   const usDetails=usSymbols.map(symbol=>{const q=daily?.bySymbol?.[symbol];return symbol+' '+(q?.symbol===symbol&&q.currency==='USD'&&positive(q.close)&&/^\d{8}$/.test(q.date||'')&&(q.valuationSource==='Alpaca SIP raw daily'||(!q.valuationSource&&q.source==='Alpaca SIP raw daily'))?q.date+' USD '+q.close+(validFx(reference?.fx)?' (참고 '+Math.round(q.close*reference.fx.rate).toLocaleString('ko-KR')+'원/주)':''):'공식 가격 미확인');});
   status.textContent+=' · 미국 저장 일봉 (최신 여부 별도 검증): '+(usDetails.join(' / ')||'등록 종목 미확인');
   const fx=reference?.fx;
   status.textContent+=' · 참고 환율: '+(positive(fx?.rate)?fx.rate.toFixed(2)+'원/USD · 기준일 '+(fx.date||'미확인'):'미확인');
   const krCache=mergeKR(commonKR(common),dynamic);
   const krDetails=Object.entries(krCache.byId||{}).map(([id,q])=>id+' '+(q?.date||'날짜 미확인'));
   status.textContent+=' · 국내 저장 가격일: '+(krDetails.join(' / ')||'미확인');
   status.textContent+=' · 국내 일봉 상세 상태는 아래 참조';
  }catch(e){registryConfirmed=false;positionConfirmed=false;status.textContent='통합 조회 중단 · '+(e?.message==='sync_required'?'기존 동기화 연결 확인 필요':/^shared_read_\d{3}$/.test(e?.message||'')?'종목 목록 HTTP '+e.message.slice(-3):'종목 목록 또는 연결 확인 실패')+' · 기존 투자현황 유지';}
  finally{busy=false;refresh.disabled=false;render();}
 }
 form.addEventListener('submit',e=>{e.preventDefault();if(busy)return;const token=input.value;input.value='';try{position=positionClient({url:TARGET,token});load();}catch(_){status.textContent='투자기록 전용 암호 확인 필요';}});
 refresh.addEventListener('click',load);
 const topRefresh=$('account-summary-recalc');
 const topStatus=doc.createElement('p');topStatus.className='sub';topStatus.setAttribute('role','status');topStatus.style.cssText='overflow-wrap:anywhere;min-width:0;max-width:100%';
 if(topRefresh?.parentElement){const details=doc.createElement('details');const summary=doc.createElement('summary');summary.textContent='시세·환율 조회 상세 확인';details.style.cssText='min-width:0;max-width:100%;overflow-wrap:anywhere';details.append(summary,topStatus);topRefresh.parentElement.after(details);const mirror=()=>{topStatus.textContent=status.textContent;};mirror();if(typeof MutationObserver!=='undefined')new MutationObserver(mirror).observe(status,{childList:true,characterData:true,subtree:true});topRefresh.addEventListener('click',load);}
 win.addEventListener('storage',e=>{if(e.oldValue===e.newValue&&e.key!==null)return;if(e.key===REMOVED_LIST_KEY){render();return;}if(e.key===null||basisKeys.includes(e.key)||['isa-portfolio-sync-config-v1','isa-portfolio-sync-base-v1'].includes(e.key)){epoch++;registryConfirmed=false;positionConfirmed=false;records=null;render();status.textContent='기존 기록 변경 감지 · 자동 재조회 대기';}});
 win.addEventListener('isa-personal-us-quote-refreshed',()=>{live=win.ISA_PERSONAL_US?.scheduledSnapshot?.()||null;render();if(!model&&!busy&&Date.now()-lastLoad>60000&&canAutoLoadMarketData(win.localStorage))load();});
 // Read cached records only, at most once per five minutes while visible.
 const auto=()=>{render();if(!doc.hidden&&!busy&&Date.now()-lastLoad>=300000&&canAutoLoadMarketData(win.localStorage))load();};
 win.addEventListener('isa-us-valuation-refreshed',render);doc.addEventListener('isa-kr-dividends-updated',render);
 doc.addEventListener('isa-kr-private-data',()=>{if(!busy&&model)render();});
 win.setInterval(auto,60000);win.addEventListener('pageshow',auto);doc.addEventListener('visibilitychange',auto);win.addEventListener('online',auto);
 // Render fail-closed direction badges even before a first confirmed sync.
 paintSignals();
 if(canAutoLoadMarketData(win.localStorage))load();
}


// Read-only inventory for charts; never feeds order/decision calculations.
// Chart-only partial history: retain missing session positions, never bridge gaps,
// and compute each moving average only from its complete preceding session window.
export function partialKRChart(history,symbol,now=new Date()){
 if(history?.schema!=='kr-history-cache-v17'||history.cachedOnly!==true)return null;
 const raw=history.bySymbol?.[symbol];if(!Array.isArray(raw))return null;
 const cal=KR_REVIEWED_SCHEDULE_2026,phase=krHistorySessions(now,cal);
 const limit=phase.confirmed?phase.expected:day(now);
 const sessions=Object.keys(cal.sessions).filter(d=>cal.sessions[d]&&d<=limit&&(phase.confirmed||d<limit)).sort();
 const seen=new Map(),conflicts=new Set();
 for(const row of raw){
  const b=validateKRBar(row,limit);
  if(!b||b.symbol!==symbol||!sessions.includes(b.date))continue;
  if(seen.has(b.date)&&JSON.stringify(seen.get(b.date))!==JSON.stringify(b))conflicts.add(b.date);else seen.set(b.date,b);
 }
 for(const d of conflicts)seen.delete(d);
 const latest=sessions.findLastIndex(d=>seen.has(d));if(latest<0)return null;
 const series=sessions.slice(Math.max(0,latest-19),latest+1).map(d=>{
  const index=sessions.indexOf(d),b=seen.get(d);
  const ma=n=>{if(index+1<n)return null;const w=sessions.slice(index-n+1,index+1).map(k=>seen.get(k));return w.every(Boolean)?w.reduce((sum,x)=>sum+x.close,0)/n:null;};
  return {date:d,close:b?.close??null,volume:b?.volume??null,ma5:ma(5),ma20:ma(20)};
 });
 return {series,latest:series.at(-1),count:seen.size,expected:phase.confirmed?phase.expected:null};
}
function partialKRChartSVG(series){
 const values=series.flatMap(r=>[r.close,r.ma5,r.ma20]).filter(positive);if(!values.length)return '';
 const min=Math.min(...values),max=Math.max(...values),pad=Math.max((max-min)*.08,max*.005),lo=min-pad,hi=max+pad;
 const x=i=>48+i*274/Math.max(1,series.length-1),y=v=>105-88*(v-lo)/(hi-lo);
 let out='<svg class="kr-trend-chart" viewBox="0 0 340 150" width="100%" role="img" aria-label="확보된 국내 확정 일봉 차트">';
 for(const f of [0,.5,1]){const v=lo+(hi-lo)*f;out+='<line x1="48" x2="322" y1="'+y(v)+'" y2="'+y(v)+'" stroke="#405670" stroke-dasharray="3 4"/><text x="43" y="'+(y(v)+3)+'" text-anchor="end" fill="#a9bdd5" font-size="8">'+Math.round(v).toLocaleString('ko-KR')+'</text>';}
 for(const [key,color] of [['close','#f87171'],['ma5','#24bf9a'],['ma20','#eab308']]){
  let last=null;
  series.forEach((r,i)=>{const v=r[key];if(!positive(v)){last=null;return;}if(last!==null)out+='<line x1="'+x(last)+'" y1="'+y(series[last][key])+'" x2="'+x(i)+'" y2="'+y(v)+'" stroke="'+color+'" stroke-width="2"/>';out+='<circle cx="'+x(i)+'" cy="'+y(v)+'" r="1.8" fill="'+color+'"/>';last=i;});
 }
 const volMax=Math.max(1,...series.map(r=>r.volume??0));series.forEach((r,i)=>{if(r.volume===null)return;const h=20*r.volume/volMax;out+='<rect x="'+(x(i)-2)+'" y="'+(132-h)+'" width="4" height="'+h+'" fill="#6b829f"/>';});
 for(const i of [0,series.length-1])out+='<text x="'+x(i)+'" y="146" text-anchor="'+(i===0?'start':'end')+'" fill="#a9bdd5" font-size="9">'+series[i].date.slice(4,6)+'/'+series[i].date.slice(6)+'</text>';
 return out+'</svg>';
}

export function chartHistoryInventory(history,symbol,now=new Date()){
 const phase=krHistorySessions(now,KR_REVIEWED_SCHEDULE_2026);
 const prior=phase.confirmed?phase:krHistorySessions(new Date(day(now).replace(/^(\d{4})(\d{2})(\d{2})$/,'$1-$2-$3')+'T00:00:00+09:00'),KR_REVIEWED_SCHEDULE_2026);
 const raw=history?.schema==='kr-history-cache-v17'&&history.cachedOnly===true?history.bySymbol?.[symbol]:null;
 if(!prior.confirmed||!Array.isArray(raw)||prior.sessions?.length!==40)return null;
 const needed=new Set(prior.sessions),seen=new Map(),conflicts=new Set();
 for(const row of raw){
  const b=validateKRBar(row,prior.expected);
  if(!b||b.symbol!==symbol||!needed.has(b.date))continue;
  if(seen.has(b.date)&&JSON.stringify(seen.get(b.date))!==JSON.stringify(b))conflicts.add(b.date);
  else seen.set(b.date,b);
 }
 for(const d of conflicts)seen.delete(d);
 return {expected:prior.expected,count:seen.size,latest:[...seen.keys()].sort().at(-1)||null,missing:prior.sessions.filter(d=>!seen.has(d)),conflicts:conflicts.size};
}

// Display the same verified bands already used by the cards; no new calculation or fetch.
export function krDisplayedBasisStatus(snapshot){
 const dates=new Map();
 for(const symbol of ['reit','sol','robot','space','sofr','tr']){
  const row=snapshot?.rows?.[symbol],date=row?.band?.date;
  if(row?.dateMismatch||!/^\d{8}$/.test(date||''))continue;
  dates.set(date,(dates.get(date)||0)+1);
 }
 const count=[...dates.values()].reduce((a,b)=>a+b,0);
 return '그래프·투자판단 검증 기준 · '+(count?[...dates.entries()].sort(([a],[b])=>b.localeCompare(a)).map(([date,n])=>date+' '+n+'/6종목').join(' · '):'확정 자료 검증 대기')+(count>0&&count<6?' · 나머지 '+(6-count)+'종목 검증 대기':'');
}

export function krHistoryStatus(history,context=null){
 if(context){
  const now=context.now??new Date();
  let phase=krHistorySessions(now,KR_REVIEWED_SCHEDULE_2026),prefix='';
  // Diagnostics only: during today's session, count the previous completed
  // session's history without changing the decision calendar or its guard.
  if(!phase.confirmed&&phase.reason==='장중 또는 확정 종가 대기'){
   const day=Object.fromEntries(new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Seoul',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(now).map(x=>[x.type,x.value]));
   const prior=krHistorySessions(new Date(day.year+'-'+day.month+'-'+day.day+'T00:00:00+09:00'),KR_REVIEWED_SCHEDULE_2026);
   if(prior.confirmed){
    phase=prior;
    prefix='장중 또는 확정 종가 대기 · 직전 확정 일봉 기준 임시 판단 가능 · 직전 완료 거래일 자료 점검 (참고) · ';
   }
  }
  if(!phase.confirmed)return '국내 일봉 검증 대기 · '+phase.reason;
  if(history?.schema!=='kr-history-cache-v17'||history.cachedOnly!==true)return prefix+'국내 일봉 조회 실패 또는 서버 미준비 · 필요 종가 '+phase.expected+' · 투자 판단 보류';
  const names={'329200':'리츠','0167B0':'SOL','469070':'로봇','0131V0':'우주항공','455030':'SOFR','278530':'200TR'};
  const needed=new Set(phase.sessions);
  let total=0,ready=0,fresh=0;
  const details=Object.entries(names).map(([symbol,name])=>{
   const seen=new Map(),conflicts=new Set();
   const rows=Array.isArray(history.bySymbol?.[symbol])?history.bySymbol[symbol]:[];
   for(const row of rows){
    const b=validateKRBar(row,phase.expected);
    if(!b||b.symbol!==symbol||!needed.has(b.date))continue;
    if(seen.has(b.date)&&JSON.stringify(seen.get(b.date))!==JSON.stringify(b))conflicts.add(b.date);
    else seen.set(b.date,b);
   }
   for(const date of conflicts)seen.delete(date);
   const missing=phase.sessions.filter(date=>!seen.has(date)),q=context.quotes?.[symbol];
   const quoteOK=confirmKRCloseDate(phase,q,symbol);
   const match=quoteOK&&seen.get(phase.expected)?.close===q.close;
   total+=seen.size;
   if(quoteOK)fresh++;
   if(!missing.length&&match)ready++;
   return name+' '+seen.size+'/40 · '+(!missing.length?'필수 일봉 확보':'누락 '+missing.length+'일 (최근 '+missing.at(-1)+')')+
    (conflicts.size?' · 충돌 '+conflicts.size+'일':'')+' · '+(!quoteOK?'필요 종가 미확인':match?'종가 일치':seen.has(phase.expected)?'종가 불일치':'최신 일봉 누락');
  });
  return prefix+'필요 종가 '+phase.expected+' · 다음 거래일 '+phase.nextSession+' · 필수 일봉 '+total+'/240개 · 최신 종가 '+fresh+'/6종목 · 종가·일봉 일치 '+ready+'/6종목 · '+details.join(' / ');
 }

 const names={'329200':'리츠','0167B0':'SOL','469070':'로봇','0131V0':'우주항공','455030':'SOFR','278530':'200TR'};
 if(history?.schema!=='kr-history-cache-v17'||history.cachedOnly!==true)return '국내 일봉 조회 실패 또는 서버 미준비 · 투자 판단 보류';
 const details=Object.entries(names).map(([symbol,name])=>{
  const dates=[...new Set((Array.isArray(history.bySymbol?.[symbol])?history.bySymbol[symbol]:[]).filter(b=>b?.code===symbol&&/^\d{8}$/.test(b.date)&&positive(b.close)).map(b=>b.date))].sort();
  return {name,count:dates.length,last:dates.at(-1)||'없음'};
 });
 return '국내 일봉 수집 '+details.reduce((n,d)=>n+Math.min(d.count,40),0)+'/240개 (목표 기준) · 40개 이상 확보 '+details.filter(d=>d.count>=40).length+'/6종목 · 거래일 미검증 · '+details.map(d=>d.name+' '+d.count+'개 (목표 40개) · 최근 '+d.last).join(' / ');
}

export function confirmedMonthlyLimit(storage,revision){
 try{
  const b=JSON.parse(syncItem(storage,'isa-portfolio-sync-base-v1')),c=JSON.parse(syncItem(storage,'isa-portfolio-sync-config-v1')),k='isa-unattended-order-plan-v1',url='https://jungho-portfolio-sync.pdk7101.workers.dev/sync';
  if(c?.url!==url||b?.url!==url||!Number.isSafeInteger(revision)||revision<1||b.revision!==revision||typeof b.data?.[k]!=='string'||storage.getItem(k)!==b.data[k])return null;
  const n=JSON.parse(b.data[k]).monthlyMax;
  return Number.isSafeInteger(n)&&n>0?n:null;
 }catch(_){return null;}
}

export function verifiedUSSplit(q){return q?.source==='Alpaca SIP split daily'&&q.valuationSource==='Alpaca SIP raw daily'&&q.status==='ready'&&q.analysisVersion===3;}

 // Historical diagnostics: only completed, calendar-validated saved candles.
 // No fetch, writes, order signals, substitution of missing candles, or use of later bars in indicators.
export function replaySavedBars({rows,market,symbol,expected,limit=3}={}){
 if(!Array.isArray(rows)||!/^\d{8}$/.test(expected||'')||!['KR','US'].includes(market))return [];
 const trading=market==='KR'?d=>!!KR_REVIEWED_SCHEDULE_2026.sessions[d]:tradingDate;
 if(!trading(expected))return [];
 const dates=[],day=new Date(expected.slice(0,4)+'-'+expected.slice(4,6)+'-'+expected.slice(6,8)+'T00:00:00Z');
 for(let n=0;n<100&&dates.length<40+limit-1;n++,day.setUTCDate(day.getUTCDate()-1)){
  const key=day.toISOString().slice(0,10).replaceAll('-','');
  if(market==='KR'&&!Object.hasOwn(KR_REVIEWED_SCHEDULE_2026.sessions,key))break;
  if(trading(key))dates.unshift(key);
 }
 const map=new Map(),conflicts=new Set();
 for(const row of rows){
  if(!row||!dates.includes(row.date))continue;
  let b;
  if(market==='KR')b=validateKRBar(row,expected);
  else if([row.open,row.high,row.low,row.close].every(positive)&&row.high>=Math.max(row.open,row.close)&&row.low<=Math.min(row.open,row.close)&&row.high>=row.low&&Number.isFinite(row.volume)&&row.volume>=0)
   b={symbol,date:row.date,open:row.open,high:row.high,low:row.low,close:row.close,volume:row.volume};
  if(!b||b.symbol!==symbol)continue;
  if(map.has(b.date)&&JSON.stringify(map.get(b.date))!==JSON.stringify(b))conflicts.add(b.date);
  else map.set(b.date,b);
 }
 for(const date of conflicts)map.delete(date);
 const mean=(bars,key)=>bars.reduce((a,b)=>a+b[key],0)/bars.length;
 return dates.slice(-limit).reverse().map(date=>{
  const i=dates.indexOf(date),window=dates.slice(Math.max(0,i-39),i+1),bars=window.map(d=>map.get(d));
  const last=map.get(date),recent=bars.slice(-21),next=map.get(dates[i+1]);
  const count=bars.filter(Boolean).length;
  const base={date,count,complete:window.length===40&&count===40,close:last?.close??null,nextCloseReturn:last&&next?(next.close/last.close-1)*100:null};
  if(recent.length<21||recent.some(b=>!b))return {...base,metrics:null};
  const ma5=mean(recent.slice(-5),'close'),ma20=mean(recent.slice(-20),'close'),previousMa20=mean(recent.slice(0,-1),'close'),previousMa5=mean(recent.slice(-6,-1),'close'),previousVolumeAverage=mean(recent.slice(0,-1),'volume');
  return {...base,metrics:{ma5,ma20,maRising:ma20>previousMa20,deadCross:previousMa5>=previousMa20&&ma5<ma20,volume:last.volume,previousVolumeAverage,low20:Math.min(...recent.slice(-20).map(b=>b.low)),high20:Math.max(...recent.slice(-20).map(b=>b.high)),volumeRatio:previousVolumeAverage>0?last.volume/previousVolumeAverage:null}};
 });
}
// Recompute the stored provider analysis independently; do not reinterpret missing history.
export function auditSavedUS(q,symbol,now=new Date()){
 const expected=closeContext(now).expected;
 const fail=reason=>({ok:false,reason,rows:[]});
 if(!expected||!verifiedUSSplit(q)||q.symbol!==symbol||q.currency!=='USD'||!tradingDate(q.date)||q.date>expected||q.bars?.length!==40||q.bars.at(-1)?.date!==q.date||q.bars.at(-1)?.close!==q.close)return fail('공식 저장 일봉 계약 미확인');
 const rows=replaySavedBars({rows:q.bars,market:'US',symbol,expected:q.date}),r=rows[0],m=r?.metrics,t=q.trend;
 if(!r?.complete||!m||r.close!==q.close)return {...fail('40개 연속 일봉 또는 종가 불일치'),rows};
 const equal=(a,b)=>Number.isFinite(a)&&Number.isFinite(b)&&Math.abs(a-b)<=1e-8*Math.max(1,Math.abs(a),Math.abs(b));
 const fields=['ma5','ma20','volume','previousVolumeAverage'];
 const mismatches=fields.filter(k=>!equal(t?.[k],m[k]));
 for(const k of ['maRising','deadCross'])if(t?.[k]!==m[k])mismatches.push(k);
 for(const k of ['low20','high20'])if(!equal(q[k],m[k]))mismatches.push(k);
 for(const k of ['ma5','ma20'])if(q[k]!==undefined&&!equal(q[k],m[k]))mismatches.push('top.'+k);
 return {ok:mismatches.length===0,reason:mismatches.length?'저장 지표 불일치: '+mismatches.join(', '):'원본 40일봉과 저장 지표 일치',rows};
}
// Bridge only independently audited split-adjusted US 40-bar histories to
// the existing US cards. Unadjusted bars remain visible in diagnostics only.
// Strict latest-session evidence; historical replay intentionally keeps its older-date contract.
function auditUSWindow(daily,symbol,now){
 const expected=closeContext(now).expected,q=daily?.bySymbol?.[symbol];
 const fail=reason=>({ok:false,reason,date:null});
 if(!expected||daily?.schema!=='us-private-daily-v17'||daily.cachedOnly!==true||daily.expectedDate!==expected||q?.date!==expected||q.expectedDate!==expected||q.barCount!==40)return fail('packet');
 const audit=auditSavedUS(q,symbol,now);
 if(!audit.ok)return fail('invalid_history');
 if(symbol==='SPCX'&&q.bars.some(b=>b.date<'20260612'))return fail('pre_listing');
 return {ok:true,reason:'verified',date:expected,bars:q.bars,audit};
}
// Read-only entry point for future shadow evaluation. The supplied KR quote must
// already be from the independently confirmed close path (not an intraday quote).
export function auditAnalysisHistory({market,symbol,history,daily,quote,now=new Date()}={}){
 if(typeof symbol!=='string'||!symbol.trim())return {ok:false,reason:'identity',date:null};
 if(market==='KR')return auditKRWindow(history,quote,symbol,completedKRHistoryPhase(now));
 if(market==='US')return auditUSWindow(daily,symbol,now);
 return {ok:false,reason:'market',date:null};
}
export function auditedUSCardSnapshot(daily,now=new Date()){
 const expected=closeContext(now).expected;
 const empty={schema:'v17-audited-us-cards',expectedDate:expected,items:[],extraQuotes:{}};
 if(!expected||daily?.schema!=='us-private-daily-v17'||daily.cachedOnly!==true||daily.expectedDate!==expected||!daily.bySymbol||typeof daily.bySymbol!=='object')return empty;
 const tickers={schd:'SCHD',agnc:'AGNC',spym:'SPYM',cony:'CONY',spacex:'SPCX'};
 const items=[],extraQuotes={};
 for(const [id,symbol] of Object.entries(tickers)){
  const q=daily.bySymbol[symbol];
  if(!auditUSWindow(daily,symbol,now).ok)continue;
  const bars=q.bars.map(({date,open,high,low,close,volume})=>({date,open,high,low,close,volume}));
  const ma5=q.trend.ma5,ma20=q.trend.ma20;
  const quote={id,ticker:symbol,ok:true,date:expected,close:q.close,currency:'USD',source:'Alpaca SIP split daily (verified raw close)',
   bars,low20:q.low20,high20:q.high20,trend:{...q.trend,ma5,ma20,previousMa5:bars.slice(-6,-1).reduce((n,b)=>n+b.close,0)/5,
   previousMa20:bars.slice(-21,-1).reduce((n,b)=>n+b.close,0)/20},verifiedPrivate:true};
  // Keep dividend and corporate-action event metadata absent, not empty.
  // This private OHLCV feed never certified an absence of those events.
  if(id==='spacex')extraQuotes.spacex=quote;else items.push(quote);
 }
 return {...empty,items,extraQuotes};
}
export function confirmedUSReplayConfig(storage,revision){
 try{
  const b=JSON.parse(syncItem(storage,'isa-portfolio-sync-base-v1')||'null'),c=JSON.parse(syncItem(storage,'isa-portfolio-sync-config-v1')||'null'),k='isa-us-signal-limits-v1',url='https://jungho-portfolio-sync.pdk7101.workers.dev/sync';
  if(b?.url!==url||c?.url!==url||!Number.isSafeInteger(revision)||revision<1||b.revision!==revision||!Object.hasOwn(b.data||{},k)||storage.getItem(k)!==b.data[k])return null;
  const caps=b.data[k]===null?{}:JSON.parse(b.data[k]);
  if(!caps||typeof caps!=='object'||Array.isArray(caps))return null;
  return {caps};
 }catch(_){return null;}
}
export function savedUSScenario({q,symbol,audit,basis,config,fx,engine,now=new Date()}={}){
 const wait=reason=>({type:'wait',reason,evaluated:false});
 const {profile}=resolveAnalysisProfile({account:'toss-us',market:'US',venue:'US',symbol});
 if(profile.replay==='paused')return {type:'stop',reason:'기존 자동매수 중지 유지',evaluated:false};
 if(profile.replay==='reference')return wait('기존 전략 대상 외');
 if(profile.replay!=='engine'||!audit?.ok||!q)return wait('저장 일봉·지표 일치 확인 대기');
 if(!config||!basis||!Number.isFinite(basis.qty)||basis.qty<0||basis.qty>0&&!positive(basis.avgKRW))return wait('현재 동기화 보유·상한 확인 대기');
 const stamp=Date.parse(fx?.observedAt),age=now.getTime()-stamp;
 if(!validFx(fx,now.getTime())||!Number.isFinite(age)||age<0||age>3*86400000)return wait('현재 참고환율 확인 대기');
 const id=profile.legacyId,raw=config.caps?.[id],cap=raw==null||raw===''?null:Number(raw);
 if(cap!==null&&(!positive(cap)||cap<100||cap>10000000))return wait('현재 상한 설정 오류');
 if(typeof engine?.evaluate!=='function')return wait('기존 미국 판단 엔진 확인 대기');
 // Scenario only: stored completed close + CURRENT confirmed basis, cap and reference FX.
 // It is not a historical order signal; do not pass to the live signal renderer.
 const v=engine.evaluate(id,{x:{...q,ok:true},usdClose:q.close,usdPrice:q.close,krw:{amount:q.close*fx.rate,source:fx.source,manual:false},session:{expected:q.date,calendarKnown:true,open:false},qty:basis.qty,avg:basis.qty===0?null:basis.avgKRW,priceKind:'usd-close'},cap);
 return {type:['buy','wait','stop','sell'].includes(v?.type)?v.type:'wait',reason:v?.title||'판단 확인 대기',evaluated:true};
}
// Isolated, completed-close shadow only. No UI caller, orders, storage or fetch.
 // The caller supplies already authenticated in-memory registry, confirmed basis and
 // normalized official KR close (/valuation + /kr-dynamic), never raw/manual prices.
 // Settings snapshots must be obtained via the existing confirmed settings helpers.
export function evaluateAnalysisShadow({model,registryConfirmed=false,legacy,records,positionConfirmed=false,kr,history,daily,krConfig,usConfig,fx,engine,now=new Date()}={}){
 const envelope=(status,reason,rows=[])=>({schema:'ieum-analysis-shadow-v1',mode:'shadow',status,reason,rows});
 const obj=v=>!!v&&typeof v==='object'&&!Array.isArray(v);
 if(registryConfirmed!==true||!obj(model?.state?.holdings)||!obj(model?.state?.catalog)||!Array.isArray(model.added))return envelope('blocked','registry_unconfirmed');
 if(!(now instanceof Date)||!Number.isFinite(+now))return envelope('blocked','invalid_clock');
 const legacyIds=new Set(aliases.map(a=>holdingId(a.account,instrument(a)))),added=new Set(model.added);
 const entries=[],seen=new Set();
 // Validate account, catalog and holding identity independently of any valuation rows.
 for(const [id,h] of Object.entries(model.state.holdings)){
  if(h?.archived===true)continue;
  const i=model.state.catalog[h?.instrumentId];
  try{
   const canonical=instrument(i),expectedId=holdingId(h.account,canonical);
   if(h.archived!==false||h.id!==id||expectedId!==id||canonical.id!==h.instrumentId||i.id!==canonical.id||i.market!==canonical.market||i.venue!==canonical.venue||i.symbol!==canonical.symbol||i.currency!==canonical.currency||(!legacyIds.has(id)&&!added.has(id))||(legacyIds.has(id)&&added.has(id)))return envelope('blocked','registry_identity');
  }catch(_){return envelope('blocked','registry_identity');}
  const key=h.account+'|'+i.market+'|'+i.symbol;
  if(seen.has(key))return envelope('blocked','registry_ambiguous');
  seen.add(key);
  const {profile,accountPolicy}=resolveAnalysisProfile({account:h.account,market:i.market,venue:i.venue,symbol:i.symbol});
  entries.push({id,h,i,profile,accountPolicy});
 }
 const revision=Number.isSafeInteger(legacy?.revision)&&legacy.revision>0?legacy.revision:null;
 const basisOf=({id,i})=>{
  const values=legacyIds.has(id)?(revision?legacy.basis:null):(positionConfirmed===true?records:null);
  const b=obj(values)&&Object.hasOwn(values,id)?values[id]:null;
  return b&&Number.isFinite(b.qty)&&b.qty>=0&&(i.market!=='KR'||Number.isSafeInteger(b.qty))&&(b.qty===0||positive(b.avgKRW)&&Number.isFinite(b.qty*b.avgKRW))?{qty:b.qty,avgKRW:b.qty===0?null:b.avgKRW}:null;
 };
 const quoteOf=i=>{
  const q=kr?.byId?.[i.id];
  return q?.id===i.id&&q.symbol===i.symbol&&q.venue===i.venue&&q.currency==='KRW'&&positive(q.close)?q:null;
 };
 const audits=new Map();
 const auditOf=i=>{
  if(!audits.has(i.id)){
   // A malformed individual packet must not block unrelated instruments.
   let evidence;
   try{evidence=auditAnalysisHistory({market:i.market,symbol:i.symbol,history,daily,quote:i.market==='KR'?quoteOf(i):undefined,now});}
   catch(_){evidence={ok:false,reason:'invalid_history',date:null};}
   audits.set(i.id,evidence);
  }
  return audits.get(i.id);
 };
 const krPhase=krHistorySessions(now,KR_REVIEWED_SCHEDULE_2026),krCalendar=resolveKRCalendar(now,KR_REVIEWED_SCHEDULE_2026);
 const krReady=!!revision&&krConfig?.revision===revision&&krConfig.signalOnly===true&&obj(krConfig.settings)&&['ma','manual','both'].includes(krConfig.settings.capMode)&&['robotCap','spaceCap','solCap','trBase'].every(k=>{const v=krConfig.settings[k];return (typeof v==='number'||typeof v==='string'&&v.trim()!=='')&&positive(Number(v));});
 const usReady=!!revision&&usConfig?.revision===revision&&obj(usConfig.caps);
 // Use only independently validated exact-date bars, closes and basis. The
 // established ISA plan retains cross-symbol linkage, schedule and cap logic.
 let isaPlan=null;
 if(krReady&&krPhase.confirmed){
  const verifiedHistory={},verifiedQuotes={},verifiedBasis={};
  for(const e of entries.filter(e=>e.profile.route==='isa-plan')){
   const b=basisOf(e),a=auditOf(e.i),q=quoteOf(e.i);
   if(!b||!a.ok||a.date!==krPhase.expected||!q)continue;
   const symbol=e.i.symbol;
   verifiedHistory[symbol]=a.bars.map(bar=>({...bar,code:symbol}));
   verifiedQuotes[symbol]={symbol,date:q.date,close:q.close};
   verifiedBasis[symbol]=b;
  }
  // Reuse the actual current direction-only plan; do not return quantities.
  isaPlan=dashboardKRPlan({now,history:verifiedHistory,quotes:verifiedQuotes,basis:verifiedBasis,settings:krConfig.settings,settingsConfirmed:true,signalOnly:true}).plan;
 }
 const rows=entries.map(e=>{
  const {id,h,i,profile,accountPolicy}=e;
  const base={id,account:h.account,market:i.market,symbol:i.symbol,profileId:profile.id,route:profile.route,accountPolicy,reviewOnly:true};
  const out=(type,reason,{date=null,evaluated=false,evidenceKind='none',evidenceState='not-required',evidenceReason=null}={})=>({...base,type,reason,date,evaluated,evidenceKind,evidenceState,evidenceReason});
  if(profile.replay==='paused')return out('stop','기존 자동매수 중지 유지',{evidenceKind:'policy'});
  if(profile.route==='reference')return out('wait','기존 전략 대상 외 · 참고 전용');
  if(profile.route==='wait')return out('wait','등록된 투자전략 없음');
  const b=basisOf(e);
  // Existing Toss KR cost-recovery review is close-only, not a technical buy
  // signal. Do not invent a new 40-bar prerequisite or apply ISA strategy.
  if(profile.route==='kr-review'){
   const q=quoteOf(i),verified=confirmKRCloseDate(krCalendar,q,i.symbol);
   const context={date:verified?q.date:null,evidenceKind:'close',evidenceState:verified?'verified':'unavailable',evidenceReason:verified?null:krCalendar.confirmed?'close':'calendar'};
   if(!b)return out('wait','보유 기록 확인 대기',context);
   const v=krDecision({account:h.account,symbol:i.symbol,quote:q,basis:b,expected:krCalendar.expected,confirmed:verified,calendarConfirmed:krCalendar.confirmed});
   return out(v.label==='매도 검토'?'sell':'wait',v.reason,{...context,evaluated:verified});
  }
  const a=auditOf(i),context={date:a.ok?a.date:null,evidenceKind:'daily',evidenceState:a.ok?'verified':'unavailable',evidenceReason:a.ok?null:a.reason};
  if(!b)return out('wait','서버 보유기록 확인 대기',context);
  if(!a.ok)return out('wait','최신 확정 일봉·지표 검증 대기',context);
  if(profile.route==='jepq'){
   const m=a.audit.rows[0].metrics,v=jepqPriceDirection(a.bars.at(-1).close,m.ma20,m);
   return out(v.type,v.reason,{...context,evaluated:true});
  }
  if(profile.route==='isa-plan'){
   if(!krPhase.confirmed||a.date!==krPhase.expected)return out('wait',krPhase.reason||'최신 확정 일봉 확인 대기',context);
   if(!krReady||!isaPlan)return out('wait','투자 설정 동기화 확인 대기',context);
   const v=isaPlan.rows[profile.legacyId];
   if(!v||!['buy','stop','wait'].includes(v.type))return out('wait','기존 ISA 판단 확인 대기',context);
   return out(v.type,v.reason,{...context,evaluated:true});
  }
  if(profile.route==='legacy-us'&&profile.replay==='engine'){
   if(!usReady)return out('wait','현재 동기화 보유·상한 확인 대기',context);
   if(fx?.manual===true||typeof fx?.source!=='string'||!fx.source.trim())return out('wait','현재 참고환율 확인 대기',context);
   try{
    const session=engine?.session?.(now);
    if(session?.calendarKnown!==true||session.open!==false||session.expected!==a.date)return out('wait','미국장 완료 거래일·장중 상태 확인 대기',context);
    // Use the existing closed-bar scenario and pass an isolated input copy.
    const v=savedUSScenario({q:structuredClone(daily.bySymbol[i.symbol]),symbol:i.symbol,audit:a.audit,basis:b,config:usConfig,fx,engine,now});
    return out(v.type,v.reason,{...context,evaluated:v.evaluated});
   }catch(_){return out('wait','기존 미국 판단 엔진 확인 대기',context);}
  }
  return out('wait','기존 전략 확인 대기',context);
 });
 return envelope('evaluated','shadow_only',rows);
}
// The deployed preview uses index.html, not the isolated readonly-preview-v17.html flag.
export function savedReplayVisible(doc,win){
 return win?.location?.origin==='https://jungho-v17-preview.pages.dev'||doc?.documentElement?.dataset?.v17Readonly==='true';
}
export function mountSavedReplay(doc,root,{history,daily,quotes,basis,config,settingsConfirmed,settingsReason=null,now,usBasis,usConfig,fx,engine,open=false,detailOpen=false}){

 const panel=doc.createElement('details'),title=doc.createElement('summary');
 panel.id='v17-saved-replay';panel.open=open;title.textContent='과거 실제 일봉 재현 검증 (참고 전용)';panel.append(title);
 const line=s=>{const p=doc.createElement('p');p.className='sub';p.textContent=s;panel.append(p);};
 line('이미 조회한 저장 자료만 사용 · 추가 수집/저장/주문 없음 · 현재 투자판단과 분리. 이후 종가 변화는 가격 수익률 참고이며 실제 체결·배당·환율 포함 성과가 아닙니다.');
 const dayText=day(now),prior=new Date(dayText.slice(0,4)+'-'+dayText.slice(4,6)+'-'+dayText.slice(6,8)+'T00:00:00+09:00');
 const krPhase=resolveKRCalendar(now,KR_REVIEWED_SCHEDULE_2026),krExpected=krPhase.expected||resolveKRCalendar(prior,KR_REVIEWED_SCHEDULE_2026).expected;
 const codeNames={'329200':'리츠','0167B0':'SOL','469070':'로봇','0131V0':'우주항공','455030':'SOFR','278530':'200TR'};
 const validHistory=history?.schema==='kr-history-cache-v17'&&history.cachedOnly===true?history.bySymbol:null;
 const fmt=n=>Number.isFinite(n)?n.toLocaleString('ko-KR',{maximumFractionDigits:3}):'미확인';
 const labels={buy:'매수 검토',stop:'중지',sell:'매도 검토',wait:'보류'};
 const ids={'329200':'reit','0167B0':'sol','469070':'robot','0131V0':'space','455030':'sofr','278530':'tr'};
 const krRows=Object.entries(codeNames).map(([symbol,name])=>({symbol,name,rows:replaySavedBars({rows:validHistory?.[symbol],market:'KR',symbol,expected:krExpected})}));
 // Replay only independently stored quote dates, never synthesize a closing quote from its candle.
 const quoteDates=[...new Set(Object.values(quotes||{}).map(q=>q?.date).filter(d=>/^\d{8}$/.test(d||'')&&d<=krExpected))].sort().reverse().slice(0,3);
 const plans=quoteDates.map(date=>{
  const at=new Date(date.slice(0,4)+'-'+date.slice(4,6)+'-'+date.slice(6,8)+'T18:00:00+09:00');
  return {date,plan:dashboardKRPlan({signalOnly:config?.signalOnly===true,now:at,history:validHistory,quotes,basis,settings:config?.settings,trQty:config?.trQty,settingsConfirmed}).plan};
 });
 const usRows=['SCHD','AGNC','SPYM','CONY','SPCX'].map(symbol=>{
  const q=daily?.bySymbol?.[symbol],audit=auditSavedUS(q,symbol,now);
  return {symbol,q,audit,v:savedUSScenario({q,symbol,audit,basis:usBasis?.[symbol],config:usConfig,fx,engine,now})};
 });
 const best=plans[0];
 const heading=doc.createElement('h4');heading.textContent=config?.signalOnly?'검증 요약 · 매수·중지·보류 모의 재현 (수량 직접 결정)':config?.fixedRuleOnly?'검증 요약 · 기존 고정 규칙 시험 (실제 적립 설정 아님)':'검증 요약 · 현재 투자기준 적용 모의 재현';panel.append(heading);
 line('국내 '+(best?'저장 종가 '+best.date+' · 다음 거래일 '+(best.plan.phase?.nextSession||'미확인'):'독립 저장 종가 미확인')+' · 당시 투자기록 아님');
 line('국내 투자 설정: '+(settingsConfirmed?(config?.signalOnly?'매수 기준 동기화 확인 · 수량 직접 결정 · 예산 별도 확인':config?.fixedRuleOnly?'실제 계획 불일치: '+config.problems.join(' / ')+' · 기존 1주·연동 규칙 시험만 허용 · 실제 판단 보류':config?.trQtyUnconfirmed?'200TR 감시 수량 미확인 · 다른 5종목 모의 재현만 허용 · 현재 주문 판단 조건 유지':'동기화 확인'):settingsReason||'동기화 확인 대기')+' · 기존 설정 자동 변경 없음');
 for(const {symbol,name,rows} of krRows){
  const row=best&&rows.find(r=>r.date===best.date),r=best?.plan.rows?.[ids[symbol]];
  // Older cached closes may fall outside the three displayed dates; do not mislabel a different date.
  const reason=symbol==='278530'&&settingsConfirmed&&config?.trQtyUnconfirmed?'200TR 감시 수량 미확인 · 감시 보류':r?.reason||'독립 저장 종가 확인 대기';
  line(name+' · '+(row?row.count+'/40':'일봉 개수 미확인')+' · '+(r?(config?.signalOnly&&r.type==='buy'?'매수':labels[r.type]||'보류'):'보류')+(!config?.signalOnly&&r?.qty>0?' '+r.qty+'주':'')+' · '+reason);
 }
 if(config?.signalOnly)line('매수 신호는 조건 충족 안내이며 수량·예상 주문금액·예산 충족 여부는 직접 판단합니다.');
 if(best&&!config?.signalOnly){
  const p=best.plan,accepted=Object.entries(p.rows||{}).filter(([,r])=>r.type==='buy');
  const total=accepted.reduce((sum,[id,r])=>{const symbol=Object.keys(ids).find(k=>ids[k]===id),q=quotes?.[symbol];return sum+(q?.date===best.date&&positive(q.close)&&Number.isSafeInteger(r.qty)?q.close*r.qty:NaN);},0);
  line('국내 모의 합계 · 매수 검토 '+accepted.length+'종목 · 최종 예상 '+(p.verified&&Number.isFinite(total)?fmt(total)+'원':'미확인')+' · '+(p.overBudget?'예산 초과로 보류':p.budgetConfigured?'일 예산 '+fmt(p.budget)+'원':'일 예산 미설정 또는 미확인'));
 }
 if(config?.fixedRuleOnly)line('위 국내 수량 및 예상액은 기존 고정 규칙의 시험 결과이며 실제 정기매수 계획·주문 수량이 아닙니다.');
 line('미국 · 저장 일봉 검증 및 현재 기준 모의 판단 (환율일 '+(fx?.date||'미확인')+')');
 for(const {symbol,q,audit,v} of usRows)line(symbol+' · '+(q?.date||'기준일 미확인')+' · '+(audit.ok?'40/40 지표 일치':'검증 대기')+' · '+labels[v.type]+' · '+v.reason);
 const detail=doc.createElement('details'),detailTitle=doc.createElement('summary');
 detail.id='v17-saved-replay-detail';detail.open=detailOpen;detailTitle.textContent='종목별 3거래일 상세 지표 및 근거';detail.append(detailTitle);
 const detailLine=s=>{const p=doc.createElement('p');p.className='sub';p.textContent=s;detail.append(p);};
 const show=(name,rows)=>{
  if(!rows.length){detailLine(name+' · 저장 일봉 검증 대기');return;}
  for(const r of rows)detailLine(name+' '+r.date+' · '+r.count+'/40 · 종가 '+fmt(r.close)+(r.metrics?' · 5일선 '+fmt(r.metrics.ma5)+' · 20일선 '+fmt(r.metrics.ma20)+' · 거래량 배율 '+fmt(r.metrics.volumeRatio):' · 지표 계산 자료 부족')+(r.nextCloseReturn===null?'':' · 다음 종가 변화 '+fmt(r.nextCloseReturn)+'%'));
 };
 detailLine('국내 · 최근 완료 거래일 3일');
 for(const {name,rows} of krRows)show(name,rows);
 for(const {date,plan} of plans)detailLine('국내 '+date+' · '+(config?.signalOnly?'매수·중지·보류 모의 재현 (수량 직접 결정)':config?.fixedRuleOnly?'기존 고정 규칙 시험 (실제 계획 아님)':'현재 동기화 투자기준 적용 모의 재현 (당시 보유기록 아님)')+': '+Object.entries(plan.rows).map(([id,r])=>id+' '+(config?.signalOnly&&r.type==='buy'?'매수':labels[r.type]||'보류')+(!config?.signalOnly&&r.qty>0?' '+r.qty+'주':'')+' ('+r.reason+')').join(' / '));
 detailLine('미국 · 최근 저장된 공식 분할 보정 일봉의 최대 3개 거래일 · 원본과 저장 지표 대조');
 for(const {symbol,audit,v} of usRows){
  detailLine(symbol+' · '+(audit.ok?'검증 일치':'검증 대기')+' · '+audit.reason);
  show(symbol,audit.rows);
  detailLine(symbol+' · '+(v.evaluated?'저장 종가 + 현재 보유·상한·참고환율 적용 모의 재현 (당시 판단 아님, 환율일 '+fx.date+')':'모의 재현 상태')+' · '+labels[v.type]+' · '+v.reason);
 }
 detailLine('CONY 기존 자동매수 중지 유지 · SPCX 기존 전략 대상 외 · 과거 판단이나 이후 가격은 실제 주문에 연결하지 않습니다.');
 panel.append(detail);
 root.append(panel);
}

const cardSymbol={reit:'329200',sol:'0167B0',robot:'469070',space:'0131V0',sofr:'455030',tr:'278530'};
const directionLabel=type=>type==='buy'?'매수':type==='stop'?'중지':'보류';
// Separate today's independently verified direction from any prior-date replay.
export function buildKRCardSignals({current,expected,now,history,quotes,basis,config,confirmed=false,officialHistory=false,requireMatchingDate=false}={}){
 const rows={};
 const phase=krHistorySessions(now??new Date(),KR_REVIEWED_SCHEDULE_2026);
 // Replay only reviewed, completed sessions, never today's unconfirmed bar.
 const during=!phase.confirmed&&phase.reason==='장중 또는 확정 종가 대기';
 const clock=day(now??new Date());
 const previous=during?krHistorySessions(new Date(clock.slice(0,4)+'-'+clock.slice(4,6)+'-'+clock.slice(6,8)+'T00:00:00+09:00'),KR_REVIEWED_SCHEDULE_2026):null;
 const completed=during?previous:phase;
 const needed=during?clock:expected;
 const latest=completed?.confirmed?completed.expected:null;
 const dates=confirmed&&latest&&(during||phase.expected===expected)?
  (during?completed.sessions:completed.sessions.slice(0,-1)).slice(officialHistory?-20:-1).reverse():[];
 // Older reference is allowed only from the authenticated official history
 // cache. Keep exact-date quote matching for ordinary reference inputs.
 const safeQuotes=Object.fromEntries(Object.entries(quotes||{}).filter(([symbol,q])=>q?.symbol===symbol&&/^\d{8}$/.test(q.date)&&q.date<=latest&&positive(q.close)));
 const depend=id=>id==='reit'?['reit','robot','space','sol']:[id];
 const ready=(plan,id,date,reference=false)=>{
  const symbol=cardSymbol[id],a=plan?.analysis?.[id],q=safeQuotes[symbol],b=basis?.[symbol];
  return a?.ok&&q&&((q.date===date&&q.close===a.close)||(reference&&officialHistory&&q.date>date))&&b&&Number.isFinite(b.qty)&&b.qty>=0&&(b.qty===0||positive(b.avgKRW));
 };
 const historical=new Map();
 const replay=date=>{
  if(!historical.has(date)){
   const at=new Date(date.slice(0,4)+'-'+date.slice(4,6)+'-'+date.slice(6,8)+'T18:00:00+09:00');
   historical.set(date,dashboardKRPlan({now:at,history,quotes:safeQuotes,basis,settings:config?.settings,settingsConfirmed:true,signalOnly:true,historicalReference:officialHistory}).plan);
  }
  return historical.get(date);
 };
 for(const [id,symbol] of Object.entries(cardSymbol)){
  const r=current?.rows?.[id],q=quotes?.[symbol],dependencies=depend(id);
  const type=confirmed&&['buy','stop','wait'].includes(r?.type)?r.type:'wait';
  let prior=null,bandPlan=current;
  // A legitimate current wait is not a data failure. Preserve it.
  if(type==='wait'&&confirmed&&!dependencies.every(d=>ready(current,d,phase.expected))){
   for(const date of dates){
    const h=replay(date),p=h?.rows?.[id];
    if(h?.phase?.expected!==date||!['buy','stop','wait'].includes(p?.type)||!dependencies.every(d=>ready(h,d,date,true)))continue;
    prior={date,type:p.type,reason:p.reason,historyOnly:dependencies.some(d=>safeQuotes[cardSymbol[d]].date!==date)};bandPlan=h;
    break;
   }
  }
  // An older historical replay is not the decision for a newer received close.
  // Keep same-date previous-session advice, but fail closed for mismatched dates.
  const mismatch=requireMatchingDate&&prior&&dependencies.some(d=>safeQuotes[cardSymbol[d]]?.date!==prior.date);
  if(mismatch){
   const received=safeQuotes[symbol]?.date||latest;
   rows[id]={type:'wait',reason:(received||'최신')+' 종가 확보 · 동일 거래일 공식 일봉 또는 연동 조건 검증 대기 · '+prior.date+' 이전 판단 제외',prior:null,band:null,dateMismatch:true};
   continue;
  }
  const bandDate=prior?.date||phase.expected;
  const bandReady=confirmed&&bandDate&&dependencies.every(d=>ready(bandPlan,d,bandDate,!!prior));
  if(requireMatchingDate&&confirmed&&!bandReady){
   const received=safeQuotes[symbol]?.date;
   rows[id]={type:'wait',reason:(received?received+' 종가 확보':'확정 종가 미확인')+' · 동일 거래일 공식 일봉 또는 연동 조건 검증 대기',prior:null,band:null,dateMismatch:true};
   continue;
  }
  const band=bandReady?krCardPriceBand(id,bandPlan,basis?.[symbol],config?.settings,bandDate):null;
  rows[id]={band,type,reason:!confirmed?(r?.reason||'매수 기준·동기화 확인 대기'):q?.date!==expected&&expected?'필요 종가 '+expected+' 미확인':r?.reason||'확정 자료 확인 대기',prior};
 }
 return {expected:needed||null,rows};
}
// Price-only scenarios are a read-only view of the same confirmed signal inputs.
export function krCardPriceBand(id,plan,basis,settings,date){
 const bar=plan?.analysis?.[id],row=plan?.rows?.[id],t=bar?.trend;
 if(!bar?.ok||!row||!settings||!positive(bar.close)||!positive(t?.ma5)||!positive(t?.ma20))return null;
 let edges=[],classify;
 if(['robot','space','sol'].includes(id)){
  const cap=createKRCapEngine({settings,byId:plan.analysis,verified:k=>k===id})(id).value;
  edges=[cap,basis?.avgKRW,Math.floor((bar.low20+(bar.high20-bar.low20)*.3)/5)*5,t.ma20*.99,t.ma20*1.04];
  classify=p=>evaluateKRClose({bar:{...bar,close:p},cap,basis,graph:bar.graph,confirmed:true}).type;
 }else if(id==='tr'){
  const target=row.target;
  if(!positive(target))return null;
  edges=[target];classify=p=>p<=target?'buy':'wait';
 }else if(id==='reit'||id==='sofr'){
  if(!['buy','stop','wait'].includes(row.type))return null;
  classify=()=>row.type;
 }else return null;
 if(classify(bar.close)!==row.type)return null;
 return {price:bar.close,ma5:t.ma5,ma20:t.ma20,avg:basis?.avgKRW,edges,classify,date,nonPrice:id==='reit'?'연동 적립 조건 기준':id==='sofr'?'정기 적립 일정 기준':null};
}
// Recovered from the verified preview baseline; card presentation has priority.
export function krUnifiedAdvice({signalOnly=false,cardView=null,planRow=null,fallback=null}={}){
 if(signalOnly&&cardView)return {label:cardView.label+(cardView.historical?' (과거 참고)':''),reason:cardView.reason};
 if(planRow)return {label:planRow.type==='buy'?(signalOnly?'매수':'매수 검토'):planRow.type==='stop'?'중지':'보류',reason:planRow.reason+(!signalOnly&&planRow.qty>0?' · '+planRow.qty+'주':'')};
 return fallback||{label:'보류',reason:'확정 자료 확인 대기'};
}
export function krSummaryCardView(row){
 if(!row)return null;
 if(row.prior)return {label:directionLabel(row.prior.type)+' ('+row.prior.date+' 기준)',reason:row.prior.reason+' · 최신 확정 일봉 대기'+(row.prior.historyOnly?' · 저장 공식 일봉 참고':''),historical:row.prior.historyOnly===true};
 return {label:directionLabel(row.type),reason:row.reason||'확정 자료 확인 대기',historical:false};
}
export function paintKRSignalCards(doc,snapshot){
 const cards=doc.getElementById('funds'),plan=doc.getElementById('plan'),title=doc.getElementById('domestic-plan-title');
 const rows=snapshot?.rows||{};
 if(title)title.textContent='국내 ETF 모으기 · 매수/중지/보류 참고';
 if(plan){
  const values=Object.values(rows),count=t=>values.filter(r=>(r.prior?.type??r.type)===t).length,temporary=values.filter(r=>r.prior).length;
  plan.textContent='필요 확정 종가 '+(snapshot?.expected||'확인 대기')+' · 매수 후보 '+count('buy')+' / 중지 '+count('stop')+' / 보류 '+(values.length?count('wait'):6)+' · 직전 종가 임시 판단 '+temporary+'종목 · 가격 구간은 예약매수 참고 · 종목·수량·예산 직접 선택 · 실제 주문 아님.';
 }
 if(!cards)return;
 for(const card of cards.querySelectorAll('.fund[data-id]')){
  const r=rows[card.dataset.id]||{type:'wait',reason:'통합 판단 자료 확인 대기'},badge=card.querySelector('.status'),reason=card.querySelector('.eod-reason');
  if(badge){
   const type=r.prior?.type??r.type;
   badge.textContent=directionLabel(type);
   badge.classList.remove('state-buy','state-stop','state-wait');
   badge.classList.add('state-'+type);
   badge.dataset.reason=r.prior?.reason??r.reason;badge.dataset.basis=r.prior?'직전 확정 일봉 임시 판단 · 실제 주문 아님':'현재 확정 일봉 판단 · 실제 주문 아님';
  }
  const ma=card.querySelector('.fund-ma20');
  let graph=card.querySelector('.v17-kr-price-band');
  const html=r.band&&doc.defaultView?.ISA_US_SIGNAL?.priceBand?.(r.band);
  // In a read-only preview legacy MA markup may be absent even when the
  // independently audited shared history is complete. Do not depend on it.
  if(ma||typeof card.insertBefore==='function'){
   if(!graph){
    graph=doc.createElement('div');graph.className='v17-kr-price-band';
    if(ma)ma.after(graph);
    else{
     const anchor=card.querySelector('.kr-div-card-info')||reason;
     card.insertBefore(graph,anchor?.parentNode===card?anchor:null);
    }
   }
   if(html){
    graph.innerHTML=html;
    if(r.band.nonPrice){const note=doc.createElement('small');note.textContent=r.band.nonPrice+' · 가격 상한 없음';graph.append(note);}
   }else{
    graph.replaceChildren();
    const panel=doc.createElement('div');panel.className='us-card-ma20 v17-price-band';
    const heading=doc.createElement('div');heading.className='us-ma-heading';heading.textContent='가격별 판단 구간 · 확인 대기';
    const note=doc.createElement('div');note.className='sub';note.textContent=r.reason||'동일 거래일 공식 일봉·투자 기준 확인 대기';
    panel.append(heading,note);graph.append(panel);
   }
   if(ma){ma.hidden=true;ma.style.display='none';}
   const basisLine=card.querySelector('.v17-distinct-basis');
   if(basisLine){
    const original=basisLine.dataset.ieumOriginalBasis??basisLine.textContent;
    basisLine.dataset.ieumOriginalBasis=original;
    const date=r.band?.date;
    basisLine.textContent=html&&/^\d{8}$/.test(date||'')?original.replace(/매매 판단 일봉 .*/, '매매 판단 일봉 '+date.slice(0,4)+'-'+date.slice(4,6)+'-'+date.slice(6)):original;
   }
  }else if(graph)graph.remove();
  // Mirror the already calculated card direction in the domestic detail, never recalculate it.
  const detail=doc.getElementById('details')?.querySelector('[data-kr-detail-id="'+card.dataset.id+'"]');
  if(detail){
   const type=r.prior?.type??r.type,caption=directionLabel(type),heading=card.querySelector('.title')?.textContent||'국내 종목';
   detail.classList.remove('us-decision-buy','us-decision-stop','us-decision-wait');detail.classList.add('us-decision-'+type);
   const set=(sel,value)=>{const node=detail.querySelector(sel);if(node)node.textContent=value;};
   set('[data-kr-detail-title]',heading+' · 기술적 참고: '+caption);
   set('[data-kr-detail-kind]',r.prior?'종가 참고 · '+caption:caption);
   set('[data-kr-detail-reason]',r.prior?.reason??r.reason);
   set('[data-kr-detail-basis]',r.prior?r.prior.date+' 확정 일봉 기준 임시 판단 · 최신 확정 자료 수신 시 교체':snapshot?.expected?'필요 확정 종가 '+snapshot.expected:'확정 자료 확인 대기');
  }
  if(reason)reason.textContent=r.prior?'최신 확정 종가 대기 · '+(snapshot?.expected||'미확인'):r.reason;
  let prior=card.querySelector('.v17-prior-signal');
  if(r.dateMismatch){
   if(!prior){prior=doc.createElement('small');prior.className='v17-prior-signal';card.append(prior);}
   prior.textContent=r.reason;
  }else if(r.prior){
   if(!prior){prior=doc.createElement('small');prior.className='v17-prior-signal';card.append(prior);}
   prior.textContent=r.prior.date+(r.prior.historyOnly?' 저장 공식 일봉 기준 참고 판단 (최신 종가와 별개)':' 확정 종가 기준 임시 판단')+' · '+r.prior.reason+' · 최신 확정 자료 수신 시 교체';
  }else if(prior)prior.remove();
 }
}

if(typeof window!=='undefined'&&typeof document!=='undefined')mountUnified(document,window);
