// Owner: 박정호. AI assistant: 이음.
// In-process only; not a distributed lock or quota reservation.
export function createSingleFlight(maxPending=32) {
 if(!Number.isSafeInteger(maxPending)||maxPending<1) throw new RangeError('invalid-capacity');
 const pending=new Map();
 return {run(key,task) {
  if(typeof key!=='string'||!key.trim()||typeof task!=='function') return Promise.reject(new TypeError('invalid-request'));
  if(pending.has(key)) return pending.get(key);
  if(pending.size>=maxPending) return Promise.reject(new Error('capacity-exhausted'));
  const p=Promise.resolve().then(task).finally(()=>{if(pending.get(key)===p) pending.delete(key);});
  pending.set(key,p);
  return p;
 },size:()=>pending.size};
}
