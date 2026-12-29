import assert from 'node:assert/strict';
import {mkdtempSync,mkdirSync,rmSync,readFileSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {randomUUID} from 'node:crypto';
import {initializeWitnessedFscJournal} from '../research/history-fsc-witnessed-journal.mjs';
import {rehearseFscSingleGap as run} from '../research/history-fsc-single-gap-rehearsal.mjs';
const now='2026-12-29T08:00:00.000Z',ms=Date.parse(now),resetAt=Date.parse('2026-12-30T00:00:00Z'),windowId='2026-12-29';
// Invented session sequence for tests; not actual exchange sessions or financial evidence.
const sessions={},dates=[];
for(let i=0;i<252;i++){const d=new Date(Date.UTC(2026,11,24)-i*86400000).toISOString().slice(0,10).replaceAll('-','');sessions[d]={open:540,ready:960};dates.unshift(d);}
const target={symbol:'003280',date:'20261224',kind:'stock'};
const gap={calendar:{verified:true,source:'synthetic calendar',sessions},expected:'20261224',inventoryVerified:true,inventorySource:'synthetic inventory',instruments:[{symbol:target.symbol,listingVerified:true,listingDate:dates[0],dates:dates.slice(0,-1)}]};
const registry=[{symbol:target.symbol,venue:'KOSPI',verified:true}];
const rights=['personal-analysis','automated-collection','storage'].map(scope=>({provider:'FSC_DATA_GO_KR',scope,reviewed:true,allowed:true,evidenceRef:'synthetic fixture',validFrom:'2026-12-28',validUntil:'2026-12-30'}));
const fscEvidence={sourceKind:'AUTHENTICATED_PROVIDER_USAGE',independentlyReviewed:true,exactCounter:true,allConsumersIncluded:true,reservationsReviewed:true,provider:'FSC_DATA_GO_KR',bindingName:'DATA_GO_KR_SERVICE_KEY',accountScopeReviewed:true,freeOnly:true,noPaidFallback:true,approvalCurrent:true,resetVerified:true,scope:'SHARED_ACCOUNT',coveredOperations:['getStockPriceInfo_V3','getETFPriceInfo_V3'],limit:10,used:9,reserved:0,costPerRequest:1,observedAt:now,windowStartAt:'2026-12-29T00:00:00.000Z',resetAt:'2026-12-30T00:00:00.000Z'};
const dim={limit:1000,used:700,reserved:100,costPerRow:2};
const account={estimate:{status:'ANALYTICS_ESTIMATE',windowId,queriedThrough:ms,reads:720,writes:750,verified:false,executionAuthorized:false},quota:{verified:true,freeOnly:true,source:'synthetic',accountWide:true,overheadVerified:true,windowId,observedAt:ms,resetAt,reads:{...dim},writes:{...dim},workerRequests:{...dim}},storage:{verified:true,source:'synthetic',observedAt:ms,account:{...dim},database:{...dim}}};
const dir=mkdtempSync(join(tmpdir(),'fsc-gap-'));
let count=0;
function locked(r){assert.equal(r.executionAuthorized,false);assert.equal(r.storageAuthorized,false);assert.equal(r.deploymentAuthorized,false);assert.equal(r.backtestReady,false);assert.equal(r.providerCalls,0);assert.equal(r.productionWrites,0);assert.deepEqual(r.orders,[]);}
async function scenario(name,fn){
 const root=join(dir,String(count));mkdirSync(root);for(const d of ['data','anchor','trust'])mkdirSync(join(root,d));
 const journal={journalPath:join(root,'data','a.fsc-research.sqlite'),anchorPath:join(root,'anchor','a.fsc-anchor.sqlite'),witnessPath:join(root,'trust','a.fsc-witness.json'),enrollmentId:randomUUID()};
 writeFileSync(journal.witnessPath,JSON.stringify({version:1,enrollmentId:journal.enrollmentId,journal:journal.journalPath,anchor:journal.anchorPath,phase:'NEW',generation:0,pair:null}),{flag:'wx'});
 await initializeWitnessedFscJournal(journal);
 await fn({mode:'synthetic',rehearsalApproved:true,now,settlementAt:now,outcome:'CONFIRMED',gap,target,registry,rights,fscEvidence,account,journal});
 count++;console.log('PASS '+name);
}
async function denied(name,patch,stage){
 await scenario(name,async input=>{const before=readFileSync(input.journal.witnessPath);const r=await run({...input,...patch});locked(r);assert.equal(r.status,'WAIT');assert.equal(r.stage,stage);assert.equal(r.simulatedReservation,false);assert.deepEqual(readFileSync(input.journal.witnessPath),before);});
}
try{
 await denied('live mode locked',{mode:'historical'},'APPROVAL');
 await denied('missing rehearsal approval',{rehearsalApproved:false},'APPROVAL');
 await denied('invalid settlement time',{settlementAt:'2026-12-29T07:00:00.000Z'},'INPUT');
 await denied('future inventory forbidden',{gap:{...gap,expected:'20261229'}},'INPUT');
 await denied('unverified inventory',{gap:{...gap,inventoryVerified:false}},'GAP');
 await denied('already complete inventory',{gap:{...gap,instruments:[{...gap.instruments[0],dates}]}},'GAP');
 await denied('more than one gap',{gap:{...gap,instruments:[{...gap.instruments[0],dates:dates.slice(0,-2)}]}},'GAP');
 await denied('wrong target',{target:{...target,symbol:'329200'}},'GAP');
 await denied('wrong operation for venue',{target:{...target,kind:'etf'}},'REQUEST');
 await denied('missing storage right',{rights:rights.slice(0,2)},'RIGHTS');
 await denied('unknown free FSC counter',{fscEvidence:null},'FSC_QUOTA');
 await denied('free FSC exhausted',{fscEvidence:{...fscEvidence,used:10}},'FSC_QUOTA');
 await denied('screen estimate alone is insufficient',{account:{...account,quota:null}},'ACCOUNT_STORAGE');
 await denied('analytics veto',{account:{...account,estimate:{...account.estimate,writes:1000}}},'ACCOUNT_STORAGE');
 await scenario('full rehearsal and restart duplicate prevention',async input=>{
  const r=await run(input);locked(r);assert.equal(r.status,'REHEARSAL_COMPLETED');assert.equal(r.simulatedReservation,true);assert.equal(r.simulatedSettlement,true);
  const duplicate=await run(input);locked(duplicate);assert.equal(duplicate.stage,'RESERVATION');assert.equal(duplicate.reason,'DUPLICATE_REQUEST');
 });
 await scenario('uncertain outcome freezes witness',async input=>{
  const r=await run({...input,outcome:'TIMEOUT'});locked(r);assert.equal(r.stage,'SETTLEMENT');assert.equal(r.simulatedReservation,true);assert.equal(r.simulatedSettlement,false);
  assert.equal(JSON.parse(readFileSync(input.journal.witnessPath)).phase,'PENDING');const again=await run(input);locked(again);assert.equal(again.stage,'JOURNAL');
 });
 await scenario('rejected outcome never refunds simulated reservation',async input=>{
  const r=await run({...input,outcome:'REJECTED'});locked(r);assert.equal(r.status,'REHEARSAL_COMPLETED');
  const next={...input,target:{...target,symbol:'329200'},registry:[{symbol:'329200',venue:'KOSPI',verified:true}],gap:{...gap,instruments:[{...gap.instruments[0],symbol:'329200'}]}};
  const denied=await run(next);locked(denied);assert.equal(denied.reason,'POOL_EXHAUSTED');
 });
 await scenario('synthetic ETF path remains offline',async input=>{
  const r=await run({...input,target:{...target,kind:'etf'},registry:[{...registry[0],venue:'KRX-ETF'}]});locked(r);assert.equal(r.status,'REHEARSAL_COMPLETED');
 });
 console.log(count+' new single-gap integration scenarios passed, no live API or D1 calls');
}finally{rmSync(dir,{recursive:true,force:true});}
