import test from 'node:test';
import assert from 'node:assert/strict';
import {createReadFacade} from './v17-read-facade.mjs';
test('late registration, receiver and arguments preserved',()=>{
 const host={},api=createReadFacade(host);
 assert.deepEqual(api.read('totals'),{status:'UNAVAILABLE'});
 host.ISA_PORTFOLIO_TOTALS={n:4,totals(x){return this.n+x}};
 assert.deepEqual(api.read('totals',2),{status:'OK',value:6});
});
test('failure isolated; credentials and mutations not exposed',()=>{
 const host={ISA_ACCOUNT_SUMMARY:{getTotals(){throw Error('private')},getDividends(){return 0}},ISA_SYNC_CONNECTION:{getItem(){throw Error('must not call')}}};
 const api=createReadFacade(host);
 assert.deepEqual(api.read('accounts'),{status:'ERROR'});
 assert.deepEqual(api.read('dividends'),{status:'OK',value:0});
 for(const name of ['getItem','refresh','__proto__','constructor'])assert.deepEqual(api.read(name),{status:'UNSUPPORTED'});
});
test('undefined is not zero; null is preserved',()=>{
 const api=createReadFacade({ISA_KR_DIVIDENDS:{accountTotal:()=>undefined},ISA_PORTFOLIO_TOTALS:{totals:()=>null}});
 assert.deepEqual(api.read('domesticDividends'),{status:'UNAVAILABLE'});
 assert.deepEqual(api.read('totals'),{status:'OK',value:null});
});

test('account query never invokes display cache writer',()=>{
 let writes=0;
 const api=createReadFacade({ISA_ACCOUNT_SUMMARY:{getTotals:()=>({toss:null,kiwoom:null}),getDisplayTotals(){writes++;throw Error('write')}}});
 assert.deepEqual(api.read('accounts'),{status:'OK',value:{toss:null,kiwoom:null}});
 assert.equal(writes,0);
});

test('independent snapshot preserves partial results and never calls parameterized domestic query',()=>{
 const api=createReadFacade({ISA_PORTFOLIO_TOTALS:{totals(){throw Error('unavailable')}},ISA_ACCOUNT_SUMMARY:{getTotals:()=>null,getDividends:()=>({all:0,complete:false})},ISA_KR_DIVIDENDS:{accountTotal(){throw Error('unexpected')}}});
 assert.deepEqual(api.snapshot(),{totals:{status:'ERROR'},accounts:{status:'OK',value:null},dividends:{status:'OK',value:{all:0,complete:false}}});
});

test('snapshot reuses portfolio result within injected account calculation only',()=>{
 let calls=0;
 const api=createReadFacade({ISA_PORTFOLIO_TOTALS:{totals:()=>({n:++calls})},ISA_ACCOUNT_SUMMARY:{getTotalsWithPortfolio(read){return [read().n,read().n]},getDividends:()=>0}});
 assert.deepEqual(api.snapshot().accounts,{status:'OK',value:[1,1]});
 assert.deepEqual(api.snapshot().accounts,{status:'OK',value:[2,2]});
 assert.equal(calls,2);
});
