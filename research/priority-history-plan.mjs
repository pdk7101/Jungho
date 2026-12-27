import {historyReadiness} from './history-readiness.mjs';
import {historyBudget} from './history-budget.mjs';
// Research only. Prioritize missing confirmed closes across all verified instruments.
export function priorityHistoryPlan(input={}){
 const wait=reason=>({status:'WAIT',reason,items:[],plan:[],requests:0,execute:false,orders:[],delete:[]});
 if(!input||!Array.isArray(input.instruments))return wait('INPUT');
 const seen=new Set(),items=[],queues=[[],[],[]];
 for(const i of input.instruments){
 if(!i||!['KR','US'].includes(i.market)||typeof i.symbol!=='string'||!/^[A-Z0-9.\-]{1,15}$/.test(i.symbol))return wait('INSTRUMENT');
 const key=i.market+':'+i.symbol;if(seen.has(key))return wait('DUPLICATE_INSTRUMENT');seen.add(key);
 const r=i.calendarVerified===true&&i.sourceVerified===true?historyReadiness(i):{status:'WAIT',reason:'EVIDENCE_UNVERIFIED',missing:null};
 items.push({market:i.market,symbol:i.symbol,status:r.status,reason:r.reason,missingCount:r.missing?.length??null});
 if(r.reason!=='MISSING_SESSIONS')continue;
 const recent=new Set(i.verifiedSessions.slice(-20));
 const parts=[[],[],[]];
 for(const date of [...r.missing].sort().reverse())parts[date===i.expected?0:recent.has(date)?1:2].push(date);
 for(let p=0;p<3;p++)if(parts[p].length)queues[p].push({market:i.market,symbol:i.symbol,calendarVerified:true,missing:parts[p]});
 }
 const inventory=[],priority=new Map();
 for(let p=0;p<3;p++)for(let n=0;n<252;n++)for(const i of queues[p])if(i.missing[n]){
 const date=i.missing[n];inventory.push({...i,missing:[date]});priority.set(i.market+':'+i.symbol+':'+date,['LATEST_CLOSE','RECENT_20','LONG_HISTORY'][p]);
 }
 const result=historyBudget({quota:input.quota,now:input.now,inventory});
 const plan=result.plan.map(x=>({...x,priority:priority.get(x.market+':'+x.symbol+':'+x.date)}));
 return {...result,status:result.status==='NO_MISSING'&&items.some(i=>i.status==='WAIT')?'WAIT':result.status,items,plan,execute:false,orders:[],delete:[]};
}
