// Isolated KRX read-only sample probe; never print raw prices or credentials.
import fs from 'node:fs';
import {createHash} from 'node:crypto';
const key=(process.env.KRX_AUTH_KEY||'').trim();
const finish=(reason)=>{console.log('STOP',reason);process.exit(1)};
if(!key)finish('existing key unavailable');
const now=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Seoul',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date()).replaceAll('-','');
if(now!=='20261226')finish('one-day diagnostic expired');
const base=JSON.parse(fs.readFileSync('research/historical-evidence-20261226.json'));
const sup=JSON.parse(fs.readFileSync('research/historical-evidence-kr-supplement-20261226.json'));
const days=['20251215','20260626','20261224'];
if(days.some(d=>!sup.KR.observedSessions.includes(d)))finish('reference date unavailable');
const groups=[['KRX-ETF','etp/etf_bydd_trd',['329200','0167B0','469070','0131V0','455030','278530','0229F0','228810']],['KOSPI','sto/stk_bydd_trd',['003280']],['KOSDAQ','sto/ksq_bydd_trd',['321370']]];
const listing=new Map([...base.listings,...sup.listingSupplement].map(x=>[x.instrumentId,x.date]));
const safe=v=>{const s=String(v??'').trim();if(!/^(?:[0-9]+|[0-9]{1,3}(?:,[0-9]{3})+)$/.test(s))return null;const n=Number(s.replaceAll(',',''));return Number.isSafeInteger(n)&&n>=0?n:null};
let calls=0,total=0,target=0,issues=0;
const counts=new Map(groups.flatMap(([venue,,codes])=>codes.map(code=>[code,{expected:days.filter(d=>d>=listing.get('KR:'+venue+':'+code)).length,valid:0}])));
for(const day of days)for(const [venue,path,codes] of groups){
 const expected=codes.filter(code=>{const d=listing.get('KR:'+venue+':'+code);if(!/^\d{8}$/.test(d??''))finish('listing reference missing');return day>=d});
 target+=expected.length;
 if(++calls>9)finish('request budget');
 let r;try{r=await fetch('https://data-dbg.krx.co.kr/svc/apis/'+path+'?basDd='+day,{headers:{AUTH_KEY:key,Accept:'application/json'},redirect:'error',signal:AbortSignal.timeout(15000)})}catch{finish('network or timeout')}
 console.log('REQUEST',venue,day,'HTTP',r.status,'call',calls);
 if(!r.ok)finish('HTTP '+r.status);
 let p;try{p=await r.json()}catch{finish('invalid JSON')}
 if(!Array.isArray(p?.OutBlock_1))finish('invalid schema');
 const seen=new Set(),valid=new Map(),bad=new Set();
 for(const row of p.OutBlock_1){
  const ids=[row.ISU_SRT_CD,row.ISU_CD,row.ISU_SHORT_CD,row.SRT_CD].map(x=>String(x??'').trim().toUpperCase().replace(/^A(?=[0-9A-Z]{6}$)/,'')).filter(x=>codes.includes(x));
  const uniq=[...new Set(ids)];if(!uniq.length)continue;if(uniq.length!==1)finish('ambiguous symbol');
  const code=uniq[0];
  if(!expected.includes(code)||String(row.BAS_DD??'').replaceAll('-','')!==day){bad.add(code);continue}
  if(seen.has(code)){bad.add(code);continue}seen.add(code);
  const vals=['TDD_OPNPRC','TDD_HGPRC','TDD_LWPRC','TDD_CLSPRC','ACC_TRDVOL'].map(k=>safe(row[k]));
  const [o,h,l,c,v]=vals;
  if(vals.includes(null)||o<=0||h<=0||l<=0||c<=0||h<Math.max(o,c)||l>Math.min(o,c)||l>h){bad.add(code);continue}
  valid.set(code,vals);
 }
 for(const code of bad)valid.delete(code);
 for(const code of valid.keys())counts.get(code).valid++;
 issues+=bad.size; total+=valid.size;
 const hash=createHash('sha256').update(JSON.stringify([...valid.entries()].sort())).digest('hex');
 console.log('RESULT',venue,day,'sourceRows',p.OutBlock_1.length,'valid',valid.size,'expected',expected.length,'invalid',bad.size,'sha256',hash);
}
for(const [code,x] of counts)console.log('SYMBOL',code,'valid',x.valid,'expected',x.expected);
console.log('TOTAL verified',total,'expected',target,'calls',calls,'invalid',issues,'sample only; no raw rows stored');
if(total!==target||issues||calls!==9)process.exitCode=1;
