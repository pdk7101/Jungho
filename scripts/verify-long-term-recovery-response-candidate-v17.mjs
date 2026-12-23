import assert from 'node:assert/strict';
import {validateRecoveryResponse as validate} from '../long-term-recovery-response-candidate-v17.mjs';
const dates=['20260306','20260309'],calendar={market:'US',verified:true,actualSessionsConfirmed:true,sessions:dates,expectedDate:dates.at(-1)};
const job={profile:'US_HISTORY',provider:'ALPACA',symbol:'SCHD',from:dates[0],to:dates[1],missingDates:dates,key:'ALPACA:SCHD:'+dates.join(':')};
const evidence={provider:'ALPACA',requestKey:job.key,priceBasis:'raw',symbol:job.symbol,from:job.from,to:job.to,timeframe:'1Day',feed:'sip',adjustment:'raw'};
const row=t=>({t,o:10,h:12,l:9,c:11,v:100});
const payload={symbol:'SCHD',bars:[row('2026-03-06T05:00:00Z'),row('2026-03-09T04:00:00Z')],next_page_token:null};
const input={job,calendar,evidence,status:200,payload};
const full=validate(input);assert.equal(full.state,'complete');assert.deepEqual(full.bars.map(b=>b.date),dates);assert.equal(full.bars[0].priceBasis,'raw');assert.equal(full.splitConsistent,false);assert.equal(full.recordsVerified,false);
const partial=validate({...input,payload:{...payload,bars:[payload.bars[0]]}});assert.equal(partial.state,'partial');assert.deepEqual(partial.remaining,[dates[1]]);assert.equal(partial.notice.reason,'data_incomplete');
for(const altered of [{...payload,next_page_token:'next'},{symbol:'SCHD',bars:payload.bars},{...payload,symbol:'SPYM'},{...payload,bars:[payload.bars[0],payload.bars[0]]},{...payload,bars:[row('2026-03-09T05:00:00Z')]},{...payload,bars:[row('2026-03-08T05:00:00Z')]},{...payload,bars:[row('2026-02-30T05:00:00Z')]},{...payload,bars:[{...payload.bars[0],h:8}]},{...payload,bars:[{...payload.bars[0],v:-1}]}]){
 const r=validate({...input,payload:altered});assert.equal(r.state,'rejected');assert.equal(r.bars.length,0);assert.equal(r.automaticPagination,false);
}
assert.equal(validate({...input,evidence:{...evidence,adjustment:'split'}}).reason,'request_evidence_unconfirmed');
assert.equal(validate({...input,calendar:{...calendar,actualSessionsConfirmed:false}}).reason,'invalid_plan');
assert.equal(validate({...input,job:{...job,missingDates:[dates[1]]}}).reason,'invalid_plan');
assert.equal(validate({...input,status:429}).notice.reason,'rate_limited');assert.equal(validate({...input,status:429}).bars.length,0);
assert.equal(validate({...input,status:503}).reason,'upstream_failure');
const krJob={provider:'KRX',profile:'KRX',venue:'ETF',date:'20260309',codes:['069500','0167B0'],key:'KRX:ETF:20260309'};
const krCalendar={...calendar,market:'KR'};
const krEvidence={provider:'KRX',requestKey:krJob.key,priceBasis:'raw',venue:'ETF',date:krJob.date};
const krRow=s=>({BAS_DD:krJob.date,ISU_SRT_CD:s,TDD_OPNPRC:'100',TDD_HGPRC:'110',TDD_LWPRC:'90',TDD_CLSPRC:'105',ACC_TRDVOL:'10'});
const ki={job:krJob,calendar:krCalendar,evidence:krEvidence,status:200,payload:{OutBlock_1:[krRow('069500'),krRow('0167B0')]}};
assert.equal(validate(ki).state,'complete');assert.equal(validate({...ki,payload:{OutBlock_1:[krRow('069500')]}}).state,'partial');
const conflict=validate({...ki,payload:{OutBlock_1:[krRow('069500'),{...krRow('069500'),TDD_CLSPRC:'104'},krRow('0167B0')]}});
assert.deepEqual(conflict.remaining,['069500']);assert.equal(conflict.bars.length,1);assert.equal(validate({...ki,status:429}).notice.source,'RECOVERY_KRX');
assert.equal(validate({...ki,evidence:{...krEvidence,venue:'KOSPI'}}).bars.length,0);
assert.equal(full.networkRequests,0);assert.equal(full.storageWrites,0);assert.equal(full.automaticRetry,false);
console.log('PASS recovery response: US DST midnight, exact identity and range, raw basis, missing/invalid/duplicate rows, explicit pagination, KRX reuse, 429 and no writes');
