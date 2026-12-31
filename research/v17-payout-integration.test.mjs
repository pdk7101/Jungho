import test from 'node:test';
import assert from 'node:assert/strict';
import {createReadFacade} from './v17-read-facade.mjs';
import {confirmedPayouts,unifiedPayouts} from '../payout-unified-v17.mjs';
const url='https://jungho-portfolio-sync.pdk7101.workers.dev/sync';
const keys=['isa-account-dividend-totals-v1','isa-us-holdings-v1','isa-us-distributions-krw-v1','isa-kr-distribution-ledger-v1','isa-kr-distribution-baselines-v1','isa-user-portfolio-snapshot-v1'];
function fixture(){
 const data=Object.fromEntries(keys.map(k=>[k,'{}']));
 const map=new Map(Object.entries({...data,'isa-portfolio-sync-config-v1':JSON.stringify({url}),'isa-portfolio-sync-base-v1':JSON.stringify({url,revision:1,data})}));
 return {map,storage:{getItem:k=>map.get(k)??null}};
}
test('real payout reconciliation preserves confirmed legacy amounts including zero',()=>{
 const {storage}=fixture();
 for(const all of [0,300]){
 const totals={all,kiwoom:all,domestic:0,us:0,missing:[],provisional:[],complete:true};
 const host={ISA_ACCOUNT_SUMMARY:{getDividends:()=>totals}};
 const read=createReadFacade(host).read('dividends');
 const legacy=confirmedPayouts(storage,host.ISA_ACCOUNT_SUMMARY.getDividends());
 const modular=confirmedPayouts(storage,read.status==='OK'?read.value:undefined);
 assert.deepEqual(modular,legacy);
 assert.equal(unifiedPayouts(null,{legacy:modular,registryConfirmed:true}).recorded,all);
 }
});
test('failed getter and mismatched sync data never become confirmed zero',()=>{
 const {storage,map}=fixture();
 const read=createReadFacade({ISA_ACCOUNT_SUMMARY:{getDividends(){throw Error('fixture')}}}).read('dividends');
 assert.equal(confirmedPayouts(storage,read.status==='OK'?read.value:undefined),null);
 map.set(keys[0],'changed');
 assert.equal(confirmedPayouts(storage,{all:0,missing:[],provisional:[]}),null);
 assert.equal(unifiedPayouts(null,{legacy:null,registryConfirmed:true}).recorded,null);
});
