// Read-only research over the already audited registered-price rows.
// No network, localStorage, order routing, eligibility inference or auto-selected amounts.
import {tradingDate} from './scripts/us-close-calendar.mjs';
import {allocationCandidate} from './long-term-allocation-candidate-v17.mjs';
import {assessRisk} from './long-term-risk-candidate-v17.mjs';
import {evaluateRegisteredOpportunity,parseRiskReviews} from './long-term-registered-opportunity-view-v17.mjs';
import {rehearseOrderPrice} from './long-term-order-price-candidate-v17.mjs';
import {reviewOverview,createReviewDraft,applySelectedReview,exportReviewBundle,REVIEW_ASSET_TYPES} from './long-term-review-management-candidate-v17.mjs';
import {compareRegisteredBacktest,auditRegisteredBacktestData} from './long-term-matched-backtest-view-candidate-v17.mjs';
import {mergeBacktestFiles,intakeOverview,buildBacktestDraft} from './long-term-backtest-data-intake-candidate-v17.mjs';
import {normalizeSavedRawHistory,buildRawHistoryDraft,rawCoverage} from './long-term-raw-history-intake-candidate-v17.mjs';
import {exportExistingHistory} from './long-term-cache-export-candidate-v17.mjs';
import {validFx} from './registry-valuation-v17.mjs';
const positive=n=>typeof n==='number'&&Number.isFinite(n)&&n>0;
const validDate=d=>typeof d==='string'&&/^\d{8}$/.test(d)&&Number.isFinite(Date.parse(d.slice(0,4)+'-'+d.slice(4,6)+'-'+d.slice(6)+'T00:00:00Z'))&&new Date(d.slice(0,4)+'-'+d.slice(4,6)+'-'+d.slice(6)+'T00:00:00Z').toISOString().slice(0,10).replaceAll('-','')===d;
export const ACCUMULATION_VARIANTS=Object.freeze([100,80,70,60]);
export function hypotheticalBudgetSplit(budgetKRW){
 if(!Number.isSafeInteger(budgetKRW)||budgetKRW<=0)return [];
 return ACCUMULATION_VARIANTS.map(basePercent=>{
  const baseKRW=Number(BigInt(budgetKRW)*BigInt(basePercent)/100n);
  return {basePercent,baseKRW,reserveKRW:budgetKRW-baseKRW,researchOnly:true,selected:false};
 });
}
function nextUS(date){
 if(!tradingDate(date))return null;
 const d=new Date(date.slice(0,4)+'-'+date.slice(4,6)+'-'+date.slice(6)+'T00:00:00Z');
 for(let i=0;i<10;i++){
  d.setUTCDate(d.getUTCDate()+1);
  const x=d.toISOString().slice(0,10).replaceAll('-','');
  if(!['2026','2027','2028'].includes(x.slice(0,4)))return null;
  if(tradingDate(x))return x;
 }
 return null;
}
export function accumulationResearchRows({usRows=[],krRows=[],krPhase,fx=null,now=Date.now()}={}){
 const seen=new Set(),out=[];
 for(const row of [...krRows,...usRows]){
  if(!row||seen.has(row.id)||!['KR','US'].includes(row.market)||row.id!==row.market+':'+row.venue+':'+row.symbol||row.currency!==(row.market==='KR'?'KRW':'USD'))continue;
  seen.add(row.id);
  const excluded=row.market==='US'&&['CONY','SPCX'].includes(row.symbol);
  const profile=row.market==='KR'&&row.venue==='KRX-ETF'?{registered:true,market:'KR',currency:'KRW',symbol:row.symbol,assetType:'ETF'}:undefined;
  const risk=assessRisk({symbol:row.symbol,instrument:profile,asOf:now,paused:excluded});
  // No verified fundamental evidence or capital approval is assumed from a price history.
  const actual=allocationCandidate({symbol:row.symbol,instrument:profile,verifiedClose:false,calendarConfirmed:false,risk:risk.risk,paused:excluded});
  const base={id:row.id,symbol:row.symbol,venue:row.venue,name:row.name,market:row.market,currency:row.currency,date:row.date??null,status:row.status,excluded,risk:risk.risk,decision:excluded?'excluded':'research_only',actualOrder:false,actualAllocationKRW:null,actualDirection:actual.direction,band:null,nextSession:null,fxRate:null};
  const series=row.series;
  if(excluded||row.status!=='ready'||!Array.isArray(series)||series.length!==40||series.at(-1)?.date!==row.date||!series.every((b,i)=>validDate(b.date)&&positive(b.close)&&(!i||b.date>series[i-1].date))){out.push(base);continue;}
  const validSessions=row.market==='KR'?krPhase?.confirmed===true&&krPhase.expected===row.date&&Array.isArray(krPhase.sessions)&&krPhase.sessions.length===40&&krPhase.sessions.every((d,i)=>d===series[i].date):series.every((b,i)=>tradingDate(b.date)&&(!i||nextUS(series[i-1].date)===b.date));
  if(!validSessions){out.push({...base,status:'unverified'});continue;}
  const next=row.market==='KR'&&validDate(krPhase.nextSession)&&krPhase.nextSession>row.date?krPhase.nextSession:row.market==='US'?nextUS(row.date):null;
  if(!next){out.push({...base,status:'calendar_unconfirmed'});continue;}
  const recent=series.slice(-20).map(b=>b.close),close=recent.at(-1),mean=recent.reduce((a,b)=>a+b,0)/20;
  // Descriptive hypothesis only: lower=20-close minimum, upper=min(mean,last close).
  // Not an executable price, tick-rounded cap, support estimate or predicted range.
  const lower=Math.min(...recent),upper=Math.min(mean,close),peak=Math.max(...recent),previous=recent.at(-2);
  if(![lower,upper,mean,peak,close,previous].every(positive)||lower>upper){out.push({...base,status:'unverified'});continue;}
  const rate=fx?.verified===true&&validFx(fx,now)?fx.rate:null;
  out.push({...base,status:'ready',historyPreview:row.historyPreview??null,series:series.map(b=>({date:b.date,close:b.close})),nextSession:next,band:{lower,upper,close,mean,peak,drawdown:(close/peak-1)*100,recovery:(close/previous-1)*100},fxRate:row.market==='US'?rate:null,fxDate:row.market==='US'&&rate?fx.date:null});
 }
 return out;
}
export function paintAccumulationResearch(doc,host,rows,uiState={},cacheContext={}){
 const section=doc.createElement('section');section.id='v17-accumulation-research';section.setAttribute('aria-label','등록 종목 적립 연구');
 const add=(parent,tag,content,cls)=>{const el=doc.createElement(tag);if(content!==undefined)el.textContent=content;if(cls)el.className=cls;parent.append(el);return el;};
 add(section,'h3','장기 적립 · 가격과 예산 시나리오');
 add(section,'p','확정 일봉 기준 참고 범위와 가상 예산 분할 비교. 매수 추천·예약주문 가격·실제 잔여 투자예산이 아닙니다.','sub');
 if(!rows.length){add(section,'p','등록 종목 확인 대기','sub');host.append(section);return section;}
 const controls=add(section,'div');controls.style.cssText='display:grid;grid-template-columns:repeat(auto-fit,minmax(135px,1fr));gap:8px;';
 const label=add(controls,'label','종목');const select=add(label,'select');select.style.width='100%';const blank=add(select,'option','종목 선택');blank.value='';
 for(const row of rows){const option=add(select,'option',(row.name||row.symbol)+(row.name&&row.name!==row.symbol?' ('+row.symbol+')':'')+' · '+row.market);option.value=row.id;}
 const budgetLabel=add(controls,'label','가상 적립 예산 (원)');const amount=add(budgetLabel,'input');amount.type='number';amount.min='1';amount.step='1';amount.inputMode='numeric';amount.placeholder='금액 입력';amount.style.width='100%';
 select.value=rows.some(r=>r.id===uiState.instrumentId)?uiState.instrumentId:'';
 amount.value=typeof uiState.budget==='string'?uiState.budget:'';
 const details=add(section,'details');add(details,'summary','기회매수 조건 연구');
 add(details,'p','검토자가 확인한 종목별 위험 및 기업행위 JSON을 불러와 가설을 비교합니다. 파일의 출처를 자동 검증하지 않으며 실제 주문은 실행하지 않습니다.','sub');
 const fields=add(details,'div');fields.style.cssText='display:grid;grid-template-columns:repeat(auto-fit,minmax(135px,1fr));gap:8px;';
 const inputs={};
 for(const [key,title] of [['minDrawdown','최소 하락폭 (%)'],['maxDrawdown','최대 하락폭 (%)'],['minRecovery','최소 회복률 (%)'],['cap','참고 상한 (종목 통화)']]){
  const el=add(add(fields,'label',title),'input');el.type='number';el.step='any';el.min='0';el.style.width='100%';inputs[key]=el;
 }
 const ratio=add(add(fields,'label','가설 기본 적립 비율'),'select');ratio.style.width='100%';
 add(ratio,'option','비율 선택').value='';
 for(const v of ACCUMULATION_VARIANTS)add(ratio,'option',v+':'+(100-v)).value=String(v);
 inputs.ratio=ratio;
 const orderDetails=add(details,'details');add(orderDetails,'summary','예약가격·비용 모의 계산');
 add(orderDetails,'p','검토 JSON에 계좌 별칭별 executionReviews 항목이 필요합니다. 실제 계좌번호는 입력하지 마세요. 정수 주식 수량만 직접 입력하며 주문은 실행하지 않습니다.','sub');
 const orderFields=add(orderDetails,'div');orderFields.style.cssText='display:grid;grid-template-columns:repeat(auto-fit,minmax(135px,1fr));gap:8px;';
 const account=add(add(orderFields,'label','계좌 별칭'),'input');account.type='text';account.maxLength=32;account.style.width='100%';inputs.account=account;
 const quantity=add(add(orderFields,'label','검토할 수량 (정수 주)'),'input');quantity.type='number';quantity.min='1';quantity.step='1';quantity.style.width='100%';inputs.quantity=quantity;
 const orderResult=add(orderDetails,'div');orderResult.setAttribute('aria-live','polite');
 const file=add(add(details,'label','검토 자료 JSON (일시 사용)'),'input');file.type='file';file.accept='.json,application/json';
 const fileState=add(details,'p',uiState.riskReviews?'검토 자료 입력됨':'검토 자료 미입력','sub');
 const management=add(details,'details');add(management,'summary','검토 자료 관리·갱신');
 add(management,'p','화면 갱신 또는 입력 시 상태를 확인합니다. 공식 자료를 자동 인증하지 않습니다. 양식은 미검증 상태로 생성되고 교체 버튼을 누를 때만 반영됩니다. 실제 계좌번호·인증키는 입력하지 마세요.','sub');
 const overview=add(management,'div');overview.setAttribute('aria-live','polite');
 const editorControls=add(management,'div');editorControls.style.cssText='display:grid;grid-template-columns:repeat(auto-fit,minmax(135px,1fr));gap:8px;';
 const asset=add(add(editorControls,'label','자산 유형 (신규 등록 종목)'),'select');asset.style.width='100%';add(asset,'option','유형 직접 선택').value='';
 for(const a of REVIEW_ASSET_TYPES)add(asset,'option',a).value=a;
 const broker=add(add(editorControls,'label','예약 검토 증권사 (선택)'),'select');broker.style.width='100%';add(broker,'option','위험 검토만').value='';add(broker,'option','키움').value='KIWOOM';add(broker,'option','토스').value='TOSS';
 const editor=add(add(management,'label','검토 자료 양식·편집 (Unix 밀리초, 날짜 YYYYMMDD)'),'textarea');editor.rows=8;editor.style.cssText='width:100%;box-sizing:border-box;';editor.maxLength=65536;editor.placeholder='선택 종목 양식을 생성하거나 기존 자료를 열어 편집';
 const actions=add(management,'div');actions.style.cssText='display:flex;flex-wrap:wrap;gap:5px;';
 const btn=(label,fn)=>{const b=add(actions,'button',label);b.type='button';b.addEventListener('click',fn);return b;};
 const editMessage=add(management,'p','','sub');editMessage.setAttribute('aria-live','polite');
 const selected=()=>rows.find(r=>r.id===select.value);
 btn('미검증 양식 만들기',()=>{try{editor.value=createReviewDraft(selected(),asset.value,broker.value?{accountAlias:account.value,broker:broker.value}:{});editMessage.textContent='새 양식 생성 · 아직 반영하지 않음';}catch{editMessage.textContent='종목·자산 유형 또는 계좌 별칭·증권사를 확인하세요.';}});
 btn('선택 종목 자료 열기',()=>{const r=uiState.riskReviews?.[select.value];if(!r){editMessage.textContent='저장된 검토 자료 없음';return;}editor.value=exportReviewBundle({[r.instrumentId]:r});editMessage.textContent='선택 종목 자료 열림 · 편집만으로 반영되지 않음';});
 btn('선택 종목 자료 교체',()=>{try{uiState.riskReviews=applySelectedReview(editor.value,selected(),uiState.riskReviews);++uploadSeq;fileState.textContent='검토 자료 '+Object.keys(uiState.riskReviews).length+'종목 입력됨 (출처 자동 검증 없음)';editMessage.textContent='선택 종목 자료만 교체됨 · 검토 상태 다시 확인';update();}catch{editMessage.textContent='교체 실패: 선택 종목 ID·형식·용량 확인. 기존 자료 유지.';}});
 btn('전체 자료 복사용 열기',()=>{try{editor.value=exportReviewBundle(uiState.riskReviews??{});editMessage.textContent='전체 자료를 복사해 JSON으로 따로 보관할 수 있습니다. 자동 저장 없음.';}catch{editMessage.textContent='자료 용량 또는 형식 확인 필요';}});
 btn('상태 새로 확인',()=>update());
 const reviewNames={assetType:'자산 유형',riskReview:'위험 검토 일자',corporateAction:'기업행위',dividendGrowth:'배당 성장',earningsQuality:'이익의 질',fundDiversification:'펀드 분산',bookValue:'장부가치',leverage:'레버리지',rateExposure:'금리 노출',dividendCoverage:'배당 충당',nav:'순자산가치',totalReturn:'총수익률',distributionQuality:'분배금의 질',techConcentration:'기술주 집중도',earnings:'실적',valuation:'가치평가',diversification:'분산',cashFlow:'현금흐름',disclosure:'공시',fundStructure:'펀드 구조',assetQuality:'자산의 질',distributionCoverage:'분배 충당',executionScope:'계좌 및 거래일',tick:'호가',fee:'수수료',fx:'환율'};
 const stateNames={current:'유효',due_soon:'갱신 임박',missing:'검토 대기',expired:'만료',high:'위험 중지',excluded:'제외',unconfirmed:'미확인'};
 function paintOverview(){
  overview.replaceChildren();const all=reviewOverview(rows,uiState.riskReviews);
  add(overview,'p',Object.entries(all.counts).map(([k,v])=>stateNames[k]+' '+v+'종목').join(' · '),'sub');
  const selectedStatus=all.items.find(x=>x.instrumentId===select.value);
  if(!selectedStatus)return;
  add(overview,'p','선택 종목 위험·기업행위 상태: '+stateNames[selectedStatus.state],'sub');
  for(const x of selectedStatus.items){const end=x.expiresAt===null||!Number.isFinite(new Date(x.expiresAt).getTime())?'':' · '+new Date(x.expiresAt).toISOString().replace('T',' ').slice(0,16)+' UTC';add(overview,'p',(reviewNames[x.key]||x.key)+' · '+stateNames[x.state]+end,'sub');}
  if(!selectedStatus.execution.length)add(overview,'p','계좌별 예약 검토 자료 없음','sub');
  for(const e of selectedStatus.execution)add(overview,'p',(e.accountAlias||'계좌 별칭 미확인')+' · 예약 자료 유효기간만: '+e.items.map(x=>(reviewNames[x.key]||x.key)+' '+stateNames[x.state]).join(' / '),'sub');
 }
 const backtest=add(details,'details');add(backtest,'summary','네 가지 적립 비율 백테스트');
 add(backtest,'p','검토된 과거 자료 JSON을 선택하고 거래일별 가상 납입액, 비용률, 원천징수율과 수량 모형을 직접 입력합니다. 위의 하락폭·회복률 가설을 공통 적용합니다. 첫 20거래일은 관찰만 하며 납입금은 이월합니다. 실제 주문·수익률 보장 아님.','sub');
 const testFields=add(backtest,'div');testFields.style.cssText='display:grid;grid-template-columns:repeat(auto-fit,minmax(135px,1fr));gap:8px;';
 for(const [k,label] of [['testContribution','거래일별 가상 납입액 (원)'],['testFee','모의 매수 비용률 (%)'],['testTax','모의 분배 원천징수율 (%)']]){const el=add(add(testFields,'label',label),'input');el.type='number';el.min='0';el.step='any';el.style.width='100%';inputs[k]=el;}
 const lots=add(add(testFields,'label','수량 모형'),'select');lots.style.width='100%';for(const [k,v] of [['','선택'],['whole','정수 주'],['fraction','가상 소수점']])add(lots,'option',v).value=k;inputs.testLots=lots;
 const datasets=uiState.backtestDatasets??=Object.create(null);
 if(uiState.backtestData?.instrumentId&&!Object.hasOwn(datasets,uiState.backtestData.instrumentId))datasets[uiState.backtestData.instrumentId]=uiState.backtestData;
 const runs=uiState.backtestRuns??=Object.create(null);
 uiState.backtestRows=rows;
 for(const id of Object.keys(datasets))if(!rows.some(r=>r.id===id&&!r.excluded)){delete datasets[id];delete runs[id];}
 const intake=add(backtest,'div');intake.setAttribute('aria-live','polite');
 const draftButton=add(backtest,'button','선택 종목 캐시 기반 미검증 양식 만들기');draftButton.type='button';
 const draftArea=add(backtest,'textarea');draftArea.rows=5;draftArea.readOnly=true;draftArea.style.cssText='width:100%;box-sizing:border-box;';draftArea.placeholder='양식 생성 후 복사하여 공식 자료 확인·보완';
 draftButton.addEventListener('click',()=>{try{draftArea.value=buildBacktestDraft(selected());}catch{draftArea.value='선택 종목 또는 제외 상태를 확인하세요.';}});
 const cacheDetails=add(backtest,'details');add(cacheDetails,'summary','현재 수집된 일봉 내보내기');
 const cacheState=add(cacheDetails,'p','기존 화면 자료만 사용 · 계좌, 수량, 원장, 인증키 제외 · 미국 분할 보정 일봉은 원시 가격으로 취급하지 않음','sub');
 const cacheBtn=add(cacheDetails,'button','등록 종목 일봉 JSON 내보내기');cacheBtn.type='button';
 const cacheArea=add(cacheDetails,'textarea');cacheArea.readOnly=true;cacheArea.rows=5;cacheArea.style.cssText='width:100%;box-sizing:border-box;';cacheArea.placeholder='내보내기 버튼을 누르면 검토용 JSON 생성';
 cacheBtn.addEventListener('click',()=>{try{const bundle=exportExistingHistory({...cacheContext,rows});cacheArea.value=JSON.stringify(bundle,null,2);const g=bundle.counts;cacheState.textContent='국내 '+g.KR.available+'/'+g.KR.registered+' · 미국 '+g.US.available+'/'+g.US.registered+'종목 자료 포함 · 미검증 참고용';const w=doc.defaultView;if(w?.Blob&&w?.URL?.createObjectURL&&doc.body){const a=doc.createElement('a');const url=w.URL.createObjectURL(new w.Blob([cacheArea.value],{type:'application/json'}));a.href=url;a.download='V17_price_cache_'+new Date(bundle.exportedAt).toISOString().slice(0,10)+'.json';try{doc.body.append(a);a.click();}finally{a.remove();w.setTimeout(()=>w.URL.revokeObjectURL(url),1000);}}}catch{cacheState.textContent=cacheArea.value?'파일 저장 불가 · 아래 JSON 복사 가능':'자료 내보내기 보류';}});
 const rawDetails=add(backtest,'details');add(rawDetails,'summary','저장된 원시 일봉 응답 가져오기 · 검토');
 add(rawDetails,'p','기존에 저장한 KRX·Alpaca 원시 응답 JSON을 불러옵니다. 프로그램이 신규 API를 호출하지 않으며, 원시 가격·공식 출처·분배·위험 자료는 독립 검토 후 사용해야 합니다.','sub');
 const rawFile=add(add(rawDetails,'label','저장 원시 응답 JSON (여러 파일, 총 16MB)'),'input');rawFile.type='file';rawFile.accept='.json,application/json';rawFile.multiple=true;
 const rawState=add(rawDetails,'p','저장 응답 미입력','sub');rawState.setAttribute('aria-live','polite');
 const rawSummary=add(rawDetails,'div');rawSummary.setAttribute('aria-live','polite');
 const rawDraft=add(rawDetails,'button','선택 종목 원시 자료 검토용 양식 만들기');rawDraft.type='button';
 const rawArea=add(rawDetails,'textarea');rawArea.readOnly=true;rawArea.rows=5;rawArea.style.cssText='width:100%;box-sizing:border-box;';
 rawDraft.addEventListener('click',()=>{try{rawArea.value=buildRawHistoryDraft(selected(),uiState.rawHistoryData);rawState.textContent='검토용 양식 생성 · 기존 검토 자료 변경 없음';}catch{rawArea.value='';rawState.textContent='종목·가격 충돌을 확인하세요. 기존 자료 유지.';}});
 rawFile.addEventListener('change',async()=>{const seq=uiState.rawImportSeq=(uiState.rawImportSeq??0)+1;try{const fs=Array.from(rawFile.files??[]);if(!fs.length||fs.length>100||fs.some(f=>f.size>4*1024*1024)||fs.reduce((n,f)=>n+f.size,0)>16*1024*1024)throw Error('size');const texts=await Promise.all(fs.map(f=>f.text()));if(seq!==uiState.rawImportSeq)return;const x=normalizeSavedRawHistory({rows:uiState.backtestRows,texts,existing:uiState.rawHistoryData});uiState.rawHistoryData=x.datasets;rawState.textContent='저장 응답 정리 '+Object.keys(x.datasets).length+'종목 · 응답 누락 '+x.missing.length+'건 · 원문 인증 아님';}catch{if(seq!==uiState.rawImportSeq)return;rawState.textContent='응답 범위·종목·날짜·페이지·가격 충돌 확인 필요 · 기존 자료 유지';}update();});
 const auditBtn=add(rawDetails,'button','선택 종목 과거 자료 검증만 실행');auditBtn.type='button';const auditResult=add(rawDetails,'p','검토 JSON 입력 후 확인','sub');auditResult.setAttribute('aria-live','polite');
 const auditLabels={dataset_required:'선택 종목 검토 JSON 필요',asset_type_required:'자산 유형 확인 필요',calendar_required:'실제 거래일 자료 확인 필요',price_required:'원시 일봉 확인 필요',corporate_required:'기업행위·분배 전체 확인 필요',distribution_required:'실제 분배금 및 공개 시점 확인 필요',fx_required:'당시 공개된 환율 확인 필요',risk_format:'과거 위험 기록 ID·날짜 확인 필요',risk_history_required:'당시 위험 검토 이력 부족',excluded:'제외',identity_unconfirmed:'종목 확인 필요'};
 auditBtn.addEventListener('click',()=>{const row=selected(),x=auditRegisteredBacktestData({row,data:uiState.backtestDatasets?.[row?.id]});auditResult.textContent=x.status==='audit_ready'?'자료 검토 조건 통과 (원문 자동 인증 아님) · '+x.sessions+'거래일 · 위험 미확인 '+x.riskCounts.unknown+'일':auditLabels[x.reason]||'자료 검토 보류';});
 const testFile=add(add(backtest,'label','종목별 과거 검토 JSON (여러 파일, 각 4MB / 전체 16MB)'),'input');testFile.type='file';testFile.accept='.json,application/json';testFile.multiple=true;
 const testFileState=add(backtest,'p',Object.keys(datasets).length?'종목별 과거 자료 입력됨':'과거 자료 미입력','sub');
 const runTest=add(backtest,'button','백테스트 비교 실행');runTest.type='button';runTest.addEventListener('click',()=>testUpdate(selected(),true));
 const testResult=add(backtest,'div');testResult.setAttribute('aria-live','polite');
 testFile.addEventListener('change',async()=>{const seq=uiState.backtestImportSeq=(uiState.backtestImportSeq??0)+1;try{const files=Array.from(testFile.files??[]);if(!files.length||files.length>100||files.some(f=>f.size>4*1024*1024)||files.reduce((n,f)=>n+f.size,0)>16*1024*1024)throw Error('size');const texts=await Promise.all(files.map(f=>f.text()));if(seq!==uiState.backtestImportSeq)return;const merged=mergeBacktestFiles({rows:uiState.backtestRows,existing:uiState.backtestDatasets,texts});for(const id of Object.keys(runs))if(runs[id].data!==merged[id])delete runs[id];uiState.backtestDatasets=merged;uiState.backtestData=null;auditResult.textContent='자료 변경됨 · 다시 확인';testFileState.textContent='등록 '+Object.keys(merged).length+'종목 자료 입력됨 (원문 자동 인증 없음)';}catch{if(seq!==uiState.backtestImportSeq)return;testFileState.textContent='자료 형식·등록 종목·용량 확인 필요 · 기존 자료 유지';}update();});
 function paintIntake(row){
  intake.replaceChildren();rawSummary.replaceChildren();const raw=rawCoverage(rows,uiState.rawHistoryData);for(const [k,v] of Object.entries(raw))add(rawSummary,'p',(k==='KR'?'국내':'미국')+' 원시 응답 후보 '+v.rawImported+'/'+v.registered+'종목','sub');const n=uiState.rawHistoryData?.[row?.id]?.bars?.length??0;if(row)add(rawSummary,'p','선택 종목 저장 원시 일봉 후보 '+n+'개 · 백테스트 검토 자료와 별도','sub');const x=intakeOverview(rows,uiState.backtestDatasets);
  for(const [k,g] of Object.entries(x.groups))add(intake,'p',(k==='KR'?'국내':'미국')+' 등록 '+g.total+' · 기존 일봉 '+g.cache+' · 과거 자료 입력 '+g.imported+' · 미입력 '+g.missing+' · 제외 '+g.excluded,'sub');
  const e=x.entries.find(v=>v.id===row?.id);if(e&&!e.excluded){add(intake,'p','선택 종목: 기존 일봉 '+e.cacheCount+'개'+(e.cacheBasis==='US_SPLIT_ADJUSTED_CACHE'?' (분할 보정)':'')+' · 입력 일봉 '+e.importedBars+'개 · 위험 이력 '+e.riskSnapshots+'일','sub');add(intake,'p','입력 건수는 검증 완료를 뜻하지 않음'+(e.needsRawPrices?' · 원시 일봉 필요':'')+(e.needsFx?' · 당시 환율 필요':''),'sub');}
 }
 function testUpdate(row,run=false){
  testResult.replaceChildren();paintIntake(row);if(!row)return;
  const data=uiState.backtestDatasets?.[row.id];
  const key=JSON.stringify([row.id,...['testContribution','testFee','testTax','testLots','minDrawdown','maxDrawdown','minRecovery'].map(k=>inputs[k].value)]);
  if(run){const result=compareRegisteredBacktest({row,data,contributionKRW:read(inputs.testContribution),thresholds:{minDrawdown:read(inputs.minDrawdown)/100,maxDrawdown:read(inputs.maxDrawdown)/100,minRecovery:read(inputs.minRecovery)/100},feeRate:read(inputs.testFee)/100,withholdingRate:read(inputs.testTax)/100,wholeShares:lots.value==='whole'?true:lots.value==='fraction'?false:undefined});const summary={...result,results:result.results.map(({history,...v})=>v)};uiState.backtestRun=runs[row.id]={data,key,result:summary};}
  const saved=runs[row.id];
  if(saved?.data!==data||saved?.key!==key){add(testResult,'p','자료와 가설을 입력한 뒤 비교 실행을 누르세요.','sub');return;}
  const x=saved.result;
  const labels={excluded:'적립 연구 제외',dataset_required:'선택 종목의 과거 검토 자료 필요',asset_type_required:'자산 유형 확인 필요',assumptions_required:'납입액·비용·세율·수량·가설 직접 선택 필요',calendar_required:'과거 거래일 확인 필요',price_required:'검토된 원시 일봉 필요',corporate_required:'분할 없는 기간 및 분배금 전체 검토 필요',distribution_required:'배당·분배 자료 확인 필요',fx_required:'시점 확인된 참고 환율 필요',risk_format:'과거 위험 자료 ID·날짜 확인 필요',risk_history_required:'실행 가능한 과거 위험 검토 이력 부족',simulation_failed:'모의 계산 오류'};
  if(x.status!=='research_ready'){add(testResult,'p',labels[x.reason]||'백테스트 보류','sub');return;}
  add(testResult,'p',x.from+' ~ '+x.to+' · '+x.sessions+'거래일 · 신호 '+x.signals+'회 · 모의 실행 가능 신호 '+x.eligibleSignals+'회','sub');
  add(testResult,'p','과거 위험 조건: 확인 '+x.riskCounts.clear+'일 · 고위험 '+x.riskCounts.high+'일 · 미확인 '+x.riskCounts.unknown+'일'+(x.coverageIncomplete?' (미확인 신호일 매수 보류)':''),'sub');
  const scroller=add(testResult,'div');scroller.style.cssText='overflow-x:auto;max-width:100%;';const table=add(scroller,'table');table.style.cssText='width:100%;font-variant-numeric:tabular-nums;font-size:.85em;';
  const head=add(table,'tr');for(const label of ['기본:기회','납입 원금','모의 평가액','납입 대비','최대 낙폭','예비금'])add(head,'th',label);
  for(const v of x.results){const tr=add(table,'tr');for(const val of [v.basePercent+':'+(100-v.basePercent),number(v.invested),number(v.finalValue),percent(v.returnOnContributions*100),number(v.maxDrawdown*100,2)+'%',number(v.reserve)])add(tr,'td',val);}
  for(const v of x.results)add(testResult,'p',v.basePercent+':'+(100-v.basePercent)+' · 미사용 현금 합계 '+number(v.cash)+'원 · 분배금 '+number(v.dividends)+'원 · 비용 '+number(v.fees)+'원','sub');
  add(testResult,'p','원화 기준 · 최대 낙폭은 납입 영향을 조정한 모의 지수 · 참고 환율 및 비용 가설 · 실제 주문/추천 없음. 모든 가설을 비교하며 자동 선택하지 않습니다. 크로스마켓 합산 없음.','sub');
 }
 const decision=add(details,'div');decision.setAttribute('aria-live','polite');
 const conditions=uiState.conditions??=Object.create(null);
 function restore(){for(const [k,el] of Object.entries(inputs))el.value=conditions[select.value]?.[k]??'';}
 restore();
 const read=el=>el.value.trim()?Number(el.value):NaN;
 function reviewUpdate(row){
  decision.replaceChildren();orderResult.replaceChildren();
  if(!row)return;
  const opportunityInput={row,review:uiState.riskReviews?.[row.id],thresholds:{minDrawdown:read(inputs.minDrawdown)/100,maxDrawdown:read(inputs.maxDrawdown)/100,minRecovery:read(inputs.minRecovery)/100},budgetKRW:read(amount),basePercent:read(ratio),cap:read(inputs.cap)};
  const result=evaluateRegisteredOpportunity(opportunityInput);
  const reviews=opportunityInput.review?.executionReviews;
  const matches=Array.isArray(reviews)?reviews.filter(r=>r?.accountAlias===account.value):[];
  const rehearsal=rehearseOrderPrice({opportunityInput,accountAlias:account.value,quantity:read(quantity),executionReview:matches.length===1?matches[0]:null});
  const orderLabels={account_quantity_required:'계좌 별칭·수량 직접 입력 대기',execution_review_required:'해당 계좌 예약주문 조건 검토 대기',tick_review_required:'호가 검토 대기',fee_review_required:'전체 비용 상한 확인 대기',fx_review_required:'환율 상한 확인 대기',currency_mismatch:'통화 조건 불일치',tick_range_unconfirmed:'호가표 범위 확인 대기',no_tick_in_observation:'관찰 범위 내 호가 없음',hypothetical_budget_insufficient:'가상 예산 부족',amount_overflow:'계산 범위 초과',reviewed_hypothesis:'모의 계산 완료 (주문 아님)'};
  add(orderResult,'p',orderLabels[rehearsal.reason]||'기회매수 연구 조건 확인 대기','sub');
  if(rehearsal.estimate){const x=rehearsal.estimate;add(orderResult,'p','모의 호가 '+number(x.limitNative,4)+' '+x.currency+' · 입력 수량 '+x.requestedQuantity+'주');add(orderResult,'p','모의 원화 환산 '+number(x.grossKRW)+'원 · 비용 상한 '+number(x.feeUpperKRW)+'원 · 합계 '+number(x.totalUpperKRW)+'원 · 가상 잔액 '+number(x.remainingKRW)+'원','sub');}

  const labels={excluded:'중단 대상',risk_high:'위험 기준 초과 · 중지',asset_type_unconfirmed:'자산 유형 검토 대기',risk_review_required:'위험 자료 검토 대기',corporate_review_required:'기업행위 검토 대기',price_unconfirmed:'확정 가격·거래일 대기',invalid_hypothesis:'기회 조건 직접 입력 대기',budget_ratio_required:'가상 예산·비율 입력 대기',cap_required:'참고 상한 입력 대기',cap_below_observation:'입력 상한이 관찰 구간 미만',hypothesis_met:'연구 조건 충족',hypothesis_not_met:'연구 조건 미충족'};
  add(decision,'p',labels[result.reason]||'검토 보류','sub');
  if(result.riskMissing.length)add(decision,'p','미확인 항목: '+result.riskMissing.join(', '),'sub');
  if(result.riskHigh.length)add(decision,'p','위험 항목: '+result.riskHigh.join(', '),'sub');
  if(result.scenario){const x=result.scenario;add(decision,'p','가상 기본 '+number(x.baseKRW)+'원 · 기회 '+number(x.extraKRW)+'원 · 미사용 '+number(x.unspentKRW)+'원');add(decision,'p','참고 상한 '+number(result.referenceCeiling,2)+' '+row.currency+' · 실제 예약가 아님','sub');}
 }
 let uploadSeq=0;
 file.addEventListener('change',async()=>{const seq=++uploadSeq;uiState.riskReviews=null;const f=file.files?.[0];try{if(!f||f.size>65536)throw Error('size');const parsed=parseRiskReviews(await f.text());if(seq!==uploadSeq)return;uiState.riskReviews=parsed;fileState.textContent='검토 자료 '+Object.keys(parsed).length+'종목 입력됨 (출처 자동 검증 없음)';}catch{if(seq!==uploadSeq)return;fileState.textContent='검토 자료 미입력 또는 형식 오류';}update();});
 for(const el of Object.values(inputs))el.addEventListener((el===ratio||el===lots)?'change':'input',()=>{if(select.value)conditions[select.value]=Object.fromEntries(Object.entries(inputs).map(([k,v])=>[k,v.value]));update();});
 const result=add(section,'div');result.setAttribute('aria-live','polite');
 const number=(n,d=0)=>n.toLocaleString('ko-KR',{maximumFractionDigits:d});
 const percent=n=>(n>0?'+':'')+n.toFixed(2)+'%';
 function update(){
  uiState.instrumentId=select.value;uiState.budget=amount.value;result.replaceChildren();
  const row=rows.find(r=>r.id===select.value);
  paintOverview();reviewUpdate(row);testUpdate(row);
  if(!row){add(result,'p','비교할 등록 종목을 선택하세요.','sub');return;}
  if(row.excluded){add(result,'p','기존 장기 적립 대상 제외 또는 중단 · 계산 보류','sub');return;}
  if(!row.band){add(result,'p','확정 40거래일 자료 또는 다음 거래일 확인 대기 · 가격 기반 분석 보류','sub');return;}
  const b=row.band,fmt=n=>number(n,row.currency==='USD'?2:2)+(row.currency==='USD'?' USD':'원'),range=fmt(b.lower)+' ~ '+fmt(b.upper);
  add(result,'p','기준일 '+row.date+' · 기준일 다음 예정 거래일 '+row.nextSession,'sub');
  add(result,'p','최근 20종가 기준 관찰 구간: '+range);
  if(row.fxRate)add(result,'p','참고 원화 '+number(b.lower*row.fxRate)+' ~ '+number(b.upper*row.fxRate)+'원 · 환율일 '+row.fxDate,'sub');
  add(result,'p','확정 종가 '+fmt(b.close)+' · 20일 평균 '+fmt(b.mean)+' · 고점 대비 '+percent(b.drawdown)+' · 전일 대비 '+percent(b.recovery),'sub');
  add(result,'p','관찰 범위 = 최근 20개 종가 최저값 ~ 종가와 20일 평균 중 낮은 값. 국내 원시 가격(분할·배당 미보정), 미국 분할 보정 가격. 위험·기업행위·호가·비용 확인 전 실제 매수 판단 보류.','sub');
  const variants=hypotheticalBudgetSplit(amount.value.trim()?Number(amount.value):null);
  if(!variants.length){add(result,'p','비교할 가상 예산을 직접 입력하세요.','sub');return;}
  const grid=add(result,'div');grid.setAttribute('role','table');grid.style.cssText='display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:5px 8px;font-variant-numeric:tabular-nums;';
  for(const title of ['기본:기회 예비','기본 적립','미사용 예비금'])add(grid,'strong',title,'sub');
  for(const v of variants){add(grid,'span',v.basePercent+':'+(100-v.basePercent));add(grid,'span',number(v.baseKRW)+'원');add(grid,'span',number(v.reserveKRW)+'원');}
  add(result,'p','비율은 비교 가설이며 우선순위 없음. 기회 조건 검증과 실제 배분·수량 산정은 별도 단계입니다.','sub');
 }
 select.addEventListener('change',()=>{restore();editor.value='';draftArea.value='';rawArea.value='';auditResult.textContent='검토 JSON 입력 후 확인';asset.value='';broker.value='';editMessage.textContent='';update();});amount.addEventListener('input',update);update();
 const old=host.querySelector?.('#'+section.id);if(old)old.replaceWith(section);else host.append(section);
 return section;
}
