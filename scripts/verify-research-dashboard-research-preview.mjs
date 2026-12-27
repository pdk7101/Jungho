import assert from 'node:assert/strict';
import {paintResearchPreview} from '../research/dashboard-research-preview.mjs';
const host={querySelector:()=>null,append:()=>{throw Error('unexpected render')}};
const doc={getElementById:()=>host,createElement:()=>{throw Error('unexpected render')}};
for(const options of [{},{preview:true},{synthetic:true},{preview:true,synthetic:false}]){
 const r=paintResearchPreview(doc,host,options);
 assert.deepEqual(r,{collectionRendered:false,technicalRendered:false,horizonRendered:false,analysisReady:false,orderAuthorized:false,orders:[],productionEnabled:false,delivery:false});
}
console.log('PASS unified research preview disabled gate checks');
