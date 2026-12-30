// IEUM INVEST — 박정호 / AI assistance 이음. Synthetic lifecycle only.
export function transitionTrash({state,action,expectedRevision,at,syntheticOnly,confirmed=false}={}){
 const wait=reason=>({status:'WAIT',reason,providerCalls:0,storageAuthorized:false});
 const iso=x=>typeof x==='string'&&Number.isFinite(Date.parse(x))&&new Date(x).toISOString()===x;
 if(syntheticOnly!==true||!state||typeof state.id!=='string'||!/^[A-Za-z0-9_-]{1,80}$/.test(state.id)||!Number.isSafeInteger(state.revision)||state.revision<1||state.revision>=Number.MAX_SAFE_INTEGER||expectedRevision!==state.revision||!iso(at)||!iso(state.changedAt)||at<=state.changedAt)return wait('INPUT_OR_STALE');
 if(!['ACTIVE','TRASHED','PURGED'].includes(state.status)|| (state.status==='TRASHED'?!iso(state.deletedAt)||state.deletedAt!==state.changedAt:state.deletedAt!==null))return wait('STATE');
 const target=action==='trash'&&state.status==='ACTIVE'?'TRASHED':action==='restore'&&state.status==='TRASHED'?'ACTIVE':action==='purge'&&state.status==='TRASHED'&&confirmed===true?'PURGED':null;
 if(!target)return wait('TRANSITION');
 return {status:'TRASH_TRANSITION_READY',state:{id:state.id,revision:state.revision+1,status:target,changedAt:at,deletedAt:target==='TRASHED'?at:null},providerCalls:0,storageAuthorized:false};
}
