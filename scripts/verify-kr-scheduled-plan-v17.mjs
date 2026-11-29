import assert from 'node:assert/strict';
import {krScheduledPlan as plan} from '../kr-scheduled-plan-v17.mjs';
const id='KR:KRX-ETF:329200';
const p={schema:'watchlist-v17',catalog:{[id]:{market:'KR',venue:'KRX-ETF',symbol:'329200'}},holdings:{['kiwoom-isa|'+id]:{instrumentId:id,archived:false},['toss-kr|'+id]:{instrumentId:id,archived:false}}};
assert.deepEqual(plan(p),{instruments:[{venue:'KRX-ETF',symbol:'329200'}]});
assert.throws(()=>plan(null));
assert.throws(()=>plan({...p,catalog:{}}));
console.log('PASS Korean scheduled registry plan');
