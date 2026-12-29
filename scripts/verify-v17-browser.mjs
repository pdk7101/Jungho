import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {createServer} from 'node:http';
import {spawn} from 'node:child_process';
import path from 'node:path';
const root=path.resolve('v17-validation-bundle/preview');
const checks={
 'index.html':`const $=id=>document.getElementById(id);
 const brand=document.querySelector('.ieum-brand img');
 if(!brand||!brand.complete||brand.naturalWidth!==1248||brand.naturalHeight!==1248)throw Error('approved brand SVG missing');
 if(!$('v17-auto-status')||!$('v17-unified-panel')||!$('v17-unified-payout'))throw Error('integrated dashboard missing');
 if(!$('portfolio-sync-panel')||$('dashboard-settings').open)throw Error('sync or collapsed settings missing');
 if(!window.ISA_ACCOUNT_SUMMARY||!window.ISA_SHARED_QUOTES)throw Error('existing modules not initialized');
 // Full dashboard (not the readonly preview) uses direction-only badges,
 // including after legacy cards are rendered again. No verified data => wait.
 const checkDirections=()=>{
  const badges=[...document.querySelectorAll('#funds .fund[data-id] .status')];
  if(badges.length!==6||badges.some(b=>b.textContent.trim()!=='보류'))throw Error('production direction-only fail-closed badges');
  if(!$('plan').textContent.includes('종목·수량·예산 직접 선택')||!$('plan').textContent.includes('실제 주문 아님'))throw Error('production direction-only plan missing');
 };
 checkDirections();
 const checkPendingKR=()=>{
  const bands=[...document.querySelectorAll('#funds .fund .v17-kr-price-band')];
  if(bands.length!==6||bands.some(b=>!b.textContent.includes('가격별 판단 구간 · 확인 대기')||b.querySelector('svg')))throw Error('missing-evidence KR cards hide or invent price bands');
 };
 checkPendingKR();
 const krFixture=Object.fromEntries([...document.querySelectorAll('#funds .fund')].map(card=>[card.dataset.id,{type:'wait',reason:'synthetic verified',band:{price:9000,ma5:9100,ma20:9200,avg:9500,edges:[8500,9500],classify:p=>p<8500?'wait':p<=9500?'buy':'wait',date:'20261224'}}]));
 window.__testKRSignalCards(document,{expected:'20261224',rows:krFixture});
 if(document.querySelectorAll('#funds .v17-kr-price-band svg').length!==6)throw Error('six verified domestic price bands missing');
 window.__testKRSignalCards(document,null);checkPendingKR();
 const previewCard=$('funds').querySelector('.fund'),legacyBadge=previewCard.querySelector('.status'),legacyText=legacyBadge.textContent;
 const previewInput={preview:true,holding:{id:'synthetic-account',instrumentId:'synthetic-instrument'},technical:{instrumentId:'synthetic-instrument',direction:'BUY',researchOnly:true,evidenceStatus:'VERIFIED_INPUT'},policy:{holdingId:'synthetic-account',confirmed:true,paused:true,capBlocked:false,scheduleBlocked:false,linkedBlocked:false}};
 for(const theme of ['#ffffff','#172033']){
  const host=document.createElement('div');host.style.background=theme;previewCard.append(host);
  window.__testTechnicalPreview(document,host,previewInput);window.__testTechnicalPreview(document,host,previewInput);
  const signal=host.querySelector('[data-research-technical-signal]');
  if(!signal||signal.textContent!=='매수'||getComputedStyle(signal).borderInlineStartColor!=='rgb(37, 99, 235)'||!host.textContent.includes('자동매수 중지 유지')||host.querySelectorAll('[data-ieum-technical-preview]').length!==1)throw Error('technical preview signal or policy');
  if(document.documentElement.scrollWidth>innerWidth+2)throw Error('technical preview overflow');
  window.__testTechnicalPreview(document,host,{preview:false});if(host.children.length)throw Error('technical preview cleanup');host.remove();
 }
 if(previewCard.querySelector('.status')!==legacyBadge||legacyBadge.textContent!==legacyText)throw Error('legacy badge changed');
 const closeHost=$('v17-close-readiness');
 if(!closeHost||closeHost.querySelector('[data-research-collection-alerts]'))throw Error('research preview not disabled by default');
 const existing=closeHost.textContent;
 const fixture={mode:'RESEARCH_ONLY',productionEnabled:false,alerts:[{severity:'CRITICAL',message:'Synthetic close missing',action:'Hold analysis'}]};
 window.__testResearchAlerts(document,fixture,{preview:true});
 window.__testResearchAlerts(document,fixture,{preview:true});
 if(closeHost.querySelectorAll('[data-research-collection-alerts]').length!==1||!closeHost.textContent.includes(existing))throw Error('research alert duplication or existing content lost');
 if(document.documentElement.scrollWidth>window.innerWidth+2)throw Error('research alert horizontal overflow');
 window.__testResearchAlerts(document,fixture,{preview:false});
 if(closeHost.querySelector('[data-research-collection-alerts]')||closeHost.textContent!==existing)throw Error('research alert cleanup failed');
 window.ISA_KR_APP.renderCards();
 checkDirections();
 const hub=$('v17-management-hub'),settings=$('dashboard-settings'),group=$('v17-payout-inputs');
 const advanced=$('v17-advanced-settings');
 if(!advanced||advanced.open||advanced.parentElement!==settings)throw Error('advanced settings must be collapsed');
 const dailyIds=[...settings.querySelectorAll(':scope > details')].map(n=>n.id);
 if(dailyIds.sort().join(',')!==['holdings-settings','v17-payout-inputs','portfolio-sync-panel','v17-advanced-settings'].sort().join(','))throw Error('unexpected daily settings menu: '+dailyIds.join(','));
 const advancedIds=['toss-broker-config','krx-last-status','krx-private-config','personal-us-live','cap-settings','watch-budget-settings'];
 for(const id of advancedIds){const n=$(id);if(!n||n.parentElement!==advanced||n.open||document.querySelectorAll('#'+id).length!==1)throw Error('advanced control lost or duplicated: '+id);}
 $('account-connect-broker').click();
 if(!settings.open||!advanced.open||!$('toss-broker-config').open)throw Error('broker setup shortcut cannot open nested advanced settings');
 $('toss-broker-config').open=false;advanced.open=false;settings.open=false;
 const statusFold=$('v17-status-fold'),refFold=$('v17-reference-fold');
 if(!statusFold||!refFold||statusFold.open||refFold.open||!statusFold.contains($('v17-auto-status'))||!refFold.contains($('v17-extension'))||$('v17-unified-panel').open)throw Error('compact daily layout missing or diagnostics expanded');
 statusFold.open=true;refFold.open=true;
 if(!$('v17-auto-repair')||!$('v17-unified-refresh'))throw Error('diagnostic controls removed');
 statusFold.open=false;refFold.open=false;
 const density=$('v17-card-density'),main=$('account-summary').closest('main');
 if(!density||!main.classList.contains('v17-compact-cards'))throw Error('compact card view missing');
 const card=$('funds').querySelector('.fund');
 const code=card.querySelector('.v17-fund-code'),price=card.querySelector('.v17-fund-price'),badge=card.querySelector('.status');
 if(!code||!price||!badge||getComputedStyle(code).display!=='none'||!badge.closest('.v17-fund-heading')||!badge.closest('.v17-fund-heading').querySelector('.title'))throw Error('compact card direction or code layout failed');
 density.click();if(main.classList.contains('v17-compact-cards')||density.getAttribute('aria-pressed')!=='true')throw Error('expand card details failed');
 if(getComputedStyle(code).display==='none'||!badge.closest('.v17-fund-heading'))throw Error('full card detail not restored');
 density.click();if(!main.classList.contains('v17-compact-cards')||density.getAttribute('aria-pressed')!=='false')throw Error('collapse card details failed');
 checkDirections();
 for(const card of document.querySelectorAll('#us-cards .us-card')){const action=card.querySelector('.us-card-signal-action');if(!action||!action.closest('.v17-us-title')||!['매수','중지','보류'].includes(action.textContent.trim()))throw Error('US heading direction missing');}

 if(!hub||!group||!hub.contains(settings)||!(hub.compareDocumentPosition($('account-summary'))&Node.DOCUMENT_POSITION_FOLLOWING))throw Error('management hub not above account totals');
 for(const id of ['positions','toss-domestic-positions','us-krw-editor','toss-other-us-positions','kr-dividend-panel','us-distribution-details','account-dividend-edit','portfolio-sync-panel','account-edit']){
  if(document.querySelectorAll('#'+id).length!==1||!hub.contains($(id)))throw Error('editor not uniquely retained: '+id);
 }
 if(!group.contains($('kr-dividend-panel'))||!group.contains($('us-distribution-details'))||!group.contains($('account-dividend-edit')))throw Error('payout editors not grouped');
 if(hub.querySelectorAll('a[href="./registry-preview-v17.html"]').length!==1||document.querySelectorAll('a[href="./registry-preview-v17.html"]').length!==1)throw Error('registry link duplicated');
 hub.querySelector('button[aria-controls="holdings-settings"]').click();
 if(settings.open||!$('holdings-settings').open||$('holdings-settings').hidden||settings.contains($('holdings-settings')))throw Error('holding shortcut failed');
 const qty=$('positions').querySelector('input[data-pos="reit"][data-kind="qty"]');
 const avg=$('positions').querySelector('input[data-pos="reit"][data-kind="avg"]');
 qty.value='2';qty.dispatchEvent(new Event('change'));avg.value='4000';avg.dispatchEvent(new Event('change'));
 const holding=JSON.parse(localStorage.getItem('isa-private-positions-v1')).reit;
 if(holding.qty!==2||holding.avg!==4000)throw Error('existing quantity and average save lost');
 hub.querySelector('button[aria-controls="v17-payout-inputs"]').click();
 if(!group.open||group.hidden||settings.open||$('holdings-settings').open)throw Error('payout shortcut failed');
 $('kr-dividend-panel').open=true;$('kr-div-symbol').value='kiwoom:reit';$('kr-div-date').value='2026-01-02';$('kr-div-net').value='123';$('kr-div-save').click();
 if(!JSON.parse(localStorage.getItem('isa-kr-distribution-ledger-v1')).some(x=>x.symbol==='kiwoom:reit'&&x.net===123))throw Error('Korean payout save lost');
 $('kr-div-net').value='123';$('kr-div-save').click();
 if(JSON.parse(localStorage.getItem('isa-kr-distribution-ledger-v1')).filter(x=>x.symbol==='kiwoom:reit'&&x.date==='2026-01-02').length!==1)throw Error('duplicate Korean payout');
 $('us-distribution-details').open=true;$('us-distribution-ticker').value='cony';$('us-distribution-date').value='2026-01-02';$('us-dist-net').value='456';$('us-dist-add').click();
 if(!JSON.parse(localStorage.getItem('isa-us-distributions-krw-v1')).some(x=>x.id==='cony'&&x.net===456))throw Error('US payout save lost');
 $('us-dist-net').value='456';$('us-dist-add').click();
 if(JSON.parse(localStorage.getItem('isa-us-distributions-krw-v1')).filter(x=>x.id==='cony'&&x.date==='2026-01-02').length!==1)throw Error('duplicate US payout');

 // Rejected duplicate entries intentionally remain in legacy input fields.
 // Clear these synthetic drafts before exercising the unified entry.
 $('kr-div-net').value='';$('us-dist-net').value='';
 const common=$('v17-receipt-symbol'),result=$('v17-receipt-result'),current=$('v17-receipt-current');
 if(!group.contains($('v17-receipt-entry'))||common.options.length!==20)throw Error('unified receipt entry missing account symbols');
 const receipt=(symbol,date,net)=>{
  common.value=symbol;common.dispatchEvent(new Event('change'));
  $('v17-receipt-date').value=date;$('v17-receipt-net').value=String(net);$('v17-receipt-save').click();
 };
 const original=window.ISA_ACCOUNT_SUMMARY.getDividends().all;
 receipt('kiwoom:reit','2026-01-03',77);
 if(window.ISA_KR_DIVIDENDS.getNet('kiwoom:reit').amount!==200||!current.textContent.includes('200원'))throw Error('unified Kiwoom cumulative mismatch');
 if(!document.querySelector('#funds [data-id="reit"] .kr-div-card-line')?.textContent.includes('200원'))throw Error('Kiwoom card not updated');
 receipt('toss:treit','2026-01-03',321);
 if(window.ISA_KR_DIVIDENDS.getNet('toss:treit').amount!==321||!document.querySelector('[data-toss-div-card="treit"] .kr-div-card-line')?.textContent.includes('321원'))throw Error('Toss domestic card not updated');
 receipt('us:cony','2026-01-03',44);
 if(window.ISA_US_KRW.netDividend('cony').amount!==500||!current.textContent.includes('500원'))throw Error('US cumulative mismatch');
 if(![...document.querySelectorAll('#us-cards .us-card-dividend')].some(n=>n.textContent.includes('500원')))throw Error('US card not updated');
 if(window.ISA_ACCOUNT_SUMMARY.getDividends().all!==original+442)throw Error('account total increment mismatch');
 receipt('us:cony','2026-01-03',44);
 if(!result.textContent.includes('중복')||window.ISA_US_KRW.netDividend('cony').amount!==500||window.ISA_ACCOUNT_SUMMARY.getDividends().all!==original+442)throw Error('unified duplicate not prevented');
 receipt('kiwoom:reit','2026-01-03',88);
 if(window.ISA_KR_DIVIDENDS.getNet('kiwoom:reit').amount!==200)throw Error('same date overwrite');
 // An existing cumulative baseline includes the earlier receipt. The card
 // must only add a later payment, even if historical rows are retained.
 $('kr-div-symbol').value='kiwoom:reit';$('kr-div-symbol').dispatchEvent(new Event('change'));
 $('kr-div-baseline').value='1000';$('kr-div-baseline-date').value='2026-01-03';$('kr-div-baseline-save').click();
 if(window.ISA_KR_DIVIDENDS.getNet('kiwoom:reit').amount!==1000)throw Error('historical receipt double count');
 receipt('kiwoom:reit','2026-01-04',50);
 if(window.ISA_KR_DIVIDENDS.getNet('kiwoom:reit').amount!==1050||!document.querySelector('#funds [data-id="reit"] .kr-div-card-line')?.textContent.includes('1,050원'))throw Error('opening balance plus new receipt card mismatch');

 const preSPCX=window.ISA_ACCOUNT_SUMMARY.getDividends().all;
 if(window.ISA_US_KRW.netDividend('spacex')!==null||!$('us-other-holding-card').textContent.includes('미입력'))throw Error('SPCX missing payout must not be assumed zero');
 receipt('us:spacex','2026-01-04',99);
 if(window.ISA_US_KRW.netDividend('spacex').amount!==99||!$('us-other-holding-card').querySelector('.us-card-dividend')?.textContent.includes('99원'))throw Error('SPCX receipt card mismatch');
 if(window.ISA_ACCOUNT_SUMMARY.getDividends().all!==preSPCX+99)throw Error('SPCX account payout mismatch');
 receipt('us:spacex','2026-01-04',99);
 if(!result.textContent.includes('중복')||window.ISA_ACCOUNT_SUMMARY.getDividends().all!==preSPCX+99)throw Error('SPCX duplicate payout');

 // Invalid inputs and an unsaved detailed form must never mutate either ledger
 // or the existing holding basis through the unified mobile entry.
 const ledgerKeys=['isa-kr-distribution-ledger-v1','isa-us-distributions-krw-v1','isa-private-positions-v1','isa-us-holdings-v1'];
 const snapshot=()=>JSON.stringify(ledgerKeys.map(k=>localStorage.getItem(k)));
 const unchanged=snapshot();
 receipt('us:cony','2026-01-05',-1);
 if(snapshot()!==unchanged)throw Error('negative receipt mutated records');
 receipt('kiwoom:reit','2099-01-01',100);
 if(snapshot()!==unchanged)throw Error('future receipt mutated records');
 $('kr-div-net').value='333';
 receipt('kiwoom:reit','2026-01-05',100);
 if(snapshot()!==unchanged||$('kr-div-net').value!=='333'||!result.textContent.includes('저장하지 않은'))throw Error('unsaved detail entry not protected');
 $('kr-div-net').value='';
 $('v17-receipt-reinvest').value='101';
 receipt('kiwoom:reit','2026-01-05',100);
 if(snapshot()!==unchanged)throw Error('invalid reinvestment mutated records');
 $('v17-receipt-reinvest').value='';
 if(document.documentElement.scrollWidth>window.innerWidth+2)throw Error('open management horizontal overflow');
 settings.open=false;
 if(!$('v17-auto-sync').textContent.includes('투자기록'))throw Error('automatic status missing');
 if(document.documentElement.scrollWidth>window.innerWidth+2)throw Error('mobile horizontal overflow');
 const synthetic={symbol:'QQQM',qty:1,avgKRW:10000,cost:10000,value:12000,profit:2000,returnPct:20,payout:null,positionConfirmed:true,quote:{kind:'us-daily-reference-fx',amountKRW:12000,date:'20261208',fxDate:'20261209'},ma:{ma5:11900,ma20:11800,date:'20261208'}};
 window.__testNewUSCards(document,[synthetic]);
 const extra=$('v17-new-us-cards'),newCard=extra.querySelector('[data-v17-new-us]');
 if(extra.parentElement!==$('us-cards')||getComputedStyle(extra).display!=='contents'||!newCard.querySelector('.us-card-ma20')||!newCard.textContent.includes('20일선 대비')||!newCard.textContent.includes('보류')||!$('v17-us-card-heading').textContent.includes('6종목'))throw Error('new US card shared layout');
 window.ISA_US_APP.rerender();if($('v17-new-us-cards')!==extra||extra.parentElement!==$('us-cards')||!extra.contains(newCard)||document.querySelectorAll('[data-v17-new-us]').length!==1)throw Error('new US card lost or duplicated on legacy refresh');
 const spcx=$('us-other-holding-card').getBoundingClientRect(),added=newCard.getBoundingClientRect();
 if(window.innerWidth>=760?(Math.abs(spcx.top-added.top)>2||added.left<=spcx.left):(added.top<spcx.bottom-2||Math.abs(spcx.left-added.left)>2))throw Error('new US card responsive grid placement');
 if(document.documentElement.scrollWidth>window.innerWidth+2)throw Error('new US card horizontal overflow');
 const jepq={...synthetic,symbol:'JEPQ',positionConfirmed:false,qty:null,avgKRW:null,direction:{type:'wait',reason:'서버 보유기록 확인 대기',date:null},quote:{...synthetic.quote,fxRate:1000},ma:{ma5:11900,ma20:11800,date:'20261208'},bandMetrics:{ma5:11.9,ma20:11.8,volumeRatio:1,deadCross:false,maRising:true}};
 window.__testNewUSCards(document,[jepq]);
 let j=$('v17-new-us-cards').querySelector('[data-v17-new-us="JEPQ"]');
 if(!j.querySelector('.v17-price-band svg')||!j.textContent.includes('기술적 참고 구간')||j.querySelector('.us-card-signal-action').textContent!=='보류'||j.querySelector('.v17-price-band').textContent.includes('평단'))throw Error('JEPQ verified reference with missing basis incorrect');
 window.__testNewUSCards(document,[{...jepq,bandMetrics:null}]);
 j=$('v17-new-us-cards').querySelector('[data-v17-new-us="JEPQ"]');
 if(j.querySelector('.v17-price-band svg')||!j.textContent.includes('가격별 판단 구간 · 검증된'))throw Error('JEPQ unverified band safety');
 window.__testNewUSCards(document,[]);if(!extra.hidden||getComputedStyle(extra).display!=='none'||!$('v17-us-card-heading').textContent.includes('5종목'))throw Error('clear new cards');`,
 'registry-preview-v17.html':`const $=id=>document.getElementById(id);
 if(!$('kr-file-date').value||!$('kr-file-status').textContent.includes('참고용')||$('kr-file-form').closest('details').open)throw Error('CSV optional preview missing');
 if(!$('counts').textContent.includes('15/100'))throw Error('initial render');
 $('account').value='toss-us';$('account').dispatchEvent(new Event('change'));
 $('symbol').value='QQQM';$('name').value='Synthetic test';
 $('registration').requestSubmit();
 if(!$('counts').textContent.includes('15/100'))throw Error('missing initial basis accepted');
 $('initial-qty').value='1.5';$('initial-avg').value='10000';
 $('registration').requestSubmit();
 if(!$('counts').textContent.includes('16/100'))throw Error('registration');
 const card=[...document.querySelectorAll('article')].find(x=>x.textContent.includes('QQQM'));
 if(!card)throw Error('new card missing');
 const fields=card.querySelectorAll('form input');
 fields[0].value='1.5';fields[1].value='10000';fields[2].value='200';
 card.querySelector('form').requestSubmit();
 if(!$('new-totals').textContent.includes('15,000원'))throw Error('basis total');
 if(!$('combined-totals').textContent.includes('전체 합산 보류'))throw Error('unconfirmed totals');
 if(document.documentElement.scrollWidth>window.innerWidth+2)throw Error('mobile horizontal overflow');`,
 'portfolio-recovery-preview-v17.html':`const $=id=>document.getElementById(id);
 if($('read').disabled)throw Error('backup page not initialized');
 $('read').click();
 if(!$('local-status').textContent.includes('0/18'))throw Error('empty isolated records');
 if(document.documentElement.scrollWidth>window.innerWidth+2)throw Error('mobile horizontal overflow');`
};
// 19-5-3-4: exact CSS viewport dimensions, independent of headless Chrome's
// minimum outer window size. Reuse one isolated synthetic dashboard iframe.
const viewportMatrix=[[320,568],[360,800],[390,844],[720,900],[844,390],[1024,768],[1100,844],[1280,720],[1366,768],[1920,1080],[2560,1440]];
const viewportHarness=`<!doctype html><html lang="en"><meta charset="utf-8"><body style="margin:0">
<iframe id="viewport" title="Synthetic dashboard" style="display:block;border:0;width:390px;height:844px"></iframe>
<pre id="results"></pre>
<script>
const frame=document.getElementById('viewport'),results=document.getElementById('results');
const cases=${JSON.stringify(viewportMatrix)};
const lines=[];
const check=(condition,message)=>{if(!condition)throw Error(message)};
const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
function verifyGrid(doc,win,id,selector,minimum){
 const grid=doc.getElementById(id);
 check(grid,'missing grid '+id);
 const cards=[...grid.querySelectorAll(selector)].filter(card=>card.getClientRects().length);
 check(cards.length>=minimum,id+' missing cards: '+cards.length);
 const bounds=grid.getBoundingClientRect(),gap=parseFloat(win.getComputedStyle(grid).columnGap)||0;
 const expected=Math.min(cards.length,Math.max(1,Math.floor((bounds.width+gap+0.5)/(300+gap))));
 const rects=cards.map(card=>card.getBoundingClientRect());
 const columns=rects.filter(rect=>Math.abs(rect.top-rects[0].top)<2).length;
 check(columns===expected,id+' columns '+columns+' expected '+expected);
 check(rects.every(r=>r.width>0&&r.left>=bounds.left-2&&r.right<=bounds.right+2),id+' card outside grid');
 for(let i=1;i<rects.length;i++){
  const a=rects[i-1],b=rects[i];
  check(Math.abs(a.top-b.top)<2?b.left>=a.right-2:b.top>=a.bottom-2,id+' card overlap or order');
 }
 return columns;
}
frame.addEventListener('load',async()=>{
 let failures=0;
 for(const [width,height] of cases){
  try{
   frame.style.width=width+'px';frame.style.height=height+'px';
   frame.getBoundingClientRect();
   await wait(80);
   const win=frame.contentWindow,doc=frame.contentDocument;
   check(win.innerWidth===width&&win.innerHeight===height,'actual viewport '+win.innerWidth+'x'+win.innerHeight);
   const logo=doc.querySelector('.ieum-brand img');
   const logoRect=logo?.getBoundingClientRect();
   check(logo?.complete&&logo.naturalWidth===1248&&logoRect?.width>=36&&logoRect.width<=52&&logoRect.right<=width,'approved logo layout/load '+width);
   check(doc.getElementById('account-summary')?.getBoundingClientRect().width>0,'account summary missing');
   const payout=doc.querySelector('#account-summary .account-dividend').getBoundingClientRect(),table=doc.querySelector('#account-summary .account-summary-table').getBoundingClientRect();
   check(payout.top>=table.bottom-1&&Math.abs(payout.left-table.left)<3&&Math.abs(payout.width-table.width)<3,'payout not full-width below account table '+width);

   check(doc.documentElement.scrollWidth<=doc.documentElement.clientWidth+2,'horizontal overflow '+doc.documentElement.scrollWidth+'/'+doc.documentElement.clientWidth);
   // Compare the same rendered synthetic DOM with only the density CSS disabled.
   const density=doc.getElementById('v17-first-screen-density')?.sheet;
   check(density,'density stylesheet missing');
   const firstCard=()=>doc.querySelector('#funds .fund[data-id]').getBoundingClientRect().top+win.scrollY;
   const pageHeight=()=>doc.documentElement.scrollHeight;
   let oldTop,oldHeight;
   try{density.disabled=true;oldTop=firstCard();oldHeight=pageHeight();}
   finally{density.disabled=false;}
   const newTop=firstCard(),newHeight=pageHeight();
   check(oldTop-newTop>=8,'first card not closer: '+oldTop+' -> '+newTop);
   check(newHeight<=oldHeight+2,'page height increased: '+oldHeight+' -> '+newHeight);
   for(const id of ['account-summary-total','toss-total-invested','toss-total-value','toss-total-profit','kiwoom-total-invested','kiwoom-total-value','kiwoom-total-profit','account-dividend-total','account-live-state','v17-close-readiness']){
    const el=doc.getElementById(id),r=el?.getBoundingClientRect();
    check(r&&r.width>0&&r.height>0&&win.getComputedStyle(el).visibility==='visible','core information hidden: '+id);
   }
   check(doc.documentElement.scrollWidth<=doc.documentElement.clientWidth+2,'density horizontal overflow');
   const kr=verifyGrid(doc,win,'funds','.fund[data-id]',6);
   const us=verifyGrid(doc,win,'us-cards','.us-card',5);
   lines.push('PASS '+width+'x'+height+' KR '+kr+' US '+us+' first-card '+Math.round(oldTop)+'->'+Math.round(newTop)+' page '+oldHeight+'->'+newHeight);
  }catch(e){failures++;lines.push('FAIL '+width+'x'+height+' '+e.message)}
  results.textContent=lines.join(' | ');
 }
 // 19-5-3-6: a viewport change must not reset, duplicate or save an
 // in-progress receipt. Use real editor nodes, synthetic values, no save click.
 try{
  const win=frame.contentWindow,doc=frame.contentDocument,$=id=>doc.getElementById(id);
  const group=$('v17-payout-inputs'),detail=$('kr-dividend-panel');
  const ledgerKeys=['isa-kr-distribution-ledger-v1','isa-us-distributions-krw-v1','isa-private-positions-v1','isa-us-holdings-v1'];
  const snapshot=()=>JSON.stringify(ledgerKeys.map(k=>win.localStorage.getItem(k)));
  const baseline=snapshot();
  frame.style.width='390px';frame.style.height='844px';await wait(80);
  $('v17-management-hub').querySelector('button[aria-controls="v17-payout-inputs"]').click();
  detail.open=true;
  check(group.open&&!group.hidden&&detail.open,'receipt editor not open');
  const drafts=[
   ['v17-receipt-symbol','kiwoom:reit'],['v17-receipt-date','2026-01-06'],
   ['v17-receipt-net','12345'],['v17-receipt-reinvest','100'],
   ['kr-div-symbol','kiwoom:reit'],['kr-div-date','2026-01-07'],['kr-div-net','9876']
  ];
  const nodes=drafts.map(([id,value])=>{const el=$(id);check(el,'draft field missing '+id);el.value=value;el.dispatchEvent(new win.Event(el.tagName==='SELECT'?'change':'input',{bubbles:true}));return el;});
  for(const [width,height] of [[320,568],[720,900],[844,390],[1366,768],[390,844]]){
   frame.style.width=width+'px';frame.style.height=height+'px';await wait(80);
   check(win.innerWidth===width&&win.innerHeight===height,'draft viewport mismatch');
   check(group===$('v17-payout-inputs')&&group.open&&!group.hidden&&detail===$('kr-dividend-panel')&&detail.open,'receipt editor state lost');
   drafts.forEach(([id,value],i)=>{check($(id)===nodes[i]&&doc.querySelectorAll('#'+id).length===1&&nodes[i].value===value,'draft lost or duplicated '+id);check(nodes[i].getBoundingClientRect().width>0,'draft hidden '+id);});
   check(snapshot()===baseline,'viewport change wrote investment records');
   check(doc.documentElement.scrollWidth<=doc.documentElement.clientWidth+2,'open receipt editor horizontal overflow');
   lines.push('PASS draft '+width+'x'+height);
  }
 }catch(e){failures++;lines.push('FAIL draft '+e.message)}
 results.textContent=lines.join(' | ');
 document.body.setAttribute('data-viewport',failures?'FAIL':'PASS');
},{once:true});
frame.src='/index.html?layout-only=1';
</script></body></html>`;
const server=createServer(async(req,res)=>{
 try{
  const url=new URL(req.url,'http://127.0.0.1');
  const name=url.pathname.slice(1);
  if(name==='__viewport.html'){res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store'});res.end(viewportHarness);return;}
  const file=path.resolve(root,name);
  if(!file.startsWith(root+path.sep))throw Error('path');
  if(name.endsWith('.svg')||name.endsWith('.png')){res.writeHead(200,{'Content-Type':name.endsWith('.svg')?'image/svg+xml':'image/png','Cache-Control':'no-store'});res.end(await fs.readFile(file));return;}
  let body=await fs.readFile(name.startsWith('research/')&&/^research\/[a-z-]+\.mjs$/.test(name)?path.resolve(name):file,'utf8');
  const type=(name.endsWith('.mjs')||name.endsWith('.js'))?'text/javascript':name.endsWith('.json')?'application/json':'text/html';
  if(name==='index.html'){const dashboardSrc=body.match(/src="(\.\/dashboard-unified-v17\.mjs[^"]*)"/)?.[1];assert.ok(dashboardSrc);body=body.replace('</body>',`<script type="module">import {paintNewUSCards,paintKRSignalCards} from '${dashboardSrc}';import {paintResearchAlerts} from './research/dashboard-alert-view.mjs';import {paintTechnicalPreview} from './research/dashboard-technical-preview.mjs';window.__testTechnicalPreview=paintTechnicalPreview;window.__testResearchAlerts=paintResearchAlerts;window.__testNewUSCards=paintNewUSCards;window.__testKRSignalCards=paintKRSignalCards;</script></body>`);}
  if(Object.hasOwn(checks,name)&&!url.searchParams.has('layout-only'))body=body.replace('</body>',`<script>window.addEventListener('load',()=>{try{${checks[name]}document.body.setAttribute('data-smoke','PASS')}catch(e){document.body.setAttribute('data-smoke','FAIL:'+String(e.message))}});</script></body>`);
  res.writeHead(200,{'Content-Type':type+'; charset=utf-8','Cache-Control':'no-store'});res.end(body);
 }catch(_){res.writeHead(404);res.end();}
});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
try{
 const matrix=process.argv.includes('--index-only')?[['index.html',390],['index.html',1100]]:process.argv.includes('--registry-only')?[['registry-preview-v17.html',390]]:[...Object.keys(checks).map(file=>[file,390]),['index.html',1100]];
 for(const [file,width] of matrix){
  const chrome=spawn(process.env.CHROME_BIN||'google-chrome',['--headless','--no-sandbox','--disable-dev-shm-usage','--disable-background-networking','--window-size='+width+',844','--virtual-time-budget=6000','--dump-dom','http://127.0.0.1:'+server.address().port+'/'+file],{stdio:['ignore','pipe','ignore']});
  let html='';chrome.stdout.on('data',b=>html+=b.toString());
  const timeout=setTimeout(()=>chrome.kill('SIGKILL'),30000);
  const exit=await new Promise((resolve,reject)=>{chrome.on('error',reject);chrome.on('close',resolve)}).finally(()=>clearTimeout(timeout));
  assert.equal(exit,0,file+' chrome exit');
  assert.ok(html.includes('data-smoke="PASS"'),file+' '+(html.match(/data-smoke="[^"]+"/)?.[0]||'no smoke result'));
  console.log('PASS: browser width',width,file);
 }
 if(!process.argv.includes('--registry-only')){
  const chrome=spawn(process.env.CHROME_BIN||'google-chrome',['--headless','--no-sandbox','--disable-dev-shm-usage','--disable-background-networking','--window-size=1280,900','--virtual-time-budget=20000','--dump-dom','http://127.0.0.1:'+server.address().port+'/__viewport.html'],{stdio:['ignore','pipe','ignore']});
  let html='';chrome.stdout.on('data',b=>html+=b.toString());
  const timeout=setTimeout(()=>chrome.kill('SIGKILL'),60000);
  const exit=await new Promise((resolve,reject)=>{chrome.on('error',reject);chrome.on('close',resolve)}).finally(()=>clearTimeout(timeout));
  assert.equal(exit,0,'viewport chrome exit');
  const report=html.match(/<pre id="results">([^<]*)<\/pre>/)?.[1]||'no viewport report';
  console.log(report.split(' | ').join('\n'));
  assert.ok(html.includes('data-viewport="PASS"'),report);
 }
}finally{server.close();}
