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
 const buy=reason=>({label:'매수 검토',reason});
 const cap={'469070':9500,'0131V0':9700}[symbol];
 if(cap)return quote.close<=cap?buy('상한 이하 1주 적립 검토'):{label:'중지',reason:'매수 상한 '+cap+'원 초과'};
 if(symbol==='329200')return buy('3주 적립 검토 · 예산 확인');
 if(symbol==='455030')return buy('지속 적립 검토 · 예산 확인');
 if(symbol==='0167B0')return substitute?buy('대체 1주 적립 검토'):wait('대체 적립 조건 대기');
 if(symbol==='278530')return pos(trTarget)&&quote.close<=trTarget?buy('설정 감시가격 도달'):wait('감시가격 또는 하락 조건 확인 대기');
 return wait('신규 종목 투자 기준 확인 대기');
}
