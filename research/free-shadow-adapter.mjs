// Owner: 박정호. AI assistant: 이음.
// Research only. Caller must establish rights; existing engine audits its own evidence.
import {reviewExecution} from './free-execution-gate.mjs';
import {evaluateAnalysisShadow} from '../dashboard-unified-v17.mjs';
export function evaluateFreeShadow(input) {
 const blocked=reason=>({schema:'ieum-analysis-shadow-v1',mode:'shadow',status:'blocked',reason,rows:[]});
 if(!input||typeof input!=='object'||Array.isArray(input)) return blocked('invalid-input');
 const gate=reviewExecution({feature:'technical-analysis',kind:'local',rightsConfirmed:input.rightsConfirmed,verifiedData:input.verifiedData});
 if(!gate.allowed) return blocked(gate.reason);
 try { return evaluateAnalysisShadow(input.analysis); }
 catch (_) { return blocked('shadow-evaluation-failed'); }
}
