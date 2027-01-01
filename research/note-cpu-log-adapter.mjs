// IEUM INVEST — 박정호 / AI assistance 이음.
// Offline research only. Input logs are not independently authenticated.
import {assessActionCpu} from './note-cpu-action-evidence.mjs';
const routes=new Map([['/ieum-note-stage/provision','provision'],['/ieum-note-stage/save','save'],['/ieum-note-stage/list','list']]);
export function assessStageLogs(logs,{scriptVersion,minimumSamples=3}={}){
 const wait={status:'WAIT',details:[],researchOnly:true,verified:false,executionAuthorized:false,storageAuthorized:false};
 if(!Array.isArray(logs))return wait;
 const records=[];
 for(const log of logs){
  const w=log?.$workers,m=log?.$metadata,e=w?.event,r=e?.request;
  if(w?.scriptName!=='ieum-note-stage-20270101'||w?.eventType!=='fetch'||r?.method!=='POST'||!routes.has(r?.path)||m?.trigger!=='POST '+r.path||w?.scriptVersion?.id!==scriptVersion)return wait;
  records.push({action:routes.get(r.path),scriptVersion,source:'provider-observability',requestId:m.requestId,cpuTimeMs:w.cpuTimeMs,outcome:w.outcome,httpStatus:e.response?.status});
 }
 return assessActionCpu(records,{scriptVersion,minimumSamples});
}
