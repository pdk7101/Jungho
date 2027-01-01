// IEUM INVEST — 박정호 / AI assistance 이음. Synthetic UI mapping only.
const labels=['투자 원칙','산업·종목 분석','매매 일지','시장 분석','투자 공부','투자 복기','자유 메모','배당·현금흐름','투자 심리'];
const codes=['principles','instrument','trade','market','study','review','memo','dividend','psychology'];
export function createNoteUIAdapter(client,{syntheticOnly}={}){
 if(syntheticOnly!==true)throw Error('SYNTHETIC_REQUIRED');
 return createAdapter(client);
}
export function createProductionNoteUIAdapter(client){return createAdapter(client)}
function createAdapter(client){
 if(!client)throw Error('CLIENT_REQUIRED');
 const wait=()=>({status:'WAIT',reason:'UI_MAPPING'});
 return Object.freeze({
 async list({category='',...args}={}){
 const i=labels.indexOf(category);if(category!==''&&i<0)return wait();
 const r=await client.list({...args,category:category===''?null:codes[i]});
 if(r.status!=='NOTE_LIST_READY')return r;
 return {...r,items:r.items.map(n=>({...n,category:n.categoryLabel,instrument:n.instrumentId??''}))};
 },
 async detail(args){
 const r=await client.detail(args);if(r.status!=='NOTE_DETAIL_READY')return r;
 const n=r.note,i=codes.indexOf(n.category);
 if(i<0||!Number.isSafeInteger(r.lifecycleRevision)||r.lifecycleRevision<1||!Number.isSafeInteger(r.revision)||r.revision<1)return wait();
 return {...r,note:{...n,category:labels[i],instrument:n.instrumentId??'',revision:r.revision,lifecycleRevision:r.lifecycleRevision,deletedAt:r.deletedAt}};
 },
 save:args=>client.save(args),change:args=>client.change(args),purge:args=>client.purge(args),targets:()=>client.targets(),empty:args=>client.empty(args)
 });
}
