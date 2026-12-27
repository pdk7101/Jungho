import {historyReadiness} from './history-readiness.mjs';
import {historyBudget} from './history-budget.mjs';
// Research only. Calendar provenance and quota evidence must be verified upstream.
export function planHistory(input={}){
 const blocked=reason=>({status:'WAIT',reason,items:[],plan:[],requests:0,orders:[],delete:[]});
 if(!input||!Array.isArray(input.instruments))return blocked('INPUT');
 const items=[],inventory=[],seen=new Set();
 for(const i of input.instruments){
  if(!i||!['KR','US'].includes(i.market)||typeof i.symbol!=='string'||!/^[A-Z0-9.\-]{1,15}$/.test(i.symbol))return blocked('INSTRUMENT');
  const key=i.market+':'+i.symbol;if(seen.has(key))return blocked('DUPLICATE_INSTRUMENT');seen.add(key);
  const result=i.calendarVerified===true?historyReadiness(i):{status:'WAIT',reason:'CALENDAR_UNVERIFIED',count:0,missing:null};
  items.push({market:i.market,symbol:i.symbol,status:result.status,reason:result.reason,count:result.count,missingCount:result.missing?.length??null});
  if(result.reason==='MISSING_SESSIONS')inventory.push({market:i.market,symbol:i.symbol,calendarVerified:true,missing:result.missing});
 }
 // Round robin by newest missing date within each symbol; no allocation to invalid inputs.
 const ordered=inventory.map(i=>({...i,missing:[...i.missing].sort().reverse()}));
 const fair=[];for(let n=0;n<252;n++)for(const i of ordered)if(i.missing[n])fair.push({...i,missing:[i.missing[n]]});
 const budget=historyBudget({quota:input.quota,now:input.now,inventory:fair});
 return {...budget,items,status:budget.status==='NO_MISSING'&&items.some(i=>i.status==='WAIT')?'WAIT':budget.status,orders:[],delete:[]};
}
