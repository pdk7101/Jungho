// Offline-only retention policy. No storage writes, deletions or network calls.
import {createCollectionNotice} from './long-term-collection-alert-candidate-v17.mjs';
const DAY=86400000;
const int=n=>Number.isSafeInteger(n)&&n>=0;
const disposableKinds=new Set(['derived_cache','duplicate_cache','temporary_cache']);
const storageOK=s=>s?.verified===true&&int(s.usedBytes)&&int(s.capacityBytes)&&s.capacityBytes>0&&int(s.incomingBytes)&&s.incomingBytes>0;
const requestReasons=new Set(['rate_limited','request_budget_exhausted','free_capacity_unconfirmed']);
const notice=(reason,storage)=>createCollectionNotice({source:'RESEARCH',reason,storage});
function eligible(r,now,minAgeDays){
 return disposableKinds.has(r.kind)&&r.disposable===true&&r.rebuildableWithoutRequests===true&&r.dependenciesVerified===true&&r.protected===false&&r.pinned===false&&r.active===false&&int(r.createdAt)&&int(r.lastUsedAt)&&r.createdAt<=r.lastUsedAt&&r.lastUsedAt<=now-minAgeDays*DAY;
}
function manifestOK(m){
 return typeof m?.revision==='string'&&m.revision.length>0&&Array.isArray(m.entries)&&m.entries.every(r=>r&&typeof r.id==='string'&&r.id.length>0&&int(r.bytes)&&r.bytes>0)&&new Set(m.entries.map(r=>r.id)).size===m.entries.length;
}
export function planStorageRetention({cause,storage,manifest,now,minAgeDays=30}={}){
 const base={status:'blocked',revision:manifest?.revision??null,proposedIds:[],requiredBytes:null,reclaimableBytes:0,alert:null};
 if(requestReasons.has(cause))return {...base,alert:notice(cause)};
 if(cause!=='storage_capacity'||!storageOK(storage)||!manifestOK(manifest)||!int(now)||!Number.isSafeInteger(minAgeDays)||minAgeDays<1||minAgeDays>3650)return {...base,alert:notice('storage_capacity_unknown')};
 const requiredBytes=Math.max(0,storage.incomingBytes-(storage.capacityBytes-storage.usedBytes));
 const total=manifest.entries.reduce((n,r)=>n+r.bytes,0);
 if(!int(requiredBytes)||!int(total)||total>storage.usedBytes)return {...base,alert:notice('storage_capacity_unknown')};
 if(!requiredBytes)return {...base,status:'not_needed',requiredBytes};
 const candidates=manifest.entries.filter(r=>eligible(r,now,minAgeDays)).sort((a,b)=>a.createdAt-b.createdAt||a.lastUsedAt-b.lastUsedAt||(a.id<b.id?-1:a.id>b.id?1:0));
 const available=candidates.reduce((n,r)=>n+r.bytes,0);
 const detail={requiredBytes,reclaimableBytes:available};
 if(available<requiredBytes)return {...base,...detail,alert:notice('storage_protected',detail)};
 const selected=[];let reclaimed=0;
 for(const r of candidates){selected.push(r.id);reclaimed+=r.bytes;if(reclaimed>=requiredBytes)break;}
 const metrics={requiredBytes,reclaimableBytes:reclaimed};
 // Bind confirmed plan to exact snapshot and policy. The adapter must also use atomic version checking.
 return {...base,...metrics,status:'cleanup_available',proposedIds:selected,snapshot:JSON.stringify({manifest,storage,now,minAgeDays}),alert:notice('storage_cleanup_available',metrics)};
}
// Simulates manifest removal only. A real storage adapter must atomically compare revision,
// revalidate metadata, perform scoped deletion, then remeasure storage (never assume freed bytes).
export function simulateStorageCleanup({input,plan,confirmed=false,autoCleanupEnabled=false}={}){
 if(confirmed!==true&&autoCleanupEnabled!==true)return {applied:false,reason:'approval_required',removedIds:[]};
 const current=planStorageRetention(input);
 if(current.status!=='cleanup_available'||JSON.stringify(plan)!==JSON.stringify(current))return {applied:false,reason:'stale_or_invalid_plan',removedIds:[]};
 const selected=new Set(current.proposedIds);
 return {applied:true,simulated:true,removedIds:[...selected],estimatedReclaimedBytes:current.reclaimableBytes,remainingEntries:input.manifest.entries.filter(r=>!selected.has(r.id)),requiresRemeasurement:true};
}
// Must be called with independently measured storage and current free request capacity.
// This is eligibility only, not permission to bypass the existing request gate.
export function evaluateCollectionContinuation({storage,requestCapacity}={}){
 let reason=null;
 if(requestCapacity?.rateLimited===true)reason='rate_limited';
 else if(requestCapacity?.verifiedFree!==true||requestCapacity.rateLimited!==false||!int(requestCapacity.remaining)||!int(requestCapacity.needed)||requestCapacity.needed===0)reason='free_capacity_unconfirmed';
 else if(requestCapacity.remaining<requestCapacity.needed)reason='request_budget_exhausted';
 else if(!storageOK(storage))reason='storage_capacity_unknown';
 else if(storage.incomingBytes>storage.capacityBytes-storage.usedBytes)reason='storage_protected';
 return {eligible:reason===null,automaticPaidRequest:false,alert:reason?notice(reason):null};
}
