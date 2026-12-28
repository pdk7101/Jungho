import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const s=readFileSync('private-krx-etf-worker.js','utf8');
const calls=[];
let stockRows=[];
const context=vm.createContext({AbortSignal,console:{log(){}},fetch:async url=>{calls.push(url);return {ok:true,json:async()=>({OutBlock_1:stockRows})};}});
vm.runInContext(s.replace('export default {','this.worker = {')+'\nthis.match=match;this.stockClose=stockClose;this.extractDynamic=extractDynamic;this.dynamicCloses=dynamicCloses;',context);
const row={ISU_SRT_CD:'0167B0',BAS_DD:'20261224',TDD_OPNPRC:'100',TDD_HGPRC:'105',TDD_LWPRC:'95',TDD_CLSPRC:'100',ACC_TRDVOL:'10',CMPPREVDD_PRC:'0',FLUC_RT:'0',LIST_SHRS:'1,000'};
const run=r=>context.match('20261224',{OutBlock_1:[r]})[0];
assert.equal(run(row).historySupplement.changeRate,0);
for(const v of [null,'','1,2','-']){const x=run({...row,FLUC_RT:v});assert.equal(x.close,100);assert.equal(x.historySupplement,null);}
assert.equal(run({...row,CMPPREVDD_PRC:'-5'}).historySupplement.changePrice,-5);

const day='20261224';
const stockRow=(code,overrides={})=>({...row,ISU_SRT_CD:code,BAS_DD:day,...overrides});
for(const [code,service,venue] of [['003280','stk_bydd_trd','KOSPI'],['321370','ksq_bydd_trd','KOSDAQ']]){
 stockRows=[stockRow(code,{BAS_DD:'20261223'}),stockRow('999999'),stockRow(code,{CMPPREVDD_PRC:'-5',FLUC_RT:'-4.76'})];
 let n=calls.length;
 const result=await context.stockClose('test',code,service,[day],'mock');
 assert.equal(calls.length-n,1);
 assert.ok(calls.at(-1).endsWith('/'+service+'?basDd='+day));
 assert.equal(result.close,100);
 assert.equal(result.date,day);
 assert.equal(result.code,code);
 assert.deepEqual(JSON.parse(JSON.stringify(result.historySupplement)),{changePrice:-5,changeRate:-4.76,listedShares:1000,source:venue});
 stockRows=[stockRow(code,{LIST_SHRS:'1,2'})];
 const invalid=await context.stockClose('test',code,service,[day],'mock');
 assert.equal(invalid.close,100);
 assert.equal(invalid.historySupplement,null);
 stockRows=[stockRow(code,{BAS_DD:'20261223'})];
 assert.ok((await context.stockClose('test',code,service,[day],'mock')).error);
}
const groups=[{venue:'KRX-ETF',codes:['0167B0']},{venue:'KOSPI',codes:['003280']},{venue:'KOSDAQ',codes:['321370']}];
const from=(group,rows)=>context.extractDynamic(group,day,{OutBlock_1:rows});
for(const group of groups){
 const code=group.codes[0],base=stockRow('A'+code);
 const valid=from(group,[stockRow(code,{BAS_DD:'20261223'}),stockRow('999999'),base])[0];
 assert.equal(valid.symbol,code);
 assert.equal(valid.id,'KR:'+group.venue+':'+code);
 assert.equal(valid.date,day);
 assert.equal(valid.historySupplement.source,group.venue);
 assert.equal(valid.historySupplement.listedShares,1000);
 for(const bad of [null,'','1,2','1.5','0','-1','9007199254740992']){
  const invalid=from(group,[{...base,LIST_SHRS:bad}])[0];
  assert.equal(invalid.close,100);
  assert.equal(invalid.historySupplement,null);
 }
 assert.equal(from(group,[base,{...base}])[0].historySupplement.listedShares,1000);
 for(const rows of [[base,{...base,FLUC_RT:'2'}],[{...base,FLUC_RT:'2'},base],[base,{...base,FLUC_RT:'2'},base],[base,{...base,LIST_SHRS:null},base]]){
  const conflict=from(group,rows)[0];
  assert.equal(conflict.close,100);
  assert.equal(conflict.historySupplement,null);
 }
 assert.equal(from(group,[base,{...base,TDD_CLSPRC:'101'},base]).length,0);
}
const requests=[];
const suffixes=['etp/etf_bydd_trd','sto/stk_bydd_trd','sto/ksq_bydd_trd'];
const integrated=await context.dynamicCloses({groups,days:[day,'20261223'],key:'mock',fetchImpl:async url=>{
 const i=suffixes.findIndex(p=>url.includes('/'+p+'?'));
 assert.notEqual(i,-1);requests.push(url);
 return {ok:true,json:async()=>({OutBlock_1:[stockRow(groups[i].codes[0])]})};
}});
assert.equal(integrated.requests,3);
assert.equal(requests.length,3);
assert.equal(integrated.errors.length,0);
assert.equal(integrated.historyRows.length,1);
for(const group of groups)assert.equal(integrated.byId['KR:'+group.venue+':'+group.codes[0]].historySupplement.source,group.venue);
console.log('KRX collector: ETF, KOSPI, KOSDAQ, dynamic duplicates and existing request count verified (mock only).');
