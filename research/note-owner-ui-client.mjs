// IEUM INVEST — 박정호 / AI assistance 이음. Browser-compatible synthetic client; no network.
export function createTrashUIClient({send,syntheticOnly}={}){
 if(syntheticOnly!==true)throw Error('SYNTHETIC_TRANSPORT_REQUIRED');
 return createClient(send);
}
export function createProductionNoteUIClient({send}={}){return createClient(send)}
function createClient(send){
 if(typeof send!=='function')throw Error('TRANSPORT_REQUIRED');
 let busy=false;
 const wait=reason=>({status:'WAIT',reason});
 async function request(action,args={}){
 if(busy)return wait('BUSY');
 busy=true;
 try{const result=await send(JSON.parse(JSON.stringify({action,args})));return result&&typeof result.status==='string'?result:wait('INVALID_RESPONSE')}catch{return wait('TRANSPORT_FAILED')}finally{busy=false}
 }
 return Object.freeze({
 list:args=>request('list',args),
 save:args=>request('save',args),
 detail:args=>request('detail',args),
 change:args=>request('change',args),
 purge:args=>args?.confirmed===true?request('purge',args):Promise.resolve(wait('CONFIRMATION')),
 targets:()=>request('targets'),
 empty:args=>args?.confirmed===true?request('empty',args):Promise.resolve(wait('CONFIRMATION'))
 });
}
