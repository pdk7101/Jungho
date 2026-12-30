// IEUM INVEST — 박정호 / AI assistance 이음. Synthetic read-only partition.
export function partitionNoteRecords({records,states,syntheticOnly}={}){
 const wait=reason=>({status:'WAIT',reason,providerCalls:0,storageAuthorized:false});
 if(syntheticOnly!==true||!Array.isArray(records)||!Array.isArray(states)||records.length>1000||states.length>1000)return wait('INPUT');
 const map=new Map(),seen=new Set(),active=[],trash=[];
 for(const s of states){if(!s||typeof s.id!=='string'||!/^[A-Za-z0-9_-]{1,80}$/.test(s.id)||map.has(s.id)||!['ACTIVE','TRASHED','PURGED'].includes(s.status)||!Number.isSafeInteger(s.revision)||s.revision<1)return wait('STATE');map.set(s.id,s)}
 for(const r of records){const id=r?.note?.id;if(typeof id!=='string'||!/^[A-Za-z0-9_-]{1,80}$/.test(id)||seen.has(id))return wait('RECORD');seen.add(id);const s=map.get(id);if(s?.status==='PURGED')return wait('PURGED_PAYLOAD');(s?.status==='TRASHED'?trash:active).push(r)}
 for(const s of states)if(s.status!=='PURGED'&&!seen.has(s.id))return wait('ORPHAN_STATE');
 return {status:'TRASH_VIEW_READY',active,trash,providerCalls:0,storageAuthorized:false};
}
