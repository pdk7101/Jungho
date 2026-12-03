import {krTRWatch} from './kr-tr-watch-v17.mjs';
export function krScheduledClosePlan({nextSession,calendarConfirmed=false,sofr,tr,trBase,trQty}={}){
 const wait=reason=>({type:'wait',qty:0,reason});
 const rows={sofr:wait('공식 거래일 확인 대기'),tr:wait('공식 거래일 확인 대기')};
 if(!calendarConfirmed||typeof nextSession!=='string'||!/^\d{8}$/.test(nextSession))return rows;
 const iso=nextSession.slice(0,4)+'-'+nextSession.slice(4,6)+'-'+nextSession.slice(6);
 const d=new Date(iso+'T12:00:00Z');
 if(!Number.isFinite(d.getTime())||d.toISOString().slice(0,10)!==iso||[0,6].includes(d.getUTCDay()))return rows;
 const ready=x=>x?.confirmed===true&&typeof x.close==='number'&&Number.isFinite(x.close)&&x.close>0;
 rows.sofr=!ready(sofr)?wait('SOFR 확정 종가 확인 대기'):d.getUTCDay()===1?{type:'buy',qty:1,reason:'월요일 정기적립 1주 검토'}:wait('월요일 정기 적립일 아님');
 if(ready(tr)){const watch=krTRWatch(trBase,trQty,tr.close);rows.tr={...wait(watch.reached===true?'감시가격 도달 · 실제 주문 확인':watch.state==='watch'?'감시 유지':'감시 기준 확인 대기'),watch};}
 return rows;
}
