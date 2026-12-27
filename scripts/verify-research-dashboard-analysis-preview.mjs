import assert from 'node:assert/strict';
import {paintAnalysisPreview} from '../research/dashboard-analysis-preview.mjs';
const removed=[];
const host={querySelector:s=>({remove:()=>removed.push(s)}),append:()=>{throw Error('unexpected render')}};
const doc={createElement:()=>{throw Error('unexpected element')},getElementById:id=>id==='v17-close-readiness'?host:null};
for(const options of [{},{preview:true},{synthetic:true},{preview:false,synthetic:true}]){
 const r=paintAnalysisPreview(doc,host,options);
 assert.deepEqual(r,{technicalRendered:false,horizonRendered:false,analysisReady:false,orderAuthorized:false,orders:[]});
}
assert.equal(removed.length,8);
assert.equal(paintAnalysisPreview(null,null,{}).analysisReady,false);
console.log('PASS shared analysis preview gate checks');
