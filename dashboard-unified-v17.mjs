import {resolveKRCalendar,confirmKRCloseDate} from './kr-calendar-v17.mjs';
// Combined reference view, independently calculated from confirmed per-position records.
// Never adds to old account totals, writes storage, or creates orders.
import {aliases} from './legacy-registry-preview.mjs';
import {instrument,holdingId} from './instrument-registry.mjs';
import {confirmedLegacy,consolidated,loadPublishedReference,mergeReferenceDaily} from './registry-consolidated-v17.mjs';
import {sharedRegistryRead,watchClient} from './registry-cloud-client-v17.mjs';
import {positionClient} from './registry-position-client-v17.mjs';
import {confirmedPayouts,unifiedPayouts} from './payout-unified-v17.mjs';
import {krUnifiedClosePlan} from './kr-unified-close-plan-v17.mjs';
import {krDecision} from './kr-decision-v17.mjs';
const TARGET='https://jungho-v17.pdk7101.workers.dev';
const basisKeys=['isa-rules','isa-unattended-order-plan-v1','isa-private-positions-v1','isa-private-toss-domestic-holdings-v1','isa-us-holdings-v1'];
const names={'kiwoom-isa':'키움 ISA','toss-kr':'토스 국내','toss-us':'토스 미국',all:'전체'};
const krIds={tsofr:'sofr',treit:'reit',ttr:'tr',tspace:'space',trobot:'robot'};
const positive=n=>typeof n==='number'&&Number.isFinite(n)&&n>0;
const day=(now)=>{const x=Object.fromEntries(new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Seoul',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date(now)).map(p=>[p.type,p.value]));return x.year+x.month+x.day;};
export {confirmedLegacy};
export function confirmedKRSettings(storage){
 try{
  const c=JSON.parse(storage.getItem('isa-portfolio-sync-config-v1')),b=JSON.parse(storage.getItem('isa-portfolio-sync-base-v1'));
  const url='https://jungho-portfolio-sync.pdk7101.workers.dev/sync',keys=['isa-rules','isa-unattended-order-plan-v1'];
  if(c?.url!==url||b?.url!==url||!Number.isSafeInteger(b.revision)||b.revision<1||!keys.every(k=>typeof b.data?.[k]==='string'&&storage.getItem(k)===b.data[k]))return null;
  const settings=JSON.parse(b.data[keys[0]]),plan=JSON.parse(b.data[keys[1]]);
  const pos=v=>(typeof v==='number'||typeof v==='string'&&v.trim()!=='')&&Number.isFinite(Number(v))&&Number(v)>0;
  if(!['ma','manual','both'].includes(settings?.capMode)||!['robotCap','spaceCap','solCap','trBase'].every(k=>pos(settings[k]))||!Object.hasOwn(settings,'dailyBudget')||!(settings.dailyBudget===''||pos(settings.dailyBudget))||!pos(plan?.trQty)||!Number.isSafeInteger(Number(plan.trQty)))return null;
  if(!['robotDaily','spaceDaily','solDaily','reitDaily','sofrWeekly'].every(k=>Number(plan[k])===1)||plan.solMode!=='standby')return null;
  return {revision:b.revision,settings,trQty:Number(plan.trQty)};
 }catch(_){return null;}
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
export function mountUnified(doc,win){
 const $=id=>doc.getElementById(id),root=$('v17-unified-rows');if(!root)return;
 let busy=false,position=null,model=null,records=null,reference=null,daily=null,live=null,common=null,dynamic=null,history=null,registryConfirmed=false,positionConfirmed=false,epoch=0,lastLoad=0;
 const status=$('v17-unified-status'),form=$('v17-unified-auth'),input=$('v17-unified-token'),refresh=$('v17-unified-refresh');
 const render=()=>{
  root.replaceChildren();
  const payout=$('v17-unified-payout');
  const legacyPayout=confirmedPayouts(win.localStorage,win.ISA_ACCOUNT_SUMMARY?.getDividends?.());
  const payment=unifiedPayouts(model,{legacy:legacyPayout,records:records||{},registryConfirmed,positionConfirmed});
  if(payout){payout.textContent=payment.recorded===null?'기존·신규 배당 자동 대조 대기':(payment.complete?'통합 누적 세후 배당·분배금 ':'중복 제외 기록된 세후 배당·분배금 ')+won(payment.recorded)+(payment.overlap>0?' · 중복 범위 확인 대기 '+won(payment.overlap):'')+(payment.unknown>0?' · 신규 미입력 '+payment.unknown+'건':'')+(payment.complete?'':' · 일부 기록 확인 필요');}
  if(!model)return;
  const result=unifiedReference(model,{legacy:confirmedLegacy(win.localStorage),records,registryConfirmed,positionConfirmed,inputs:{kr:mergeKR(commonKR(common||win.ISA_SHARED_QUOTES?.valuationData?.()),dynamic),live,daily:mergeReferenceDaily(reference?.daily,daily),fx:reference?.fx}});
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
   line.textContent=(i?.symbol||row.id)+' · '+(Number.isFinite(row.qty)&&positive(q?.usd)&&positive(q?.fxRate)?row.qty+'주 × 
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
  const kr=mergeKR(commonKR(common),dynamic),calendar=resolveKRCalendar(new Date(),null),expectedKR=calendar.expected,legacyKR=confirmedLegacy(win.localStorage);
  const isaIds={'469070':'robot','0131V0':'space','0167B0':'sol','329200':'reit','455030':'sofr','278530':'tr'};
  const isaBasis={},isaQuotes={};
  for(const h of Object.values(model.state.holdings)){
   const i=model.state.catalog[h.instrumentId];
   if(h.archived||h.account!=='kiwoom-isa'||i?.market!=='KR'||!isaIds[i.symbol])continue;
   isaBasis[i.symbol]=legacyKR?.basis?.[h.id];
   isaQuotes[i.symbol]=kr.byId[i.id];
  }
  // Calendar remains unverified; synchronized settings must match the saved revision.
  const configKR=confirmedKRSettings(win.localStorage);
  const fundingLine=doc.createElement('p');fundingLine.className='sub';
  const fundingLimit=confirmedMonthlyLimit(win.localStorage,legacyKR?.revision);
  fundingLine.textContent='월 신규 투자예산 '+(fundingLimit===null?'설정 동기화 확인 대기':won(fundingLimit))+' · 실제 입금액 미확인 · 잔여 예산 산정 보류 · 분배금 및 계좌 이동 별도';
  root.append(fundingLine);
  const historyPanel=doc.createElement('section');
  historyPanel.setAttribute('aria-label','국내 일봉 수집 상태');
  const historyTitle=doc.createElement('h3');historyTitle.textContent='국내 일봉 수집 상태';historyPanel.append(historyTitle);
  for(const part of krHistoryStatus(history).split(' · ').flatMap(p=>p.split(' / '))){
   const line=doc.createElement('p');line.className='sub';line.textContent=part;historyPanel.append(line);
  }
  root.append(historyPanel);
  const isaPlan=krUnifiedClosePlan({calendar:null,history:history?.schema==='kr-history-cache-v17'&&history.cachedOnly===true?history.bySymbol:null,quotes:isaQuotes,basis:isaBasis,settings:configKR?.settings,trQty:configKR?.trQty,settingsConfirmed:!!configKR&&!!legacyKR&&configKR.revision===legacyKR.revision&&registryConfirmed&&!result.ambiguous});
  for(const h of Object.values(model.state.holdings)){
   const i=model.state.catalog[h.instrumentId];if(h.archived||i?.market!=='KR')continue;
   const q=kr.byId[i.id],v=krDecision({account:h.account,symbol:i.symbol,quote:q,basis:legacyKR?.basis?.[h.id]??(positionConfirmed?records?.[h.id]:null),expected:expectedKR,confirmed:confirmKRCloseDate(calendar,q,i.symbol)&&registryConfirmed&&!result.ambiguous&&(!!legacyKR?.basis?.[h.id]||positionConfirmed&&!!records?.[h.id]),calendarConfirmed:calendar.confirmed});
   const planRow=h.account==='kiwoom-isa'?isaPlan.rows[isaIds[i.symbol]]:null;
   const advice=planRow?{label:planRow.type==='buy'?'매수 검토':planRow.type==='stop'?'중지':'보류',reason:planRow.reason+(planRow.qty>0?' · '+planRow.qty+'주':'')}:v;
   const line=doc.createElement('p');line.className='sub';line.textContent=names[h.account]+' · '+(i.name||i.symbol)+' · '+advice.label+' · '+advice.reason+' · 확정 종가 '+(q?.date||'미확인')+' · 실제 주문 아님';root.append(line);
  }
  for(const h of Object.values(model.state.holdings)){
   const i=model.state.catalog[h.instrumentId];if(h.archived||h.account!=='toss-us'||i?.market!=='US')continue;
   const symbol=i.symbol,id=symbol.toLowerCase(),q=daily?.bySymbol?.[symbol],engine=win.ISA_US_SIGNAL,session=engine?.session?.(),fx=reference?.fx;
   let label='보류',reason='최신 분할·병합 보정 일봉 또는 투자 기준 확인 대기';
   if(symbol==='CONY'){label='중지';reason='기존 자동매수 중단 유지';}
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
  if(busy||doc.hidden)return;busy=true;lastLoad=Date.now();const start=epoch;refresh.disabled=true;registryConfirmed=false;positionConfirmed=false;render();
  try{
   const reader=sharedRegistryRead(win.localStorage);if(!reader)throw Error('sync_required');
   const client=watchClient({url:TARGET,sharedRead:reader});
   const next=await client.load();if(start!==epoch)throw Error('changed');model=next;
   const results=await Promise.allSettled([loadPublishedReference(),client.quotes(),client.daily(),model.added.length? (position||positionClient({url:TARGET,sharedRead:reader})).load(model):Promise.resolve({}),reader('/valuation'),reader('/kr-dynamic'),reader('/kr-history')]);
   if(start!==epoch)throw Error('changed');registryConfirmed=true;
   reference=results[0].status==='fulfilled'?results[0].value:null;live=results[1].status==='fulfilled'?results[1].value:null;daily=results[2].status==='fulfilled'?results[2].value:null;
   common=results[4]?.status==='fulfilled'?results[4].value:null;
   dynamic=results[5]?.status==='fulfilled'?results[5].value:null;
   records=results[3].status==='fulfilled'&&results[3].value!==null?Object.fromEntries(Object.entries(results[3].value).map(([id,r])=>[id,r.data])):{};
   positionConfirmed=model.added.length===0||results[3].status==='fulfilled'&&results[3].value!==null;
   $('v17-unified-auth-settings').hidden=positionConfirmed;
   status.textContent=positionConfirmed?'서버 등록 및 신규 투자기록 확인 · 참고 평가':'신규 투자기록 조회 암호 필요 또는 조회 실패 · 합계 미확인';
   history=results[6]?.status==='fulfilled'?results[6].value:null;
   status.textContent+=' · 국내 일봉 상세 상태는 아래 참조';
  }catch(_){registryConfirmed=false;positionConfirmed=false;status.textContent='동기화 또는 v17 조회 연결 확인 필요 · 기존 투자현황 유지';}
  finally{busy=false;refresh.disabled=false;render();}
 }
 form.addEventListener('submit',e=>{e.preventDefault();if(busy)return;const token=input.value;input.value='';try{position=positionClient({url:TARGET,token});load();}catch(_){status.textContent='투자기록 전용 암호 확인 필요';}});
 refresh.addEventListener('click',load);
 win.addEventListener('storage',e=>{if(e.oldValue===e.newValue&&e.key!==null)return;if(e.key===null||basisKeys.includes(e.key)||['isa-portfolio-sync-config-v1','isa-portfolio-sync-base-v1'].includes(e.key)){epoch++;registryConfirmed=false;positionConfirmed=false;records=null;render();status.textContent='기존 기록 변경 감지 · 자동 재조회 대기';}});
 win.addEventListener('isa-personal-us-quote-refreshed',()=>{live=win.ISA_PERSONAL_US?.scheduledSnapshot?.()||null;render();if(!model&&!busy&&Date.now()-lastLoad>60000&&confirmedLegacy(win.localStorage))load();});
 // Read cached records only, at most once per five minutes while visible.
 const auto=()=>{render();if(!doc.hidden&&!busy&&Date.now()-lastLoad>=300000&&confirmedLegacy(win.localStorage))load();};
 win.addEventListener('isa-us-valuation-refreshed',render);doc.addEventListener('isa-kr-dividends-updated',render);
 win.setInterval(auto,60000);win.addEventListener('pageshow',auto);doc.addEventListener('visibilitychange',auto);win.addEventListener('online',auto);
 if(confirmedLegacy(win.localStorage))load();
}
if(typeof window!=='undefined'&&typeof document!=='undefined')mountUnified(document,window);

export function krHistoryStatus(history){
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
  const b=JSON.parse(storage.getItem('isa-portfolio-sync-base-v1')),c=JSON.parse(storage.getItem('isa-portfolio-sync-config-v1')),k='isa-unattended-order-plan-v1',url='https://jungho-portfolio-sync.pdk7101.workers.dev/sync';
  if(c?.url!==url||b?.url!==url||!Number.isSafeInteger(revision)||revision<1||b.revision!==revision||typeof b.data?.[k]!=='string'||storage.getItem(k)!==b.data[k])return null;
  const n=JSON.parse(b.data[k]).monthlyMax;
  return Number.isSafeInteger(n)&&n>0?n:null;
 }catch(_){return null;}
}

export function verifiedUSSplit(q){return q?.source==='Alpaca SIP split daily'&&q.valuationSource==='Alpaca SIP raw daily'&&q.status==='ready'&&q.analysisVersion===3;}
+q.usd+' × '+q.fxRate+'원 = '+won(row.value)+' · '+(q.source||'출처 미확인')+' · 가격일 '+q.date+' · 환율일 '+q.fxDate:'산출 근거 미확인');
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
  const kr=mergeKR(commonKR(common),dynamic),calendar=resolveKRCalendar(new Date(),null),expectedKR=calendar.expected,legacyKR=confirmedLegacy(win.localStorage);
  const isaIds={'469070':'robot','0131V0':'space','0167B0':'sol','329200':'reit','455030':'sofr','278530':'tr'};
  const isaBasis={},isaQuotes={};
  for(const h of Object.values(model.state.holdings)){
   const i=model.state.catalog[h.instrumentId];
   if(h.archived||h.account!=='kiwoom-isa'||i?.market!=='KR'||!isaIds[i.symbol])continue;
   isaBasis[i.symbol]=legacyKR?.basis?.[h.id];
   isaQuotes[i.symbol]=kr.byId[i.id];
  }
  // Calendar remains unverified; synchronized settings must match the saved revision.
  const configKR=confirmedKRSettings(win.localStorage);
  const fundingLine=doc.createElement('p');fundingLine.className='sub';
  const fundingLimit=confirmedMonthlyLimit(win.localStorage,legacyKR?.revision);
  fundingLine.textContent='월 신규 투자예산 '+(fundingLimit===null?'설정 동기화 확인 대기':won(fundingLimit))+' · 실제 입금액 미확인 · 잔여 예산 산정 보류 · 분배금 및 계좌 이동 별도';
  root.append(fundingLine);
  const historyPanel=doc.createElement('section');
  historyPanel.setAttribute('aria-label','국내 일봉 수집 상태');
  const historyTitle=doc.createElement('h3');historyTitle.textContent='국내 일봉 수집 상태';historyPanel.append(historyTitle);
  for(const part of krHistoryStatus(history).split(' · ').flatMap(p=>p.split(' / '))){
   const line=doc.createElement('p');line.className='sub';line.textContent=part;historyPanel.append(line);
  }
  root.append(historyPanel);
  const isaPlan=krUnifiedClosePlan({calendar:null,history:history?.schema==='kr-history-cache-v17'&&history.cachedOnly===true?history.bySymbol:null,quotes:isaQuotes,basis:isaBasis,settings:configKR?.settings,trQty:configKR?.trQty,settingsConfirmed:!!configKR&&!!legacyKR&&configKR.revision===legacyKR.revision&&registryConfirmed&&!result.ambiguous});
  for(const h of Object.values(model.state.holdings)){
   const i=model.state.catalog[h.instrumentId];if(h.archived||i?.market!=='KR')continue;
   const q=kr.byId[i.id],v=krDecision({account:h.account,symbol:i.symbol,quote:q,basis:legacyKR?.basis?.[h.id]??(positionConfirmed?records?.[h.id]:null),expected:expectedKR,confirmed:confirmKRCloseDate(calendar,q,i.symbol)&&registryConfirmed&&!result.ambiguous&&(!!legacyKR?.basis?.[h.id]||positionConfirmed&&!!records?.[h.id]),calendarConfirmed:calendar.confirmed});
   const planRow=h.account==='kiwoom-isa'?isaPlan.rows[isaIds[i.symbol]]:null;
   const advice=planRow?{label:planRow.type==='buy'?'매수 검토':planRow.type==='stop'?'중지':'보류',reason:planRow.reason+(planRow.qty>0?' · '+planRow.qty+'주':'')}:v;
   const line=doc.createElement('p');line.className='sub';line.textContent=names[h.account]+' · '+(i.name||i.symbol)+' · '+advice.label+' · '+advice.reason+' · 확정 종가 '+(q?.date||'미확인')+' · 실제 주문 아님';root.append(line);
  }
  for(const h of Object.values(model.state.holdings)){
   const i=model.state.catalog[h.instrumentId];if(h.archived||h.account!=='toss-us'||i?.market!=='US')continue;
   const symbol=i.symbol,id=symbol.toLowerCase(),q=daily?.bySymbol?.[symbol],engine=win.ISA_US_SIGNAL,session=engine?.session?.(),fx=reference?.fx;
   let label='보류',reason='최신 분할·병합 보정 일봉 또는 투자 기준 확인 대기';
   if(symbol==='CONY'){label='중지';reason='기존 자동매수 중단 유지';}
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
  if(busy||doc.hidden)return;busy=true;lastLoad=Date.now();const start=epoch;refresh.disabled=true;registryConfirmed=false;positionConfirmed=false;render();
  try{
   const reader=sharedRegistryRead(win.localStorage);if(!reader)throw Error('sync_required');
   const client=watchClient({url:TARGET,sharedRead:reader});
   const next=await client.load();if(start!==epoch)throw Error('changed');model=next;
   const results=await Promise.allSettled([loadPublishedReference(),client.quotes(),client.daily(),model.added.length? (position||positionClient({url:TARGET,sharedRead:reader})).load(model):Promise.resolve({}),reader('/valuation'),reader('/kr-dynamic'),reader('/kr-history')]);
   if(start!==epoch)throw Error('changed');registryConfirmed=true;
   reference=results[0].status==='fulfilled'?results[0].value:null;live=results[1].status==='fulfilled'?results[1].value:null;daily=results[2].status==='fulfilled'?results[2].value:null;
   common=results[4]?.status==='fulfilled'?results[4].value:null;
   dynamic=results[5]?.status==='fulfilled'?results[5].value:null;
   records=results[3].status==='fulfilled'&&results[3].value!==null?Object.fromEntries(Object.entries(results[3].value).map(([id,r])=>[id,r.data])):{};
   positionConfirmed=model.added.length===0||results[3].status==='fulfilled'&&results[3].value!==null;
   $('v17-unified-auth-settings').hidden=positionConfirmed;
   status.textContent=positionConfirmed?'서버 등록 및 신규 투자기록 확인 · 참고 평가':'신규 투자기록 조회 암호 필요 또는 조회 실패 · 합계 미확인';
   history=results[6]?.status==='fulfilled'?results[6].value:null;
   status.textContent+=' · 국내 일봉 상세 상태는 아래 참조';
  }catch(_){registryConfirmed=false;positionConfirmed=false;status.textContent='동기화 또는 v17 조회 연결 확인 필요 · 기존 투자현황 유지';}
  finally{busy=false;refresh.disabled=false;render();}
 }
 form.addEventListener('submit',e=>{e.preventDefault();if(busy)return;const token=input.value;input.value='';try{position=positionClient({url:TARGET,token});load();}catch(_){status.textContent='투자기록 전용 암호 확인 필요';}});
 refresh.addEventListener('click',load);
 win.addEventListener('storage',e=>{if(e.oldValue===e.newValue&&e.key!==null)return;if(e.key===null||basisKeys.includes(e.key)||['isa-portfolio-sync-config-v1','isa-portfolio-sync-base-v1'].includes(e.key)){epoch++;registryConfirmed=false;positionConfirmed=false;records=null;render();status.textContent='기존 기록 변경 감지 · 자동 재조회 대기';}});
 win.addEventListener('isa-personal-us-quote-refreshed',()=>{live=win.ISA_PERSONAL_US?.scheduledSnapshot?.()||null;render();if(!model&&!busy&&Date.now()-lastLoad>60000&&confirmedLegacy(win.localStorage))load();});
 // Read cached records only, at most once per five minutes while visible.
 const auto=()=>{render();if(!doc.hidden&&!busy&&Date.now()-lastLoad>=300000&&confirmedLegacy(win.localStorage))load();};
 win.addEventListener('isa-us-valuation-refreshed',render);doc.addEventListener('isa-kr-dividends-updated',render);
 win.setInterval(auto,60000);win.addEventListener('pageshow',auto);doc.addEventListener('visibilitychange',auto);win.addEventListener('online',auto);
 if(confirmedLegacy(win.localStorage))load();
}
if(typeof window!=='undefined'&&typeof document!=='undefined')mountUnified(document,window);

export function krHistoryStatus(history){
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
  const b=JSON.parse(storage.getItem('isa-portfolio-sync-base-v1')),c=JSON.parse(storage.getItem('isa-portfolio-sync-config-v1')),k='isa-unattended-order-plan-v1',url='https://jungho-portfolio-sync.pdk7101.workers.dev/sync';
  if(c?.url!==url||b?.url!==url||!Number.isSafeInteger(revision)||revision<1||b.revision!==revision||typeof b.data?.[k]!=='string'||storage.getItem(k)!==b.data[k])return null;
  const n=JSON.parse(b.data[k]).monthlyMax;
  return Number.isSafeInteger(n)&&n>0?n:null;
 }catch(_){return null;}
}

export function verifiedUSSplit(q){return q?.source==='Alpaca SIP split daily'&&q.valuationSource==='Alpaca SIP raw daily'&&q.status==='ready'&&q.analysisVersion===3;}
