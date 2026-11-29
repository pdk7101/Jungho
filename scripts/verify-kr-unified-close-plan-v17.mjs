import assert from 'node:assert/strict';
import {krUnifiedClosePlan as plan} from '../kr-unified-close-plan-v17.mjs';
const calendar={verified:true,source:'synthetic test only',sessions:{}},dates=[];
for(let i=0;i<91;i++){const d=new Date(Date.UTC(2026,8,1+i)),key=d.toISOString().slice(0,10).replaceAll('-','');calendar.sessions[key]=[0,6].includes(d.getUTCDay())?null:{open:540,ready:990};if(calendar.sessions[key]&&key<='20261127')dates.push(key);}
const history={},quotes={},basis={};
for(const symbol of ['469070','0131V0','0167B0','329200','455030','278530']){
 history[symbol]=dates.slice(-40).map((date,i)=>({code:symbol,date,open:9000,high:10000,low:8500,close:9000,volume:100}));
 quotes[symbol]={symbol,date:'20261127',close:9000};basis[symbol]={qty:1,avgKRW:9500};
}
const base={now:new Date('2026-11-29T11:00:00Z'),calendar,history,quotes,basis,settings:{capMode:'manual',robotCap:9500,spaceCap:9500,solCap:9500,trBase:10000,dailyBudget:40000},settingsConfirmed:true,trQty:1};
const x=plan(base);assert.equal(x.rows.robot.type,'buy');assert.equal(x.rows.space.type,'buy');assert.equal(x.rows.sol.qty,0);assert.equal(x.rows.reit.qty,1);assert.equal(x.rows.sofr.qty,1);assert.equal(x.rows.tr.watch.reached,true);assert.equal(x.estimated,36000);
assert.equal(plan({...base,settings:{...base.settings,dailyBudget:35000}}).rows.robot.type,'wait');
for(const p of [{calendar:null},{settingsConfirmed:false}])assert.ok(Object.values(plan({...base,...p}).rows).every(r=>r.type==='wait'));
for(const p of [{history:{...history,'469070':history['469070'].slice(1)}},{quotes:{...quotes,'469070':{...quotes['469070'],close:9001}}},{basis:{...basis,'469070':null}}]){
 const y=plan({...base,...p});assert.equal(y.rows.robot.type,'wait');assert.equal(y.rows.sol.type,'wait');assert.equal(y.rows.reit.type,'wait');
}
console.log('PASS integrated six ETF next-session plan');
