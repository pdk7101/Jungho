import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {DatabaseSync} from 'node:sqlite';
import {openFscResearchJournal as open} from '../research/history-fsc-research-journal.mjs';
const now='2026-12-29T08:00:00.000Z', before='2026-12-29T23:59:59.000Z', after='2026-12-30T00:00:00.000Z';
const base={sourceKind:'AUTHENTICATED_PROVIDER_USAGE',independentlyReviewed:true,exactCounter:true,allConsumersIncluded:true,reservationsReviewed:true,provider:'FSC_DATA_GO_KR',bindingName:'DATA_GO_KR_SERVICE_KEY',accountScopeReviewed:true,freeOnly:true,noPaidFallback:true,approvalCurrent:true,resetVerified:true,scope:'SHARED_ACCOUNT',coveredOperations:['getStockPriceInfo_V3','getETFPriceInfo_V3'],limit:10,used:9,reserved:0,costPerRequest:1,observedAt:now,windowStartAt:'2026-12-29T00:00:00.000Z',resetAt:after};
const input=(symbol='003280',patch={},other={})=>({kind:'stock',symbol,date:'20261224',now,evidence:{...base,...patch},...other});


const dir=mkdtempSync(join(tmpdir(),'fsc-corruption-'));
try{
 for(const [i,sql] of [
 "UPDATE journal SET payload='invalid json' WHERE state='RESULT'",
 "UPDATE journal SET payload='{}' WHERE state='RESULT'",
 "UPDATE journal SET state='UNKNOWN' WHERE state='INTENT'",
 "DELETE FROM journal WHERE state='RESULT'"
 ].entries()){
 const path=join(dir,i+'.fsc-research.sqlite');
 let j=open(path);assert.equal((await j.hold(input())).status,'SANDBOX_RESERVED');await j.close();
 const db=new DatabaseSync(path);db.exec(sql);db.close();
 j=open(path);const r=await j.hold(input('329200'));assert.equal(r.reason,'RECONCILIATION_REQUIRED');assert.equal(r.executionAuthorized,false);assert.equal(r.providerCalls,0);await j.close();
 }
 console.log('Four synthetic corruption and incomplete-write scenarios passed');
}finally{rmSync(dir,{recursive:true,force:true});}
