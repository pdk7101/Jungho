import {registryHistoryPlan} from './registry-history-bridge.mjs';
import {storageRetention} from './storage-retention.mjs';
// Planning only: no provider requests, writes, deletions or orders.
export function collectionGate(input={}){
 const wait=(reason,storage=null)=>({status:'WAIT',reason,storage,items:[],plan:[],requests:0,execute:false,delete:[],orders:[]});
 if(!input||input.estimateVerified!==true||!Number.isSafeInteger(input.bytesPerRequest)||input.bytesPerRequest<=0)return wait('ESTIMATE_UNVERIFIED');
 const storageInput={quota:input.storageQuota,now:input.now,inventory:input.inventory};
 const initial=storageRetention({...storageInput,projectedBytes:0});
 if(!initial.allowStaging)return wait('STORAGE_'+initial.status,initial);
 const capacity=Math.floor(initial.remainingBytes/input.bytesPerRequest);
 if(capacity<1)return wait('STORAGE_CAPACITY',initial);
 const quota=input.requestQuota;
 if(!quota||!Number.isSafeInteger(quota.maxBatch)||quota.maxBatch<=0)return wait('REQUEST_QUOTA');
 const result=registryHistoryPlan({model:input.model,registryConfirmed:input.registryConfirmed,positionConfirmed:input.positionConfirmed,evidence:input.evidence,now:input.now,quota:{...quota,maxBatch:Math.min(quota.maxBatch,capacity),storageSafe:true}});
 const projectedBytes=result.requests*input.bytesPerRequest;
 if(!Number.isSafeInteger(projectedBytes))return wait('ESTIMATE_OVERFLOW',initial);
 const storage=storageRetention({...storageInput,projectedBytes});
 if(!storage.allowStaging)return wait('STORAGE_'+storage.status,storage);
 return {...result,storage,projectedBytes,execute:false,delete:[],orders:[]};
}
