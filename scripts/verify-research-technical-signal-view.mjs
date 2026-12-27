import assert from 'node:assert/strict';
import {technicalSignalView,createTechnicalSignal} from '../research/technical-signal-view.mjs';
const doc={createElement(tag){return {tag,style:{},dataset:{}}}};
for(const [direction,label,accent] of [['BUY','매수','#2563EB'],['WAIT','보류','#16A34A'],['STOP','중지','#E53935']]){
 const input={direction,researchOnly:true,evidenceStatus:'VERIFIED_INPUT',date:'20261224'},before=JSON.stringify(input);
 const v=technicalSignalView(input),n=createTechnicalSignal(doc,input);
 assert.equal(v.label,label);assert.equal(v.accent,accent);assert.equal(v.date,input.date);assert.equal(n.textContent,label);assert.equal(n.dataset.researchTechnicalSignal,direction);assert.ok(n.style.cssText.includes(accent));assert.equal(JSON.stringify(input),before);
}
for(const input of [null,{}, {direction:'BUY',researchOnly:true,evidenceStatus:'UNAVAILABLE'},{direction:'INVALID',researchOnly:true,evidenceStatus:'VERIFIED_INPUT'}]){
 const v=technicalSignalView(input);assert.equal(v.direction,'UNAVAILABLE');assert.equal(v.label,'판단 불가 · 자료 미확인');assert.equal(v.accent,'#64748B');assert.equal(v.date,null);
}
const luminance=hex=>{const c=hex.slice(1).match(/../g).map(x=>parseInt(x,16)/255).map(x=>x<=.04045?x/12.92:((x+.055)/1.055)**2.4);return .2126*c[0]+.7152*c[1]+.0722*c[2]};
const v=technicalSignalView(null);assert.ok((luminance(v.background)+.05)/(luminance(v.foreground)+.05)>=4.5);
console.log('PASS: signal labels, accents, unavailable evidence, text contrast and immutable input (synthetic DOM)');
