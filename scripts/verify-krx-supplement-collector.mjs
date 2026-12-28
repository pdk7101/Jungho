import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const s=readFileSync('private-krx-etf-worker.js','utf8');
const context=vm.createContext({});
vm.runInContext(s.slice(0,s.indexOf('function headers('))+'\nthis.match=match;',context);
const row={ISU_SRT_CD:'0167B0',BAS_DD:'20261224',TDD_OPNPRC:'100',TDD_HGPRC:'105',TDD_LWPRC:'95',TDD_CLSPRC:'100',ACC_TRDVOL:'10',CMPPREVDD_PRC:'0',FLUC_RT:'0',LIST_SHRS:'1,000'};
const run=r=>context.match('20261224',{OutBlock_1:[r]})[0];
assert.equal(run(row).historySupplement.changeRate,0);
for(const v of [null,'','1,2','-']){const x=run({...row,FLUC_RT:v});assert.equal(x.close,100);assert.equal(x.historySupplement,null);}
assert.equal(run({...row,CMPPREVDD_PRC:'-5'}).historySupplement.changePrice,-5);
