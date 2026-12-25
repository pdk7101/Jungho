import {priorityHistoryPlan} from './priority-history-plan.mjs';
import {planHistory} from './history-planner.mjs';
import {storageRetention} from './storage-retention.mjs';
// Independent quota groups, shared storage. Research plan only.
export function providerHistoryGate(input={}){
 const wait=reason=>({status:'WAIT',reason,providers:[],plan:[],requests:0,execute:false,orders:[],delete:[]});
 if(!input||input.routingVerified!==true||!Array.isArray(input.groups)||!input.groups.length)return wait('ROUTING');
 const storageInput={quota:input.storageQuota,now:input.now,inventory:input.inventory};
 const initial=storageRetention({...storageInput,projectedBytes:0});
 if(!initial.allowStaging)return wait('STORAGE_'+initial.status);
 const ids=new Set(),targets=new Set(),groups=[];
 for(const g of input.groups){
 if(!g||typeof g.id!=='string'||!g.id||ids.has(g.id)||!Array.isArray(g.instruments)||g.estimateVerified!==true||!Number.isSafeInteger(g.bytesPerRequest)||g.bytesPerRequest<=0)return wait('GROUP');
 ids.add(g.id);
 for(const i of g.instruments){if(!i||!['KR','US'].includes(i.market)||typeof i.symbol!=='string')return wait('INSTRUMENT');const key=i.market+':'+i.symbol;if(targets.has(key))return wait('DUPLICATE_ROUTE');targets.add(key);}
 const planner=input.priorityMode===true?priorityHistoryPlan:planHistory;
 const result=planner({instruments:g.instruments,now:input.now,quota:{...g.quota,storageSafe:true}});
 groups.push({id:g.id,result,bytes:g.bytesPerRequest,selected:0});
 }
 let remaining=initial.remainingBytes;const plan=[];
 // Alternate between independent groups; never spend unverified or shared quota twice.
 const levels=input.priorityMode===true?['LATEST_CLOSE','RECENT_20','LONG_HISTORY']:[null];
 for(const level of levels){
 const queues=groups.map(g=>({g,entries:g.result.plan.filter(p=>level===null||p.priority===level)}));
 let skipped=false;
 for(let n=0;n<Math.max(...queues.map(q=>q.entries.length));n++){
 for(const {g,entries} of queues){const p=entries[n];if(!p)continue;if(g.bytes<=remaining){remaining-=g.bytes;g.selected++;plan.push({...p,provider:g.id});}else skipped=true;}
 }
 if(skipped&&input.priorityMode===true)break;
 }
 const projectedBytes=initial.remainingBytes-remaining;
 const storage=storageRetention({...storageInput,projectedBytes});
 if(!storage.allowStaging)return wait('STORAGE_'+storage.status);
 const providers=groups.map(g=>({id:g.id,status:g.result.status,reason:g.result.reason,items:g.result.items,planned:g.selected,available:g.result.plan.length}));
 return {status:plan.length?'REVIEW':groups.every(g=>g.result.status==='NO_MISSING')?'NO_MISSING':'WAIT',reason:'PLAN_ONLY',providers,plan,requests:plan.length,projectedBytes,storage,execute:false,orders:[],delete:[]};
}
