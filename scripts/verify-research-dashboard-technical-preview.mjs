import assert from 'node:assert/strict';
import {paintTechnicalPreview} from '../research/dashboard-technical-preview.mjs';
function node(){return {children:[],dataset:{},style:{},append(...xs){for(const x of xs){x.parent=this;this.children.push(x)}},querySelector(){return this.children.find(x=>x.dataset.ieumTechnicalPreview==='true')},remove(){this.parent.children=this.parent.children.filter(x=>x!==this)}}}
const doc={createElement:node},host=node(),legacy=node();host.append(legacy);
const holding={id:'account-a',instrumentId:'instrument-a'},technical={instrumentId:holding.instrumentId,direction:'BUY',researchOnly:true,evidenceStatus:'VERIFIED_INPUT'},policy={holdingId:holding.id,confirmed:true,paused:true,capBlocked:false,scheduleBlocked:false,linkedBlocked:false};
const input={preview:true,holding,technical,policy},before=JSON.stringify(input);
assert.equal(paintTechnicalPreview(doc,host,input).orderAuthorized,false);
assert.equal(host.children.length,2);assert.equal(host.children[0],legacy);
assert.equal(host.children[1].children[1].textContent,'매수');
assert.match(host.children[1].children[2].textContent,/자동매수 중지 유지/);
paintTechnicalPreview(doc,host,input);assert.equal(host.children.length,2);
assert.equal(paintTechnicalPreview(doc,host,{...input,preview:false}).rendered,false);assert.deepEqual(host.children,[legacy]);
assert.equal(paintTechnicalPreview(doc,host,{...input,technical:{...technical,instrumentId:'other'}}).rendered,false);
paintTechnicalPreview(doc,host,{...input,policy:{...policy,holdingId:'other'}});assert.match(host.children[1].children[2].textContent,/사용자 설정 미확인/);
assert.equal(JSON.stringify(input),before);
console.log('PASS: isolated preview lifecycle, identity, policy separation, legacy node preservation (synthetic DOM)');
