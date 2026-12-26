import test from 'node:test';
import assert from 'node:assert/strict';
import {paintFreeShadow} from './free-shadow-view.mjs';
const doc={createElement:()=>({textContent:''})};
const host=()=>({children:[],replaceChildren(...nodes){this.children=nodes;}});
const render=result=>{const h=host();paintFreeShadow(doc,h,result);return h.children.map(n=>n.textContent);};
test('blocked result is not a wait signal',()=>assert.deepEqual(render({status:'blocked',rows:[]}),['무료 투자 판단 시험 · 실제 주문 아님','판단 자료 또는 이용 권한 확인 대기']));
for(const [type,label] of [['buy','매수 참고'],['wait','보류'],['stop','중지'],['sell','매도 검토']])test(type,()=>assert.equal(render({status:'evaluated',rows:[{symbol:'TEST',type,evaluated:true,evidenceState:'verified',date:'20261224'}]})[1],'TEST · '+label+' · 20261224'));
test('unverified signal is unavailable',()=>assert.match(render({status:'evaluated',rows:[{symbol:'TEST',type:'buy',evaluated:true,evidenceState:'missing'}]})[1],/판단 자료 확인 대기/));
test('unevaluated policy is unavailable',()=>assert.match(render({status:'evaluated',rows:[{symbol:'TEST',type:'stop',evaluated:false,evidenceState:'verified'}]})[1],/판단 자료 확인 대기/));
test('replace old results',()=>{const h=host();paintFreeShadow(doc,h,{status:'evaluated',rows:[{symbol:'TEST',type:'buy',evaluated:true,evidenceState:'verified'}]});paintFreeShadow(doc,h,null);assert.equal(h.children.length,2);assert.doesNotMatch(h.children[1].textContent,/TEST/);});

test('existing explanation is visible',()=>assert.equal(render({status:'evaluated',rows:[{symbol:'TEST',type:'buy',evaluated:true,evidenceState:'verified',reason:'fixture explanation'}]})[2],'판단 근거: fixture explanation'));
