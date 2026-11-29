import {krHistorySessions} from './kr-calendar-v17.mjs';
import {analyzeKRHistory} from './kr-history-analysis-v17.mjs';
import {createKRCapEngine} from './kr-cap-engine-v17.mjs';
import {krLinkedClosePlan} from './kr-linked-close-plan-v17.mjs';
import {krScheduledClosePlan} from './kr-scheduled-close-plan-v17.mjs';
import {krCloseBudget} from './kr-close-budget-v17.mjs';
const codes={robot:'469070',space:'0131V0',sol:'0167B0',reit:'329200',sofr:'455030',tr:'278530'};
export function krUnifiedClosePlan({now=new Date(),calendar,history,quotes,basis,settings,settingsConfirmed=false,trQty}={}){
 const phase=krHistorySessions(now,calendar);
 const wait=reason=>({phase,rows:Object.fromEntries(Object.keys(codes).map(id=>[id,{type:'wait',qty:0,reason}]))});
 if(!phase.confirmed)return wait(phase.reason);
 if(!settingsConfirmed||!settings)return wait('투자 설정 동기화 확인 대기');
 const byId={},ready={},closes={};
 for(const [id,symbol] of Object.entries(codes)){
  const a=analyzeKRHistory({symbol,rows:history?.[symbol],expected:phase.expected,sessions:phase.sessions,calendarConfirmed:true});
  const q=quotes?.[symbol],b=basis?.[symbol];
  ready[id]=a.ok&&q?.symbol===symbol&&q.date===phase.expected&&q.close===a.close&&b&&Number.isFinite(b.qty)&&b.qty>=0&&(b.qty===0||Number.isFinite(b.avgKRW)&&b.avgKRW>0);
  byId[id]=a;if(ready[id])closes[id]=a.close;
 }
 const cap=createKRCapEngine({settings,byId,verified:id=>!!ready[id]});
 const input=id=>({bar:byId[id],cap:cap(id).value,basis:basis?.[codes[id]],graph:byId[id].graph,confirmed:!!ready[id]});
 const linked=krLinkedClosePlan({robot:input('robot'),space:input('space'),sol:input('sol'),reitReady:!!ready.reit});
 const scheduled=krScheduledClosePlan({nextSession:phase.nextSession,calendarConfirmed:true,sofr:{confirmed:!!ready.sofr,close:closes.sofr},tr:{confirmed:!!ready.tr,close:closes.tr},trBase:Number(settings.trBase),trQty});
 return {phase,analysis:byId,...krCloseBudget({...linked.rows,...scheduled},closes,settings.dailyBudget)};
}
