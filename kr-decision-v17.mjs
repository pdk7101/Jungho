// Pure advisory rules. No orders or storage writes.
// Conservative weekday candidate, not an authoritative exchange calendar.
// Require independent calendar confirmation before issuing advice.
export function krExpected(now=new Date()){
 const p=Object.fromEntries(new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Seoul',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).formatToParts(now).map(x=>[x.type,x.value]));
 const d=new Date(p.year+'-'+p.month+'-'+p.day+'T00:00:00Z');
 const minute=Number(p.hour)*60+Number(p.minute);
 if(d.getUTCDay()>0&&d.getUTCDay()<6&&minute>=540&&minute<960)return null;
 if(minute<960)d.setUTCDate(d.getUTCDate()-1);
 while([0,6].includes(d.getUTCDay()))d.setUTCDate(d.getUTCDate()-1);
 return d.toISOString().slice(0,10).replaceAll('-','');
}
const pos=n=>typeof n==='number'&&Number.isFinite(n)&&n>0;
export function krDecision({account,symbol,quote,basis,expected,confirmed=false,calendarConfirmed=false,substitute=false,trTarget=null}={}){
 const wait=reason=>({label:'보류',reason});
 if(!calendarConfirmed)return wait('KRX 거래일 검증 대기');
 if(!confirmed||!expected||quote?.date!==expected||quote?.symbol!==symbol||!pos(quote.close))return wait('최신 확정 종가 확인 대기');
 if(!basis||!Number.isFinite(basis.qty)||basis.qty<0||basis.qty>0&&!pos(basis.avgKRW))return wait('보유 기록 확인 대기');
 if(account==='toss-kr')return basis.qty>0&&quote.close>=basis.avgKRW?{label:'매도 검토',reason:'평단 도달 · 수수료 및 실제 체결가 확인'}:wait('본전 회복 대기');
 if(account!=='kiwoom-isa')return wait('계좌 기준 미확인');
 return wait('기존 ISA 투자 기준 통합 검증 대기');
}
