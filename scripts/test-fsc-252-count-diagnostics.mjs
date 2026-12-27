// IEUM INVEST | Owner: 박정호; AI assistant: 이음.
import assert from 'node:assert/strict';
import {validate,targets,datesFromFixture,classifyMissingSessions} from './probe-public-data-kr-252.mjs';
const dates=await datesFromFixture(),t=targets[0];
const rows=dates.map(basDt=>({basDt,srtnCd:t.code,mkp:'100',hipr:'110',lopr:'90',clpr:'105',trqu:'1000'}));
const check=(item,totalCount,numOfRows=252,pageNo=1)=>validate({response:{header:{resultCode:'00'},body:{items:{item},totalCount,numOfRows,pageNo}}},t,dates);
assert.equal(check(rows,252).ok,true);
assert.deepEqual(check(rows.slice(0,100),252,100).counts,{expected:252,returned:100,total:252,pageSize:100,page:1,missingExpected:152});
assert.equal(check(rows.slice(0,251),251).counts.missingExpected,1);
assert.equal(check(rows,253).counts.total,253);
assert.equal(check([], 'secret-like-invalid-value').counts.total,null);
assert.equal(check([rows[0],rows[0]],2).counts.missingExpected,251);
assert.equal(check(rows[0],1).counts.returned,1);
assert.equal(check([],0,-1,'invalid').counts.pageSize,null);
assert.equal(check([],0,-1,'invalid').counts.page,null);
console.log('PASS FSC count diagnostics: 9 offline assertions; zero API requests');

assert.deepEqual(check(rows.slice(1),251).missingDates,[dates[0]]);
assert.deepEqual(check(rows.slice(0,251),251).missingDates,[dates.at(-1)]);
assert.deepEqual(check(rows.filter((_,i)=>i!==125),251).missingDates,[dates[125]]);
assert.deepEqual(check([{...rows[0],basDt:'secret-like-invalid-value'}],1).missingDates,dates);
console.log('PASS FSC missing-date diagnostics: 4 offline assertions; zero API requests');

assert.equal(classifyMissingSessions(dates,[dates.at(-1)]),'latest sessions missing');
assert.equal(classifyMissingSessions(dates,dates.slice(-2)),'latest sessions missing');
assert.equal(classifyMissingSessions(dates,[dates[0]]),'historical or mixed gaps');
assert.equal(classifyMissingSessions(dates,[dates[125],dates.at(-1)]),'historical or mixed gaps');
assert.equal(classifyMissingSessions(dates,dates),'historical or mixed gaps');
assert.equal(classifyMissingSessions(dates,[]),'unknown');
assert.equal(classifyMissingSessions(dates,['invalid']),'unknown');
assert.equal(classifyMissingSessions(dates,[dates.at(-1),dates.at(-1)]),'unknown');
console.log('PASS FSC gap location: 8 offline assertions; zero API requests');

const {reviewFreshness}=await import('./fsc-freshness-review.mjs');
const f={gapLocation:'latest sessions missing',nowMs:100,publicationDueMs:200,deadlineVerified:true};
for(const [input,status] of [[f,'awaiting-publication'],[{...f,nowMs:200},'publication-overdue'],[{...f,nowMs:201},'publication-overdue'],[{...f,deadlineVerified:false},'deadline-unverified'],[{...f,publicationDueMs:null},'deadline-unverified'],[{...f,nowMs:NaN},'deadline-unverified'],[{...f,gapLocation:'historical or mixed gaps'},'historical-gap'],[{},'unknown']])assert.deepEqual(reviewFreshness(input),{status,analysisReady:false});
console.log('PASS FSC freshness review: 8 offline assertions; zero API requests');

const w={gapLocation:'latest sessions missing',publicationEarliestMs:200,windowVerified:true,nowMs:199};
for(const [input,status] of [[w,'awaiting-publication'],[{...w,nowMs:200},'publication-window-open'],[{...w,nowMs:999},'publication-window-open'],[{...w,windowVerified:false},'deadline-unverified'],[{...w,nowMs:300,deadlineVerified:true,publicationDueMs:300},'publication-overdue'],[{...w,deadlineVerified:true,publicationDueMs:100},'deadline-unverified']])assert.deepEqual(reviewFreshness(input),{status,analysisReady:false});
console.log('PASS FSC publication window: 6 offline assertions; zero API requests');

const {indicatorReadiness}=await import('./history-indicator-readiness.mjs');
const ready=n=>indicatorReadiness({sessions:n,continuityVerified:true});
for(const [key,n] of Object.entries({sma5:5,sma20:20,sma60:60,sma200:200,rsi14:15,sma200Slope5:205,drawdown252:252})){
 assert.equal(ready(n-1).indicators[key].ready,false);assert.equal(ready(n-1).indicators[key].missing,1);assert.equal(ready(n).indicators[key].ready,true);
}
assert.equal(ready(252).analysisReady,false);
for(const input of [{sessions:252},{sessions:-1,continuityVerified:true},{sessions:NaN,continuityVerified:true}])assert.ok(Object.values(indicatorReadiness(input).indicators).every(x=>!x.ready&&x.missing===null));
console.log('PASS indicator history readiness: seven boundary groups and four safety cases');

const {partialPriceMetrics}=await import('../research/partial-price-metrics.mjs');
const partial=(n,price=i=>100+i)=>{const sessions=dates.slice(-n);return {sessions,expected:sessions.at(-1),evidenceConfirmed:true,bars:sessions.map((date,i)=>({date,close:price(i)}))}};
const m40=partialPriceMetrics(partial(40));assert.equal(m40.metrics.sma5,137);assert.equal(m40.metrics.sma20,129.5);assert.equal(m40.metrics.sma60,null);assert.equal(m40.metrics.rsi14,100);assert.equal(m40.analysisReady,false);
assert.ok(Math.abs(partialPriceMetrics(partial(205)).metrics.sma200Slope5-1)<1e-9);assert.equal(partialPriceMetrics(partial(204)).metrics.sma200Slope5,null);
assert.equal(partialPriceMetrics(partial(252,()=>100)).metrics.rsi14,50);assert.equal(partialPriceMetrics(partial(252,i=>300-i)).metrics.rsi14,0);assert.ok(Math.abs(partialPriceMetrics(partial(252,i=>300-i)).metrics.drawdown252-(49/300-1)*100)<1e-9);
const bad=partial(40);bad.bars[0].date=bad.bars[1].date;assert.equal(partialPriceMetrics(bad).metrics,null);assert.equal(partialPriceMetrics({...partial(40),evidenceConfirmed:false}).metrics,null);
console.log('PASS partial price metrics: 12 assertions; no live data or trading signals');

const {horizonPriceDirection}=await import('../research/horizon-price-direction.mjs');
for(const [horizon,n] of [['short',25],['medium',65],['long',205]]){
 const run=history=>horizonPriceDirection({horizon,history});
 assert.equal(run(partial(n)).direction,'BUY');assert.equal(run(partial(n,i=>300-i)).direction,'STOP');assert.equal(run(partial(n,()=>100)).direction,'WAIT');assert.equal(run(partial(n-1)).direction,'UNAVAILABLE');assert.equal(run(partial(n)).analysisReady,false);assert.deepEqual(run(partial(n)).orders,[]);
}
assert.equal(horizonPriceDirection({horizon:'income',history:partial(252)}).direction,'UNAVAILABLE');
console.log('PASS horizon price hypotheses: 19 assertions; no live signals or orders');

const {horizonProductReview}=await import('../research/horizon-product-review.mjs');
const fullHistory={market:'KR',expected:dates.at(-1),verifiedSessions:dates,evidenceConfirmed:true,bars:dates.map(date=>({date,open:100,high:101,low:99,close:100,volume:100}))};
const combined=(extra={})=>horizonProductReview({horizon:'long',type:'dividend',history:fullHistory,...extra});
assert.equal(combined().direction,'WAIT');assert.equal(combined({type:'unknown'}).direction,'UNAVAILABLE');assert.equal(combined({horizon:'income'}).reason,'INCOME_EVIDENCE');assert.equal(combined({horizon:'income',incomeEvidence:{reviewed:true,sustainable:false,financialRiskAcceptable:true}}).direction,'STOP');assert.equal(combined({horizon:'income',incomeEvidence:{reviewed:true,sustainable:true,financialRiskAcceptable:true}}).direction,'WAIT');assert.equal(combined().analysisReady,false);assert.deepEqual(combined().orders,[]);
console.log('PASS horizon product review: 7 assertions; synthetic only');

const {explainHorizonProduct}=await import('../research/horizon-product-explanation.mjs');
const explanation=explainHorizonProduct({horizon:'long',type:'dividend',history:fullHistory});assert.equal(explanation.direction,'WAIT');assert.equal(explanation.checks.length,8);assert.equal(explanation.metrics.ma200,100);assert.equal(explanation.priceDirection,'WAIT');assert.equal(explanation.analysisReady,false);assert.deepEqual(explanation.orders,[]);
const absent=explainHorizonProduct({});assert.equal(absent.direction,'UNAVAILABLE');assert.equal(absent.metrics,null);assert.deepEqual(absent.checks,[]);assert.equal(absent.summary,'필수 시세 또는 종목 유형 증거 부족');
console.log('PASS horizon product explanation: 10 assertions; synthetic only');

const {dashboardHorizonPreview,paintHorizonPreview}=await import('../research/dashboard-horizon-preview.mjs');
const previewInput={horizon:'long',type:'dividend',history:fullHistory};
assert.equal(dashboardHorizonPreview({input:previewInput}),null);assert.equal(dashboardHorizonPreview({preview:true,input:previewInput}),null);
const node=()=>({dataset:{},children:[],textContent:'',append(x){this.children.push(x)}});
const host=node();host.querySelector=()=>{const x=host.children.find(x=>x.dataset.horizonPreview);if(x)x.remove=()=>{host.children=host.children.filter(y=>y!==x)};return x};
const existing=node();host.append(existing);const doc={getElementById:()=>host,createElement:node};
assert.equal(paintHorizonPreview(doc),false);assert.equal(host.children.length,1);
const opts={preview:true,synthetic:true,input:previewInput};assert.equal(paintHorizonPreview(doc,opts),true);assert.equal(host.children.length,2);assert.ok(host.children[1].children.some(x=>x.textContent.includes('보류')));assert.equal(paintHorizonPreview(doc,opts),true);assert.equal(host.children.length,2);assert.equal(paintHorizonPreview(doc),false);assert.deepEqual(host.children,[existing]);assert.equal(dashboardHorizonPreview(opts).analysisReady,false);
console.log('PASS dashboard horizon preview: 12 assertions, synthetic DOM only');

const {ownerHorizonReview}=await import('../research/owner-horizon-review.mjs');
const ownerArgs={scope:'owner-private',now:new Date('2026-12-27T00:00:00Z'),records:[{provider:'synthetic',scope:'personal-analysis',allowed:true,reviewed:true,evidenceRef:'synthetic-test',validFrom:'2026-01-01',validUntil:'2027-01-01'}],instrument:{id:'KR:KRX-ETF:329200',market:'KR',type:'dividend'},expected:fullHistory.expected,horizon:'long',packet:{...fullHistory,provider:'synthetic',instrumentId:'KR:KRX-ETF:329200',identityReviewed:true,calendarReviewed:true,sourceReviewed:true,adjustmentReviewed:true,volumeReviewed:true}};
assert.equal(ownerHorizonReview(ownerArgs).status,'research-only');assert.equal(ownerHorizonReview({...ownerArgs,records:[]}).status,'blocked');assert.equal(ownerHorizonReview({...ownerArgs,scope:'public'}).status,'blocked');assert.equal(ownerHorizonReview({...ownerArgs,packet:{...ownerArgs.packet,adjustmentReviewed:false}}).reason,'evidence-unconfirmed');assert.equal(ownerHorizonReview({...ownerArgs,packet:{...ownerArgs.packet,instrumentId:'wrong'}}).reason,'identity-or-date');assert.equal(ownerHorizonReview(ownerArgs).analysisReady,false);assert.deepEqual(ownerHorizonReview(ownerArgs).orders,[]);
console.log('PASS owner horizon review: 7 synthetic assertions');

const {ownerHorizonBatch}=await import('../research/owner-horizon-batch.mjs');
const batchArgs={...ownerArgs,instruments:[ownerArgs.instrument],packets:[ownerArgs.packet],expectedByMarket:{KR:ownerArgs.expected}};
assert.equal(ownerHorizonBatch(batchArgs).rows[0].status,'research-only');assert.equal(ownerHorizonBatch({...batchArgs,packets:[]}).rows[0].reason,'missing-packet');assert.equal(ownerHorizonBatch({...batchArgs,packets:[ownerArgs.packet,ownerArgs.packet]}).rows[0].reason,'duplicate-packet');assert.equal(ownerHorizonBatch({...batchArgs,instruments:[ownerArgs.instrument,ownerArgs.instrument]}).reason,'registry-ambiguous');assert.equal(ownerHorizonBatch({...batchArgs,scope:'public'}).status,'blocked');assert.equal(ownerHorizonBatch(batchArgs).analysisReady,false);assert.deepEqual(ownerHorizonBatch(batchArgs).orders,[]);
console.log('PASS owner horizon batch: 7 synthetic assertions');

const {reviewProviderHistory,ownerProviderHorizonReview}=await import('../research/provider-history-intake.mjs');
const cacheInstrument={...ownerArgs.instrument,venue:'KRX-ETF',symbol:'329200',name:'Synthetic ETF',currency:'KRW'};
const ev=evidenceId=>({confirmed:true,evidenceId});
const makeKR=sessions=>({identity:cacheInstrument,asOf:sessions.at(-1),listingDate:sessions[0],expectedDates:sessions,batchId:'test-batch',
 calendar:ev('calendar-test'),identityEvidence:ev('identity-test'),
 entitlement:{...ev('entitlement-test'),provider:'KRX',freeOnly:true,privateUseAuthorized:true,observedOn:sessions[0],validThrough:sessions.at(-1)},
 kr:{endpoint:'KRX_ETF_DAILY',instrumentId:cacheInstrument.id,currency:'KRW',batchId:'test-batch',artifactId:'kr-test',priceBasis:'PUBLISHED_TRADE_PRICE',sessionBasis:'PROVIDER_DAILY',adjustment:'UNSPECIFIED',rows:sessions.map(BAS_DD=>({BAS_DD,ISU_CD:'329200',TDD_OPNPRC:'100',TDD_HGPRC:'101',TDD_LWPRC:'99',TDD_CLSPRC:'100',ACC_TRDVOL:'100'}))}});
const makeReview=(input,priceBasis,artifactIds)=>({evidenceId:'independent-test',reviewed:true,instrumentId:input.identity.id,provider:input.entitlement.provider,batchId:input.batchId,asOf:input.asOf,expected:input.expectedDates.at(-1),priceBasis,artifactIds,sessions:[...input.expectedDates],calendarEvidenceId:input.calendar.evidenceId,identityEvidenceId:input.identityEvidence.evidenceId,entitlementEvidenceId:input.entitlement.evidenceId,revisionReviewed:true,sessionCoverageReviewed:true,adjustmentReviewed:true,volumeReviewed:true});
const cachedArgs=(input,priceBasis,artifactIds)=>({scope:'owner-private',now:ownerArgs.now,records:[{...ownerArgs.records[0],provider:input.entitlement.provider}],instrument:input.identity,input,review:makeReview(input,priceBasis,artifactIds),expected:input.expectedDates.at(-1),horizon:'long'});
const krArgs=cachedArgs(makeKR(dates),'PUBLISHED_TRADE_PRICE_NO_ADJUSTMENT_NEEDED',['kr-test']);
const cacheRun=extra=>ownerProviderHorizonReview({...krArgs,...extra});
assert.equal(cacheRun().status,'research-only');assert.equal(cacheRun().result.direction,'WAIT');assert.equal(cacheRun().metrics.sma200,100);
assert.equal(cacheRun().analysisReady,false);assert.deepEqual(cacheRun().orders,[]);assert.equal(reviewProviderHistory(krArgs.input).bars,undefined);
assert.equal(cacheRun({scope:'public'}).status,'blocked');assert.equal(cacheRun({records:[]}).status,'blocked');
for(const review of [undefined,{...krArgs.review,artifactIds:['different']},{...krArgs.review,adjustmentReviewed:false},{...krArgs.review,priceBasis:'UNSPECIFIED'},{...krArgs.review,sessions:dates.slice(1)},{...krArgs.review,calendarEvidenceId:'different'}])assert.equal(cacheRun({review}).reason,'evidence-unconfirmed');
const gapInput=structuredClone(krArgs.input);gapInput.kr.rows.pop();assert.equal(cacheRun({input:gapInput}).reason,'MISSING_DATES');
const shortArgs=cachedArgs(makeKR(dates.slice(-40)),'PUBLISHED_TRADE_PRICE_NO_ADJUSTMENT_NEEDED',['kr-test']);
const shortResult=ownerProviderHorizonReview(shortArgs);assert.equal(shortResult.status,'blocked');assert.equal(shortResult.metrics.sma20,100);assert.equal(shortResult.metrics.sma200,null);
const usIdentity={id:'US:US:TEST',market:'US',venue:'US',symbol:'TEST',name:'Synthetic US',currency:'USD',type:'dividend'};
const usSessions=dates.slice(-40),etClock=new Intl.DateTimeFormat('en-US',{timeZone:'America/New_York',hour:'2-digit',hourCycle:'h23'});
const stamp=d=>[4,5].map(h=>d.slice(0,4)+'-'+d.slice(4,6)+'-'+d.slice(6)+'T0'+h+':00:00Z').find(t=>etClock.format(new Date(t))==='00');
const usSeries=(adjustment,price)=>({adjustment,endpoint:'ALPACA_V2_SINGLE',symbol:'TEST',instrumentId:usIdentity.id,currency:'USD',feed:'sip',timeframe:'1Day',sessionBasis:'PROVIDER_DAILY',batchId:'test-batch',artifactId:adjustment+'-test',asof:usSessions.at(-1),pages:[{requestToken:null,symbol:'TEST',next_page_token:null,bars:usSessions.map(d=>({t:stamp(d),o:price,h:price+1,l:price-1,c:price,v:100}))}]});
const usInput={...makeKR(usSessions),identity:usIdentity,raw:usSeries('raw',200),split:usSeries('split',100)};usInput.entitlement={...usInput.entitlement,provider:'ALPACA',feed:'sip'};delete usInput.kr;
const usArgs=cachedArgs(usInput,'SPLIT_ADJUSTED',['raw-test','split-test']);
const usOutput=ownerProviderHorizonReview(usArgs);assert.equal(usOutput.metrics.sma20,100);assert.equal(usOutput.diagnostics.changed.length,40);assert.equal(usOutput.analysisReady,false);
assert.equal(ownerProviderHorizonReview({...usArgs,review:{...usArgs.review,revisionReviewed:false}}).reason,'evidence-unconfirmed');
console.log('PASS cached provider to owner horizon: 22 synthetic assertions; no live input or orders');

const fscInput=makeKR(dates);
fscInput.entitlement.provider='FSC';
fscInput.fscCache={dataset:'15094806',instrumentId:cacheInstrument.id,currency:'KRW',batchId:fscInput.batchId,artifactId:'fsc-test',asof:fscInput.asOf,priceBasis:'PUBLISHED_TRADE_PRICE',sessionBasis:'PROVIDER_DAILY',response:{header:{resultCode:'00'},body:{totalCount:dates.length,pageNo:1,numOfRows:252,items:{item:dates.map(basDt=>({basDt,srtnCd:'329200',mkp:'100',hipr:'101',lopr:'99',clpr:'100',trqu:'100'}))}}}};
delete fscInput.kr;
const fscArgs=cachedArgs(fscInput,'PUBLISHED_TRADE_PRICE_NO_ADJUSTMENT_NEEDED',['fsc-test']);
assert.equal(ownerProviderHorizonReview(fscArgs).status,'research-only');
assert.equal(ownerProviderHorizonReview(fscArgs).metrics.sma200,100);
assert.equal(ownerProviderHorizonReview({...fscArgs,records:[]}).status,'blocked');
for(const mutate of [x=>x.fscCache.response.body.items.item.pop(),x=>x.fscCache.response.body.totalCount--,x=>x.fscCache.dataset='15094808',x=>x.fscCache.response.body.items.item[0].srtnCd='000000',x=>x.fscCache.response.body.items.item[0].hipr='1',x=>x.fscCache.response.body.pageNo=2]){
 const x=structuredClone(fscInput);mutate(x);assert.equal(ownerProviderHorizonReview({...fscArgs,input:x}).status,'blocked');
}
assert.equal(ownerProviderHorizonReview(fscArgs).analysisReady,false);
assert.deepEqual(ownerProviderHorizonReview(fscArgs).orders,[]);
const fscStock=structuredClone(fscInput);fscStock.identity={...cacheInstrument,id:'KR:KOSPI:003280',venue:'KOSPI',symbol:'003280',type:'equity'};fscStock.fscCache.instrumentId=fscStock.identity.id;fscStock.fscCache.dataset='15094808';for(const row of fscStock.fscCache.response.body.items.item)row.srtnCd='003280';
assert.equal(ownerProviderHorizonReview(cachedArgs(fscStock,'PUBLISHED_TRADE_PRICE_NO_ADJUSTMENT_NEEDED',['fsc-test'])).status,'research-only');
console.log('PASS FSC cached intake: 12 synthetic assertions');
