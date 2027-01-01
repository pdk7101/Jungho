// IEUM INVEST — 박정호 / AI assistance 이음. Synthetic allocation arithmetic only.
const caps={rowsRead:5000000,rowsWritten:100000,workerRequests:100000,storageBytes:5000000000};
const safe=n=>Number.isSafeInteger(n)&&n>=0;
export function reviewJournalAllocation({syntheticOnly=false,core,journal,safety,other}={}){
 const result=(status,reason)=>({status,reason,researchOnly:true,executionAuthorized:false,storageAuthorized:false});
 if(syntheticOnly!==true)return result('WAIT','RESEARCH_ONLY');
 for(const [dimension,limit] of Object.entries(caps)){
  const values=[core,journal,safety,other].map(x=>x?.[dimension]);
  if(!values.every(safe)||values[2]===0)return result('WAIT','ALLOCATION_UNKNOWN_'+dimension);
  let remaining=limit;
  for(const value of values){if(value>remaining)return result('WAIT','ALLOCATION_EXCEEDED_'+dimension);remaining-=value}
 }
 return result('ALLOCATION_ARITHMETIC_READY','ENFORCEMENT_NOT_VERIFIED');
}
