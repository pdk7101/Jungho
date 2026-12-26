// Owner: 박정호. AI assistant: 이음.
// Advisory eviction plan only; never deletes records.
export function planRetention(input) {
 const deny=reason=>({allowed:false,reason,candidates:[],reclaimBytes:0});
 if(!input||typeof input!=='object') return deny('missing-input');
 const {limit,used,incoming,reserve,records}=input;
 if(![limit,used,incoming,reserve].every(n=>Number.isSafeInteger(n)&&n>=0)||!Array.isArray(records)) return deny('unknown-capacity');
 const ids=new Set();let accounted=0;
 for(const r of records){
  if(!r||typeof r.id!=='string'||!r.id.trim()||ids.has(r.id)||!Number.isSafeInteger(r.bytes)||r.bytes<0||!Number.isSafeInteger(r.lastUsed)||r.lastUsed<0) return deny('invalid-inventory');
  ids.add(r.id);accounted+=r.bytes;
  if(!Number.isSafeInteger(accounted)||accounted>used) return deny('invalid-inventory');
 }
 const need=BigInt(used)+BigInt(incoming)+BigInt(reserve)-BigInt(limit);
 if(need<=0n) return {allowed:true,reason:'capacity-available',candidates:[],reclaimBytes:0};
 const eligible=records.filter(r=>r.kind==='derived-cache'&&r.rebuildable===true&&r.protected===false&&r.inUse===false).sort((a,b)=>a.lastUsed-b.lastUsed||(a.id<b.id?-1:a.id>b.id?1:0));
 let reclaimed=0;const candidates=[];
 for(const r of eligible){if(r.bytes===0)continue;candidates.push(r.id);reclaimed+=r.bytes;if(BigInt(reclaimed)>=need)return {allowed:true,reason:'review-eviction-plan',candidates,reclaimBytes:reclaimed};}
 return deny('insufficient-safe-capacity');
}
