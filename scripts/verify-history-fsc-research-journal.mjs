import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {DatabaseSync} from 'node:sqlite';
import {openFscResearchJournal as open} from '../research/history-fsc-research-journal.mjs';
const now='2026-12-29T08:00:00.000Z', before='2026-12-29T23:59:59.000Z', after='2026-12-30T00:00:00.000Z';
const base={sourceKind:'AUTHENTICATED_PROVIDER_USAGE',independentlyReviewed:true,exactCounter:true,allConsumersIncluded:true,reservationsReviewed:true,provider:'FSC_DATA_GO_KR',bindingName:'DATA_GO_KR_SERVICE_KEY',accountScopeReviewed:true,freeOnly:true,noPaidFallback:true,approvalCurrent:true,resetVerified:true,scope:'SHARED_ACCOUNT',coveredOperations:['getStockPriceInfo_V3','getETFPriceInfo_V3'],limit:10,used:9,reserved:0,costPerRequest:1,observedAt:now,windowStartAt:'2026-12-29T00:00:00.000Z',resetAt:after};
const input=(symbol='003280',patch={},other={})=>({kind:'stock',symbol,date:'20261224',now,evidence:{...base,...patch},...other});

const dir=mkdtempSync(join(tmpdir(),'fsc-test-'));
try{
 const path=join(dir,'test.fsc-research.sqlite');
 let j=open(path);
 const x=await j.hold(input());assert.equal(x.status,'SANDBOX_RESERVED');
 assert.throws(()=>open(path));
 await j.close();
 j=open(path);
 assert.equal((await j.hold(input())).reason,'DUPLICATE_REQUEST');
 assert.equal((await j.hold(input('329200'))).reason,'POOL_EXHAUSTED');
 assert.equal((await j.settle({requestId:x.requestId,now,outcome:'TIMEOUT'})).status,'SANDBOX_UNCERTAIN');
 await j.close();
 j=open(path);
 assert.equal((await j.hold(input('329200'))).reason,'RECONCILIATION_REQUIRED');
 await j.close();
 const db=new DatabaseSync(path);db.prepare("INSERT INTO journal(state,payload) VALUES('INTENT','{}')").run();db.close();
 j=open(path);assert.equal((await j.hold(input())).reason,'RECONCILIATION_REQUIRED');await j.close();
 console.log('Offline journal restart and incomplete intent checks passed');
}finally{rmSync(dir,{recursive:true,force:true});}
