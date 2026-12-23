// Read-only forecast over already available storage measurements. No metering calls, storage writes or deletion.
import {createCollectionNotice} from './long-term-collection-alert-candidate-v17.mjs';
import {planStorageRetention} from './long-term-storage-retention-candidate-v17.mjs';
const DAY=86400000;
const int=n=>Number.isSafeInteger(n)&&n>=0;
const scopeOK=s=>typeof s==='string'&&/^[A-Za-z0-9:_-]{1,80}$/.test(s);
const sampleOK=(s,scope,now)=>s?.verified===true&&s.scope===scope&&int(s.at)&&s.at<=now&&int(s.usedBytes)&&int(s.capacityBytes)&&s.capacityBytes>0;
const notice=(reason,forecast)=>createCollectionNotice({source:'STORAGE',reason,forecast});
const unknown=()=>({status:'unknown',alert:notice('storage_forecast_unknown'),automaticDeletion:false,automaticPaidRequest:false,collectionPause:false});
export function forecastStorage({scope,now,samples,nextBatchBytes=null,manifest=null,warningPercent=80,criticalPercent=90,horizonDays=7}={}){
 if(!scopeOK(scope)||!int(now)||!Array.isArray(samples)||!samples.length||samples.length>500||!samples.every(s=>sampleOK(s,scope,now))||!Number.isInteger(warningPercent)||warningPercent<1||!Number.isInteger(criticalPercent)||criticalPercent<=warningPercent||criticalPercent>100||!Number.isInteger(horizonDays)||horizonDays<1||horizonDays>30||nextBatchBytes!==null&&!int(nextBatchBytes))return unknown();
 const ordered=[...samples].sort((a,b)=>a.at-b.at),latest=ordered.at(-1);
 if(now-latest.at>2*DAY||ordered.some((s,i)=>i&&s.at===ordered[i-1].at))return unknown();
 // Only the latest continuous segment with unchanged capacity is comparable.
 const recent=[];
 for(let i=ordered.length-1;i>=0;i--){const s=ordered[i];if(latest.at-s.at>14*DAY||s.capacityBytes!==latest.capacityBytes)break;recent.unshift(s);}
 let dailyGrowthBytes=null;
 // Use the largest observed positive change across intervals of at least 24h (not a guarantee).
 for(let i=0;i<recent.length;i++)for(let j=i+1;j<recent.length;j++){
  const elapsed=recent[j].at-recent[i].at;if(elapsed<DAY)continue;
  const rate=Math.ceil(Math.max(0,recent[j].usedBytes-recent[i].usedBytes)*DAY/elapsed);
  if(int(rate))dailyGrowthBytes=Math.max(dailyGrowthBytes??0,rate);
 }
 const freeBytes=Math.max(0,latest.capacityBytes-latest.usedBytes);
 const usedPercent=Math.min(100,Math.floor(latest.usedBytes/latest.capacityBytes*100));
 const nextKnown=nextBatchBytes!==null;
 const batchFits=nextKnown?nextBatchBytes<=freeBytes:null;
 const afterBatchFree=nextKnown?Math.max(0,freeBytes-nextBatchBytes):null;
 const daysToFull=dailyGrowthBytes>0&&nextKnown?Math.floor(afterBatchFree/dailyGrowthBytes):null;
 const horizonIncoming=nextKnown&&dailyGrowthBytes!==null?nextBatchBytes+dailyGrowthBytes*horizonDays:null;
 const projectedBytes=int(horizonIncoming)&&int(latest.usedBytes+horizonIncoming)?latest.usedBytes+horizonIncoming:null;
 const critical=usedPercent>=criticalPercent||batchFits===false||daysToFull!==null&&daysToFull<=2;
 const warning=critical||usedPercent>=warningPercent||daysToFull!==null&&daysToFull<=horizonDays;
 const status=critical?'critical':warning?'warning':dailyGrowthBytes===null||!nextKnown?'insufficient_history':'normal';
 // The forecast scenario is NOT a measured incoming write size. Return only non-executable estimates.
 let estimatedCleanup=null;
 if(warning&&manifest?.scope===scope&&int(horizonIncoming)&&horizonIncoming>freeBytes){
  const p=planStorageRetention({cause:'storage_capacity',storage:{verified:true,usedBytes:latest.usedBytes,capacityBytes:latest.capacityBytes,incomingBytes:horizonIncoming},manifest,now});
  if(p.requiredBytes!==null)estimatedCleanup={requiredBytes:p.requiredBytes,reclaimableBytes:p.reclaimableBytes,estimatedSufficient:p.status==='cleanup_available'};
 }
 const forecast={usedPercent,freeBytes,daysToFull,horizonDays,measuredAt:latest.at};
 const reason=critical?'storage_forecast_critical':warning?'storage_forecast_warning':status==='insufficient_history'?'storage_forecast_unknown':null;
 return {status,scope,...forecast,dailyGrowthBytes,projectedBytes,nextBatchBytes,batchFits,estimatedCleanup,alert:reason?notice(reason,forecast):null,automaticDeletion:false,automaticPaidRequest:false,collectionPause:false};
}
