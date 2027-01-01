import {summarizeReport} from './report.mjs';
const file=document.querySelector('#file'),status=document.querySelector('#status'),rows=document.querySelector('#rows');
let revision=0;
file.addEventListener('change',async()=>{
 const current=++revision;rows.replaceChildren();status.textContent='파일 확인 중';
 try{
  const f=file.files[0];if(!f||f.size>1024*1024)throw Error();
  const result=summarizeReport(JSON.parse(await f.text()));if(current!==revision)return;
  if(!result.ok)throw Error();
  status.textContent='입력 보고서 표시 · 출처 미인증 · 실제 백테스트 보류';
  for(const r of result.rows){
   const el=document.createElement('article');
   el.textContent=r.market+' '+r.symbol+' | 일봉 '+r.count+'개 | 252일 기준 명목 부족 '+r.nominalDeficit+'개'+(r.market==='US'?' | 환율 누락 '+(r.fxMissing??'미확인')+' | 수정주가 누락 '+(r.adjustedCloseMissing??'미확인'):'');
   rows.append(el);
  }
 }catch{if(current===revision)status.textContent='보고서 형식 또는 크기를 확인하세요.';}
});
