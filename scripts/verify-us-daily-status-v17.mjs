import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const s=readFileSync(new URL('../us-dashboard.js',import.meta.url),'utf8');
const helper=s.slice(s.indexOf('function paintDailyStatus(){'),s.indexOf('async function refresh(){'));
const date=s.slice(s.indexOf('const date=s=>'),s.indexOf('const min='));
const fresh=s.slice(s.indexOf('function fresh('),s.indexOf('function market('));
const now=Date.parse('2026-12-16T08:44:00Z');
const ids=['schd','agnc','spym','cony'];
for(const mode of ['old','full','partial','none','noExpected']){
 const d=mode==='old'?'20261214':'20261215';
 const row=(id,day)=>({id,date:day,ok:true,bars:Array(40).fill({date:day}),verifiedPrivate:day==='20261215'});
 const rows=mode==='none'?[]:ids.map((id,i)=>row(id,mode==='partial'&&i===0?'20261214':d));
 const data={items:rows,extraQuotes:mode==='none'?{}:{spacex:row('spacex',d)}};
 const el={textContent:''};
 const paint=new Function('data','FUNDS','market','window','$','loadTime','Date',date+fresh+helper+'return paintDailyStatus;')(data,ids.map(id=>({id})),f=>rows.find(x=>x.id===f.id),{ISA_US_SIGNAL:{session:()=>({expected:mode==='noExpected'?null:'20261215'})}},()=>el,'2026-12-16T08:13:54Z',class extends Date{static now(){return now}});
 paint();
 const expected={old:'0/5',full:'5/5',partial:'4/5',none:'0/5',noExpected:'확인 대기'}[mode];
 assert.ok(el.textContent.includes(expected),mode);
 if(mode==='full')assert.ok(el.textContent.includes('사용 일봉 기준 2026-12-15'));
 if(mode==='partial')assert.ok(el.textContent.includes('2026-12-14~2026-12-15'));
}
assert.ok(s.includes('mergePrivateRows();paintDailyStatus();render()'));
console.log('PASS: US status updates on verified private daily merge and reports actual used dates');
