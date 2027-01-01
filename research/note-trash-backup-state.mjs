// IEUM INVEST — 박정호 / AI assistance 이음. Synthetic backup metadata validation.
export function prepareTrashBackupState({states,noteIds,syntheticOnly}={}){
 const wait=reason=>({status:'WAIT',reason,providerCalls:0,storageAuthorized:false});
 const idOk=x=>typeof x==='string'&&/^[A-Za-z0-9_-]{1,80}$/.test(x);
 const iso=x=>typeof x==='string'&&Number.isFinite(Date.parse(x))&&new Date(x).toISOString()===x;
 if(syntheticOnly!==true||!Array.isArray(states)||!Array.isArray(noteIds)||states.length>1000||noteIds.length>1000||!noteIds.every(idOk))return wait('INPUT');
 const ids=new Set(noteIds),seen=new Set(),rows=[];
 if(ids.size!==noteIds.length)return wait('DUPLICATE_NOTE');
 for(const s of states){
 if(!s||!idOk(s.id)||seen.has(s.id)||!Number.isSafeInteger(s.revision)||s.revision<1||!iso(s.changedAt)||!['ACTIVE','TRASHED','PURGED'].includes(s.status))return wait('STATE');
 if(s.status==='TRASHED'?s.deletedAt!==s.changedAt:s.deletedAt!==null)return wait('DATE');
 if(ids.has(s.id)!==(s.status!=='PURGED'))return wait('PAYLOAD_LINK');
 seen.add(s.id);rows.push({id:s.id,revision:s.revision,status:s.status,changedAt:s.changedAt,deletedAt:s.deletedAt});
 }
 rows.sort((a,b)=>a.id<b.id?-1:a.id>b.id?1:0);
 return {status:'TRASH_BACKUP_STATE_READY',states:rows,providerCalls:0,storageAuthorized:false};
}
