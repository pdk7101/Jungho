// Owner: 박정호. AI assistant: 이음.
// Isolated private preview; evidence must be supplied by a reviewed source inventory.
import {reviewOwnerAnalysisRights} from './owner-analysis-rights.mjs';
import {evaluateFreeShadow} from './free-shadow-adapter.mjs';
export function evaluateOwnerFreeShadow(input){
 const blocked=reason=>({schema:'ieum-analysis-shadow-v1',mode:'shadow',status:'blocked',reason,rows:[]});
 if(!input||typeof input!=='object'||Array.isArray(input))return blocked('invalid-input');
 try{
  const rights=reviewOwnerAnalysisRights({scope:input.scope,providers:input.providers,records:input.rightsRecords,now:input.analysis?.now});
  if(!rights.allowed)return blocked(rights.reason);
  return evaluateFreeShadow({rightsConfirmed:true,verifiedData:input.verifiedData===true,analysis:input.analysis});
 }catch(_){return blocked('owner-analysis-unavailable');}
}
