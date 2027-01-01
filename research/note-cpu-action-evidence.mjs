// IEUM INVEST — 박정호 / AI assistance 이음.
// Research-only assessment; never grants execution or storage authorization.
const actions=['provision','save','list'];
export function assessActionCpu(records,{scriptVersion,minimumSamples=3,provisionSamples=1}={}){
 const result=(status,details=[])=>({status,details,researchOnly:true,verified:false,executionAuthorized:false,storageAuthorized:false});
 if(!Array.isArray(records)||typeof scriptVersion!=='string'||!scriptVersion.trim()||!Number.isSafeInteger(minimumSamples)||minimumSamples<3||provisionSamples!==1)return result('WAIT');
 const ids=new Set();
 for(const r of records){
  if(!r||!actions.includes(r.action)||r.scriptVersion!==scriptVersion||r.source!=='provider-observability'||typeof r.requestId!=='string'||!r.requestId.trim()||ids.has(r.requestId)||!Number.isFinite(r.cpuTimeMs)||r.cpuTimeMs<0||r.outcome!=='ok'||r.httpStatus!==200)return result('WAIT');
  ids.add(r.requestId);
 }
 const details=actions.map(action=>{const samples=records.filter(r=>r.action===action);return {action,samples:samples.length,maxCpuMs:samples.length?Math.max(...samples.map(r=>r.cpuTimeMs)):null}});
 if(details.some(d=>d.maxCpuMs!==null&&d.maxCpuMs>10))return result('CPU_LIMIT_EXCEEDED',details);
 if(details.some(d=>d.samples<(d.action==='provision'?provisionSamples:minimumSamples)))return result('WAIT',details);
 return result('CPU_SAMPLES_WITHIN_LIMIT',details);
}
