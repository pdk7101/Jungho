// IEUM INVEST — 박정호 / AI 보조 이음. Read-only display, never trading evidence.
import {summarizeReport} from '../history-inventory-screen/report.mjs';
const file=document.getElementById('inventory-file');
const status=document.getElementById('inventory-status');
const list=document.getElementById('inventory-rows');
let revision=0;
file.addEventListener('change',async()=>{
 const current=++revision;
 list.replaceChildren();
 status.textContent='자료 보고서 확인 중 · 실제 백테스트 보류';
 try{
  const f=file.files[0];
  if(!f||!f.size||f.size>1024*1024)throw Error();
  const raw=JSON.parse(await f.text());
  if(current!==revision)return;
  const report=summarizeReport(raw);
  if(!report.ok||!report.rows.length||!Array.isArray(raw.orders)||raw.orders.length!==0||
    new Set(report.rows.map(r=>r.market+':'+r.symbol)).size!==report.rows.length)throw Error();
  const fragment=document.createDocumentFragment();
  for(const r of report.rows){
   const row=document.createElement('article');row.className='row';
   const title=document.createElement('strong');title.textContent=(r.market==='KR'?'국내 ':'미국 ')+r.symbol;
   const detail=document.createElement('p');
   const gaps=r.market==='US'?' · 환율 누락 '+(r.fxMissing??'미확인')+' · 수정주가 누락 '+(r.adjustedCloseMissing??'미확인'):'';
   detail.textContent='일봉 '+r.count+'개 · 252일 명목 부족 '+r.nominalDeficit+'개'+gaps;
   const assessment=document.createElement('p');
   assessment.textContent=(r.nominalDeficit>0||(r.market==='US'&&(r.fxMissing!==0||r.adjustedCloseMissing!==0))?'자료 부족 또는 미확인 · ':'')+'출처 및 근거 검토 필요 · 실제 백테스트 보류';
   row.append(title,detail,assessment);fragment.append(row);
  }
  list.replaceChildren(fragment);
  status.textContent='보고서 '+report.rows.length+'종목 표시 · 출처 미인증 · 실제 백테스트 보류';
 }catch{
  if(current===revision)status.textContent='자료 미선택 또는 보고서 형식 오류 · 실제 백테스트 보류';
 }
});
