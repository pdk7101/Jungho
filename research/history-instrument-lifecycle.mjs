// IEUM INVEST | 박정호 | isolated research; no I/O or dispatch.
export function historyTargets(registry) {
 const fail=()=>{throw new Error('registry_unconfirmed')};
 const obj=x=>x&&typeof x==='object'&&!Array.isArray(x);
 if(registry?.schema!=='watchlist-v17'||!obj(registry.catalog)||!obj(registry.holdings)||Object.keys(registry.catalog).length>100||Object.keys(registry.holdings).length>300)fail();
 const targets=new Map();
 for(const [key,h] of Object.entries(registry.holdings)){
  if(!h||typeof h.archived!=='boolean')fail();
  if(h.archived)continue;
  const id=h.instrumentId;
  if(typeof id!=='string'||!key.endsWith('|'+id)||key.length<=id.length+1||!Object.hasOwn(registry.catalog,id))fail();
  const i=registry.catalog[id];
  if(!i||!['KR','US'].includes(i.market)||typeof i.venue!=='string'||!/^[A-Z0-9-]{1,20}$/.test(i.venue)||typeof i.symbol!=='string'||!(i.market==='KR'?/^[0-9A-Z]{6}$/:/^[A-Z][A-Z0-9.-]{0,14}$/).test(i.symbol)||id!==i.market+':'+i.venue+':'+i.symbol)fail();
  targets.set(id,{id,market:i.market,venue:i.venue,symbol:i.symbol});
 }
 return [...targets.values()].sort((a,b)=>a.id.localeCompare(b.id));
}
export function historyLifecycle(previous,current){
 const before=new Map(historyTargets(previous).map(i=>[i.id,i]));
 const after=new Map(historyTargets(current).map(i=>[i.id,i]));
 return {active:[...after.values()],added:[...after.values()].filter(i=>!before.has(i.id)),removed:[...before.values()].filter(i=>!after.has(i.id)),deleteStored:false,dispatchAuthorized:false};
}
