// Local preview of manually transcribed screenshot rows. No OCR, network or writes.
import {previewKRCloseFiles} from './kr-close-file-preview-v17.mjs';
const symbolOf=s=>String(s??'').trim().toUpperCase();
const dateOf=s=>typeof s==='string'&&/^\d{8}$/.test(s)?s.slice(0,4)+'-'+s.slice(4,6)+'-'+s.slice(6):s;
const amount=(v,min=1)=>{
 if(v===null||v===undefined||v==='')return null;
 const s=String(v).trim();
 if(!/^(?:[0-9]+|[0-9]{1,3}(?:,[0-9]{3})+)$/.test(s))return NaN;
 const n=Number(s.replace(/,/g,''));
 return Number.isSafeInteger(n)&&n>=min?n:NaN;
};
export function previewKRScreenshotRows({rows,symbols,selectedDate,evidence,now=new Date()}){
 if(evidence?.market!=='KRX'||evidence?.priceBasis!=='regular_close'||dateOf(evidence?.observedDate)!==selectedDate)throw Error('거래일 및 정규장 종가 표시 확인');
 if(!Array.isArray(rows)||!rows.length||rows.length>300||!Array.isArray(symbols)||symbols.length>100)throw Error('입력 범위 확인');
 const details=new Map(), lines=['종목코드,종가,거래일'];
 for(const row of rows){
  const symbol=symbolOf(row?.symbol);
  if(!/^[0-9][0-9A-Z]{5}$/.test(symbol))throw Error('종목코드 재확인');
  const sameDate=dateOf(row.date??evidence.observedDate)===selectedDate;
  const close=amount(row.close),open=amount(row.open),high=amount(row.high),low=amount(row.low),volume=amount(row.volume,0);
  const bad=close===null||[close,open,high,low,volume].some(Number.isNaN)||
   (high!==null&&(high<close||(open!==null&&high<open)))||
   (low!==null&&(low>close||(open!==null&&low>open)))||
   (high!==null&&low!==null&&high<low);
  lines.push([symbol,bad?'':close,sameDate?selectedDate:''].join(','));
  if(!bad&&sameDate)details.set(symbol,{open,high,low,volume,completeOHLC:[open,high,low].every(v=>v!==null)});
 }
 const result=previewKRCloseFiles({files:[lines.join('\n')],symbols,selectedDate,now});
 const items=result.items.map(item=>item.close===null?item:{...item,...details.get(item.symbol),source:'키움증권 화면 전사(검토 대기)',requiresReview:true});
 return {...result,items,requiresReview:true,fullBars:items.filter(i=>i.completeOHLC).length};
}
