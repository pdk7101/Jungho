// Owner: 박정호. AI assistant: 이음.
// Pure planning only; not an atomic reservation or live quota measurement.
export function planQuota(input) {
 const deny = reason => ({allowed:false,reason,available:0,count:0,planned:0});
 if (!input || typeof input !== 'object' || Array.isArray(input)) return deny('invalid-or-unknown-budget');
 const {limit,used,reserved,inflight,safety,unitCost,userCap,eligible,rightsConfirmed}=input;
 if (rightsConfirmed !== true) return deny('rights-unconfirmed');
 const values=[limit,used,reserved,inflight,safety,unitCost,userCap,eligible];
 if (!values.every(v=>Number.isSafeInteger(v)&&v>=0)||unitCost===0) return deny('invalid-or-unknown-budget');
 let available=limit;
 for(const n of [used,reserved,inflight,safety]) available=Math.max(0,available-n);
 const count=Math.min(userCap,eligible,Math.floor(available/unitCost));
 return {allowed:count>0,reason:count>0?'plan-only':'no-capacity',available,count,planned:count*unitCost};
}
