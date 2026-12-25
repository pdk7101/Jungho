import {providerHistoryGate} from './provider-history-gate.mjs';
// Opaque quota scope IDs only; never accept or persist actual credentials.
export function sharedQuotaGate(input={}){
 const wait=reason=>({status:'WAIT',reason,plan:[],requests:0,execute:false,orders:[],delete:[]});
 if(!input||input.scopeMappingVerified!==true||!Array.isArray(input.groups)||!Array.isArray(input.scopes))return wait('SCOPE_MAPPING');
 const scopes=new Map(),ids=new Set();
 const validId=x=>typeof x==='string'&&/^[a-zA-Z0-9_-]{1,64}$/.test(x);
 for(const s of input.scopes){
 if(!s||!validId(s.id)||scopes.has(s.id)||s.identityVerified!==true||!s.quota)return wait('SCOPE');
 scopes.set(s.id,s);
 }
 const merged=new Map();
 for(const g of input.groups){
 if(!g||!validId(g.id)||ids.has(g.id)||g.scopeVerified!==true||!scopes.has(g.scopeId)||!Array.isArray(g.instruments)||g.estimateVerified!==true||!Number.isSafeInteger(g.bytesPerRequest)||g.bytesPerRequest<=0)return wait('GROUP_SCOPE');
 ids.add(g.id);
 const s=scopes.get(g.scopeId);
 if(!merged.has(s.id))merged.set(s.id,{id:s.id,quota:s.quota,estimateVerified:true,bytesPerRequest:g.bytesPerRequest,instruments:[]});
 const m=merged.get(s.id);
 m.bytesPerRequest=Math.max(m.bytesPerRequest,g.bytesPerRequest);
 m.instruments.push(...g.instruments);
 }
 const result=providerHistoryGate({routingVerified:input.routingVerified,priorityMode:input.priorityMode===true,groups:[...merged.values()],now:input.now,storageQuota:input.storageQuota,inventory:input.inventory});
 return {...result,scopeCount:merged.size,execute:false,orders:[],delete:[]};
}
