import assert from 'node:assert/strict';
import {summarizeReport} from '../research/history-inventory-screen/report.mjs';
const row={market:'US',symbol:'DEMO',count:1,nominalDeficit:251,exactMissing:null,fxMissing:1};
const r={status:'WAIT',backtestReady:false,executionAuthorized:false,rows:[row]};
assert.equal(summarizeReport(r).ok,true);
assert.equal(summarizeReport({...r,backtestReady:true}).ok,false);
assert.equal(summarizeReport({...r,rows:[{...row,symbol:'<script>'}]}).ok,false);
assert.equal(summarizeReport({...r,rows:[{...row,nominalDeficit:0}]}).ok,false);
console.log('PASS report presentation boundary');
