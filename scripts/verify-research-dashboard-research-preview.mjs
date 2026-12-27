import assert from 'node:assert/strict';
import {paintResearchPreview} from '../research/dashboard-research-preview.mjs';
const host={querySelector:()=>null,append:()=>{throw Error('unexpected render')}};
const doc={getElementById:()=>host,createElement:()=>{throw Error('unexpected render')}};
for(const options of [{},{preview:true},{synthetic:true},{preview:true,synthetic:false}]){
 const r=paintResearchPreview(doc,host,options);
 assert.deepEqual(r,{collectionRendered:false,technicalRendered:false,horizonRendered:false,analysisReady:false,orderAuthorized:false,orders:[],productionEnabled:false,delivery:false});
}
console.log('PASS unified research preview disabled gate checks');

// Full enabled lifecycle with independent synthetic holdings and no actual account.
class Element{
 constructor(){this.children=[];this.dataset={};this.style={};this.textContent='';}
 append(...nodes){for(const node of nodes){node.parent=this;this.children.push(node);}}
 querySelector(selector){const key=selector.slice(6,-1).replace(/-([a-z])/g,(_,c)=>c.toUpperCase());return this.children.find(n=>n.dataset[key]==='true')??null;}
 remove(){this.parent.children=this.parent.children.filter(n=>n!==this);}
 setAttribute(){}
}
const root=new Element(),legacy=new Element();root.append(legacy);
const syntheticDoc={getElementById:id=>id==='v17-close-readiness'?root:null,createElement:()=>new Element()};
const holding={id:'synthetic-holding',instrumentId:'synthetic-instrument'};
const technical={instrumentId:holding.instrumentId,direction:'BUY',researchOnly:true,evidenceStatus:'VERIFIED_INPUT',date:'20250501'};
const policy={holdingId:holding.id,confirmed:true,paused:true,capBlocked:false,scheduleBlocked:false,linkedBlocked:false};
const options={preview:true,synthetic:true,collection:{},technical:{holding,technical,policy},horizon:{}};
const snapshot=JSON.stringify(options);
const expected={collectionRendered:true,technicalRendered:true,horizonRendered:true,analysisReady:false,orderAuthorized:false,orders:[],productionEnabled:false,delivery:false};
assert.deepEqual(paintResearchPreview(syntheticDoc,root,options),expected);
assert.equal(root.children.length,4);
assert.equal(root.children[0],legacy);
assert.equal(root.querySelector('[data-ieum-technical-preview]').children[1].textContent,'매수');
assert.match(root.querySelector('[data-ieum-technical-preview]').children[2].textContent,/자동매수 중지 유지/);
assert.match(root.querySelector('[data-horizon-preview]').children[1].textContent,/판단 불가/);
assert.deepEqual(paintResearchPreview(syntheticDoc,root,options),expected);
assert.equal(root.children.length,4);
const invalid={...options,technical:{...options.technical,technical:{...technical,evidenceStatus:'UNAVAILABLE'}}};
paintResearchPreview(syntheticDoc,root,invalid);
assert.equal(root.querySelector('[data-ieum-technical-preview]').children[1].textContent,'판단 불가 · 자료 미확인');
paintResearchPreview(syntheticDoc,root,{...options,synthetic:false});
assert.deepEqual(root.children,[legacy]);
assert.equal(JSON.stringify(options),snapshot);
console.log('PASS unified research enabled lifecycle, unavailable label, policy, dedup, cleanup, no order or delivery');
