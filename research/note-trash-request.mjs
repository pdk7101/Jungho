// IEUM INVEST — 박정호 / AI assistance 이음. Synthetic offline request boundary.
const fields=Object.freeze({list:['trash','query','category','page'],detail:['id','revision','trash'],change:['id','action','expectedRevision','expectedNoteRevision','at'],purge:['id','expectedRevision','expectedNoteRevision','at','confirmed'],empty:['targets','at','confirmed'],targets:[],save:['note','expectedRevision','expectedLifecycleRevision']});
const wait=reason=>({status:'WAIT',reason,providerCalls:0,storageAuthorized:false});
export function dispatchTrashRequest(controller,request,{syntheticOnly}={}){
 if(syntheticOnly!==true)return wait('REQUEST');
 return dispatch(controller,request);
}
export function dispatchProductionNoteRequest(controller,request){return dispatch(controller,request)}
function dispatch(controller,request){
 if(!request||typeof request!=='object'||Array.isArray(request)||Object.keys(request).some(k=>!['action','args'].includes(k))||!Object.hasOwn(fields,request.action))return wait('REQUEST');
 const args=request.args??{};
 if(typeof args!=='object'||Array.isArray(args)||Object.keys(args).some(k=>!fields[request.action].includes(k)))return wait('FIELDS');
 if(request.action==='save'&&Object.hasOwn(args,'expectedLifecycleRevision')&&(!Number.isSafeInteger(args.expectedLifecycleRevision)||args.expectedLifecycleRevision<1))return wait('SAVE_INPUT');
 if(request.action==='save'&&(!args.note||typeof args.note!=='object'||Array.isArray(args.note)||!Number.isSafeInteger(args.expectedRevision)||args.expectedRevision<0))return wait('SAVE_INPUT');
 if(['purge','empty'].includes(request.action)&&args.confirmed!==true)return wait('CONFIRMATION');
 if(request.action==='change'&&!['trash','restore'].includes(args.action))return wait('ACTION');
 if(request.action==='empty'&&(!Array.isArray(args.targets)||args.targets.length<1||args.targets.length>1000||args.targets.some(t=>!t||typeof t!=='object'||Array.isArray(t)||Object.keys(t).length!==3||!Object.hasOwn(t,'id')||!Object.hasOwn(t,'expectedRevision')||!Object.hasOwn(t,'expectedNoteRevision'))))return wait('TARGETS');
 try{if(typeof controller?.[request.action]!=='function')return wait('CONTROLLER');return controller[request.action](args)}catch{return wait('DISPATCH_BLOCKED')}
}
