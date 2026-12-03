import assert from 'node:assert/strict';
import {krScheduledPlan as plan} from '../kr-scheduled-plan-v17.mjs';
const id='KR:KRX-ETF:329200';
const p={schema:'watchlist-v17',catalog:{[id]:{market:'KR',venue:'KRX-ETF',symbol:'329200'}},holdings:{['kiwoom-isa|'+id]:{instrumentId:id,archived:false},['toss-kr|'+id]:{instrumentId:id,archived:false}}};
assert.deepEqual(plan(p),{instruments:[{venue:'KRX-ETF',symbol:'329200'}]});
assert.throws(()=>plan(null));
assert.throws(()=>plan({...p,catalog:{}}));
console.log('PASS Korean scheduled registry plan');

const added='KR:KOSPI:005930',archived='KR:KOSDAQ:035900',us='US:NASDAQ:QQQM';
const expanded={...p,catalog:{...p.catalog,[added]:{market:'KR',venue:'KOSPI',symbol:'005930'},[archived]:{market:'KR',venue:'KOSDAQ',symbol:'035900'},[us]:{market:'US',venue:'NASDAQ',symbol:'QQQM'}},holdings:{...p.holdings,['toss-kr|'+added]:{instrumentId:added,archived:false},['toss-kr|'+archived]:{instrumentId:archived,archived:true},['toss-us|'+us]:{instrumentId:us,archived:false}}};
assert.deepEqual(plan(expanded).instruments,[{venue:'KRX-ETF',symbol:'329200'},{venue:'KOSPI',symbol:'005930'}]);
assert.throws(()=>plan({...expanded,holdings:{...expanded.holdings,['toss-us|'+added]:{instrumentId:added,archived:false}}}));
console.log('PASS new Korean ticker discovery, archived exclusion, US separation and account validation');
