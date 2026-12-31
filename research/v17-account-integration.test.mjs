import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
import {createReadFacade} from './v17-read-facade.mjs';
const source=readFileSync(new URL('../account-summary.js',import.meta.url),'utf8');
function fixture(){
 let calls=0;
 const host={ISA_PORTFOLIO_TOTALS:{totals(){calls++;return {invested:100,value:120,rows:[{qty:1,priceDate:'2026-12-30',cachedHolding:true,priceMode:'close'}],completeBasis:true,completeValue:true,source:'fixture'}},sharedBasis:()=>false},ISA_TOSS_BROKER:{snapshot:()=>({ok:true,totals:{investedKRW:100,valueKRW:110},amounts:{}}),snapshotMeta:()=>({state:'cached'})}};
 const forbidden=()=>{throw Error('unexpected side effect')};
 vm.runInNewContext(source,{window:host,document:{documentElement:{dataset:{v17Readonly:'true'}}},localStorage:{getItem:()=>null,setItem:forbidden,removeItem:forbidden},fetch:forbidden,setTimeout:forbidden,setInterval:forbidden});
 return {host,count:()=>calls};
}
test('actual account module cached broker branch reuses portfolio calculation and preserves legacy output',()=>{
 const {host,count}=fixture();
 const legacy=JSON.stringify(host.ISA_ACCOUNT_SUMMARY.getTotals());
 assert.equal(count(),2);
 const api=createReadFacade(host);
 const result=api.snapshot();
 assert.equal(result.accounts.status,'OK');
 assert.equal(JSON.stringify(result.accounts.value),legacy);
 assert.equal(result.accounts.value.toss.revalued,true);
 assert.equal(count(),3);
 assert.equal(api.snapshot().accounts.status,'OK');
 assert.equal(count(),4);
});
