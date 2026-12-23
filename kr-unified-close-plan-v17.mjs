import {krHistorySessions} from './kr-calendar-v17.mjs';
import {analyzeKRHistory} from './kr-history-analysis-v17.mjs';
import {createKRCapEngine} from './kr-cap-engine-v17.mjs';
import {evaluateKRClose} from './kr-close-entry-v17.mjs';
import {krLinkedClosePlan} from './kr-linked-close-plan-v17.mjs';
import {krScheduledClosePlan} from './kr-scheduled-close-plan-v17.mjs';
import {krCloseBudget} from './kr-close-budget-v17.mjs';
const codes={robot:'469070',space:'0131V0',sol:'0167B0',reit:'329200',sofr:'455030',tr:'278530'};
export function krUnifiedClosePlan({now=new Date(),calendar,history,quotes,basis,settings,settingsConfirmed=false,trQty,signalOnly=false,historicalReference=false}={}){
 const phase=krHistorySessions(now,calendar);
 const wait=reason=>({phase,rows:Object.fromEntries(Object.keys(codes).map(id=>[id,signalOnly?{type:'wait',reason}:{type:'wait',qty:0,reason}]))});
 if(!phase.confirmed)return wait(phase.reason);
 if(!settingsConfirmed||!settings)return wait('투자 설정 동기화 확인 대기');
 const byId={},ready={},closes={};
 for(const [id,symbol] of Object.entries(codes)){
  const a=analyzeKRHistory({symbol,rows:history?.[symbol],expected:phase.expected,sessions:phase.sessions,calendarConfirmed:true});
  const q=quotes?.[symbol],b=basis?.[symbol];
  // Historical advisory may use a complete official stored OHLCV series
  // when an independently stored old quote has been superseded. This never
  // promotes a historical close into today's independently verified quote.
  const matching=q?.symbol===symbol&&q.date===phase.expected&&q.close===a.close;
  const superseded=historicalReference===true&&signalOnly===true&&q?.symbol===symbol&&/^\d{8}$/.test(q.date)&&q.date>phase.expected&&Number.isFinite(q.close)&&q.close>0;
  ready[id]=a.ok&&(matching||superseded)&&b&&Number.isFinite(b.qty)&&b.qty>=0&&(b.qty===0||Number.isFinite(b.avgKRW)&&b.avgKRW>0);
  byId[id]=a;if(ready[id])closes[id]=a.close;
 }
 const cap=createKRCapEngine({settings,byId,verified:id=>!!ready[id]});
 const input=id=>({bar:byId[id],cap:cap(id).value,basis:basis?.[codes[id]],graph:byId[id].graph,confirmed:!!ready[id]});
 const linked=krLinkedClosePlan({robot:input('robot'),space:input('space'),sol:input('sol'),reitReady:!!ready.reit});
 const scheduled=krScheduledClosePlan({nextSession:phase.nextSession,calendarConfirmed:true,sofr:{confirmed:!!ready.sofr,close:closes.sofr},tr:{confirmed:!!ready.tr,close:closes.tr},trBase:Number(settings.trBase),trQty});
 if(signalOnly){
  // Direction only: legacy quantity decisions are not exposed or used as budget constraints.
  const rows=Object.fromEntries(Object.entries({...linked.rows,...scheduled}).map(([id,r])=>[id,{type:r.type,reason:r.reason}]));
  if(rows.robot.type==='buy')rows.robot.reason='저가·상승 추세 조건 충족 · 다음 거래일 시초가 상한 재확인';
  if(rows.space.type==='buy')rows.space.reason='저가·상승 추세 조건 충족 · 다음 거래일 시초가 상한 재확인';
  // Independent SOL advisory; keep the historical pair model only for REIT allocation.
  const sol=evaluateKRClose(input('sol'));
  rows.sol={type:sol.type,reason:sol.type==='buy'?'독립 매수 조건 충족 · 다음 거래일 시초가 상한 재확인':sol.reason};
  if(rows.reit.type==='buy')rows.reit.reason='기존 연동 적립 조건 충족';
  else rows.reit.reason='리츠 종가 또는 연동 조건 확인 대기';
  if(rows.sofr.type==='buy')rows.sofr.reason='월요일 정기적립 조건 충족';
  if(ready.tr){
   const base=Number(settings.trBase),target=Number.isFinite(base)&&base>0?Math.floor(base*.95/5)*5:null;
   rows.tr={type:target>0&&closes.tr<=target?'buy':'wait',reason:target>0?(closes.tr<=target?'독립 매수 · 감시가격 도달 · 다음 거래일 가격 재확인':'감시가격 미도달 · 감시 유지'):'감시 기준 확인 대기',target:target>0?target:null};
  }
  return {phase,analysis:byId,rows,signalOnly:true};
 }
 return {phase,analysis:byId,...krCloseBudget({...linked.rows,...scheduled},closes,settings.dailyBudget)};
}
