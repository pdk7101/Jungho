// IEUM INVEST — 박정호; AI assistance 이음. Offline advisory only.
export function classifyQueueReview(review,requests){
 const locked={dispatchAuthorized:false,storageAuthorized:false,providerCalls:0,retryAuthorized:false,deleteStored:false};
 const wait=()=>({...locked,status:'WAIT',items:[]});
 if(review?.status!=='QUEUE_REVIEW_READY'||!Array.isArray(review.decisions)||!Array.isArray(requests)||requests.length!==review.decisions.length||requests.length>25200)return wait();
 const map=new Map(requests.map(r=>[r?.id,r]));
 if(map.size!==requests.length)return wait();
 const items=[],seen=new Set();
 for(const d of review.decisions){
  const r=map.get(d?.id);
  if(!r||typeof r.id!=='string'||seen.has(r.id))return wait();
  seen.add(r.id);
  const action=d.action;
  if(r.state==='IN_FLIGHT'?action!=='RECONCILE_NO_RETRY':r.state!=='QUEUED'||!['CANCEL_PROPOSED','REPLAN_REQUIRED','KEEP_REVIEW_ONLY'].includes(action))return wait();
  items.push({id:r.id,action});
 }
 return {...locked,status:'ADVISORY_READY',items};
}
