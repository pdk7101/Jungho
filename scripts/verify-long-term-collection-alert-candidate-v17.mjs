import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {observeCollection,createCollectionAlertState} from '../long-term-collection-alert-candidate-v17.mjs';
import {evaluateWithDataStatus} from '../long-term-data-risk-status-candidate-v17.mjs';
import {createResearchRequestGate} from '../long-term-research-cost-guard-candidate-v17.mjs';
import {mountCollectionAlerts} from '../collection-alert-ui-v17.mjs';
import {validateKrResponse} from '../registry-krx-client-v17.mjs';
const source='US_DAILY',expectedDate='20261222',id='SCHD';
const previous={expectedDate:'20261221',bySymbol:{SCHD:{date:'20261221',close:20,status:'ready'}}};
const rate={expectedDate,bySymbol:{SCHD:{date:'20261221',close:20,status:'stale',collectionIssue:'rate_limited'}}};
const recovered={expectedDate,bySymbol:{SCHD:{date:expectedDate,close:21,status:'ready'}}};
const a=createCollectionAlertState();
assert.equal(a.update(source,{payload:previous}).notices.length,0);
assert.equal(a.update(source,{payload:rate}).popup.length,1);
assert.equal(a.snapshot().notices[0].lastVerifiedDate,'20261221');
assert.equal(a.acknowledge().popup.length,0);
assert.equal(a.snapshot().notices.length,1);
assert.equal(a.update(source,{payload:rate}).popup.length,0);
assert.equal(a.update(source,{payload:recovered}).notices.length,0);
assert.equal(a.update(source,{error:Error('Worker 응답 429')}).popup.length,1);
assert.equal(a.snapshot().notices[0].lastVerifiedDate,expectedDate);
assert.equal(observeCollection({source,payload:{expectedDate,bySymbol:{SCHD:{date:'20261221',close:20,status:'stale'}}}}).notice.reason,'data_incomplete');
assert.equal(observeCollection({source:'US_LIVE',payload:{bySymbol:{SCHD:{usd:30,collectionIssue:'rate_limited'}}}}).notice.reason,'rate_limited');
const kr=validateKrResponse({schema:'krx-dynamic-close-v17',realTime:false,asOfCandidate:expectedDate,byId:{},errors:[{status:429}]},{instruments:[{venue:'KOSPI',symbol:'000001'}]});
assert.equal(observeCollection({source:'KR',payload:kr}).notice.reason,'rate_limited');
let caught;try{createResearchRequestGate({profile:'KRX'});}catch(e){caught=e;}
assert.equal(caught.collectionAlert.reason,'free_capacity_unconfirmed');
const risk=evaluateWithDataStatus({symbol:'CONY',budgetKRW:10000,expected:expectedDate,bars:[{date:'20261221',close:5}],verifiedClose:false,calendarConfirmed:true});
assert.equal(risk.risk.risk,'high');assert.equal(risk.dataStatus,'historical_only');assert.equal(risk.allocation.baseKRW,0);assert.equal(risk.automaticOrder,false);
// Minimal DOM fixture exercises real mount, modal once, acknowledge, persistent banner and recovery.
class Element{
 constructor(tag){this.tagName=tag;this.children=[];this.events={};this.attrs={};this.open=false;this.hidden=false;this.style={};this.textContent='';}
 append(...c){this.children.push(...c);}
 replaceChildren(...c){this.children=c;}
 setAttribute(k,v){this.attrs[k]=v;}
 addEventListener(k,v){this.events[k]=v;}
 showModal(){this.open=true;this.openCount=(this.openCount||0)+1;}
 close(){this.open=false;}
}
const host=new Element('section'),doc={createElement:t=>new Element(t)};
const ui=mountCollectionAlerts(host,doc);
ui.observe(source,{payload:rate});
const [banner,details,dialog]=host.children;
assert.equal(dialog.open,true);assert.equal(dialog.openCount,1);
dialog.children[2].events.click();
assert.equal(dialog.open,false);assert.equal(host.hidden,false);assert.ok(banner.children[0].textContent.includes('20261221'));
ui.observe(source,{payload:rate});assert.equal(dialog.openCount,1);
details.events.click();assert.equal(dialog.open,true);
ui.observe(source,{payload:recovered});assert.equal(host.hidden,true);assert.equal(dialog.open,false);
ui.reportResearch(caught.collectionAlert);assert.equal(dialog.open,true);dialog.children[2].events.click();assert.equal(host.hidden,false);
ui.reportResearch(null);assert.equal(host.hidden,true);
ui.reportResearch({source:'RESEARCH',reason:'storage_cleanup_available',storage:{requiredBytes:30,reclaimableBytes:40}});
assert.equal(dialog.open,true);assert.ok(banner.children[0].textContent.includes('30 B'));assert.ok(banner.children[0].textContent.includes('40 B'));
dialog.children[2].events.click();assert.equal(host.hidden,false);ui.reportResearch(null);assert.equal(host.hidden,true);
// Forecast is independently displayed and does not replace an active restriction.
ui.reportStorageForecast({reason:'storage_forecast_warning',forecast:{usedPercent:82,freeBytes:180,daysToFull:5,horizonDays:7,measuredAt:1}});
assert.equal(dialog.open,false);assert.ok(banner.children[0].textContent.includes('82%'));assert.ok(banner.children[1].textContent.includes('분석 중단이나 데이터 삭제를 의미하지 않습니다'));
ui.reportStorageForecast({reason:'storage_forecast_critical',forecast:{usedPercent:95,freeBytes:50,daysToFull:1,horizonDays:7,measuredAt:2}});
assert.equal(dialog.open,true);
dialog.children[2].events.click();
ui.reportResearch({reason:'rate_limited'});assert.equal(dialog.open,true);
ui.reportStorageForecast(null);assert.equal(host.hidden,false);assert.ok(banner.children[0].textContent.includes('429'));
ui.reportResearch(null);assert.equal(host.hidden,true);
// Unified management notifications do not clear live or legacy research alerts.
ui.reportResearch({reason:'rate_limited'});
ui.reportManagement([{source:'RECOVERY_US',reason:'rate_limited'},{source:'RETENTION',reason:'storage_cleanup_available',storage:{requiredBytes:50,reclaimableBytes:120}}]);
assert.equal(dialog.open,true);assert.ok(banner.children.some(x=>x.textContent.includes('미국 자료 복구')));assert.ok(banner.children.some(x=>x.textContent.includes('50 B')));
ui.reportManagement([]);assert.equal(host.hidden,false);assert.ok(banner.children[0].textContent.includes('연구 자료 수집'));
ui.reportResearch(null);assert.equal(host.hidden,true);
// Worker candidate exposes only the explicit existing restriction marker, even on a stale or missing row.
const worker=readFileSync(new URL('../private-us-scheduled-worker-v17.js',import.meta.url),'utf8');
const api=new Function(worker.replace('export default {','const worker={')+'\nreturn {dailyPayload,cachedPayload,dailyContext};')();
const now=Date.parse('2026-12-23T09:00:00Z'),day=api.dailyContext(now);
assert.ok(day);
const daily=api.dailyPayload([id],{SCHD:{expected:day,error:'rate_limited',q:null}},now);
assert.equal(daily.bySymbol.SCHD.collectionIssue,'rate_limited');
const live=api.cachedPayload([id],{SCHD:{error:'upstream_429',quote:{symbol:id,usd:20,tradeAt:new Date(now).toISOString(),receivedAt:new Date(now).toISOString()}}},now);
assert.equal(live.bySymbol.SCHD.collectionIssue,'rate_limited');
console.log('PASS data restriction popup, acknowledgment, recovery, cached reference and independent risk warning');
