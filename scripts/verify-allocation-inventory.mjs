// Only the new inventory-to-allocation display connection.
import {createAllocationScreenServer} from './allocation-screen-server.mjs';
import {spawn} from 'node:child_process';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import assert from 'node:assert/strict';
const testScript=String.raw`
const $=id=>document.getElementById(id);
const check=(condition,message)=>{if(!condition)throw Error(message)};
const report={status:'WAIT',backtestReady:false,executionAuthorized:false,orders:[],rows:[
 {market:'KR',symbol:'003280',count:40,nominalDeficit:212,exactMissing:null},
 {market:'US',symbol:'JEPQ',count:252,nominalDeficit:0,exactMissing:null,fxMissing:2,adjustedCloseMissing:0}
]};
const choose=(value)=>{const d=new DataTransfer();if(value!==null)d.items.add(new File([JSON.stringify(value)],'report.json',{type:'application/json'}));$('inventory-file').files=d.files;$('inventory-file').dispatchEvent(new Event('change'));};
const wait=async()=>{for(let n=0;n<100;n++){if(!$('inventory-status').textContent.includes('확인 중'))return;await new Promise(r=>setTimeout(r,10));}throw Error('file read timeout');};
try{
 check($('inventory-rows').children.length===0,'initial empty');
 choose(report);await wait();
 check($('inventory-rows').children.length===2,'two displayed assets');
 check($('inventory-rows').textContent.includes('212개'),'nominal deficit');
 check($('inventory-rows').textContent.includes('환율 누락 2'),'FX gap');
 check($('inventory-status').textContent.includes('출처 미인증'),'untrusted');
 check($('inventory-status').textContent.includes('백테스트 보류'),'blocked');
 check($('details').hidden&&$('budget').value===''&&$('ratio').value==='','inventory must not calculate or populate budget');
 choose({...report,backtestReady:true});await wait();
 check($('inventory-rows').children.length===0,'forged ready clears rows');
 choose({...report,rows:[report.rows[0],report.rows[0]]});await wait();
 check($('inventory-rows').children.length===0,'duplicates rejected');
 choose({...report,orders:[{}]});await wait();
 check($('inventory-rows').children.length===0,'orders rejected');
 choose(report);choose(null);await wait();await new Promise(r=>setTimeout(r,50));
 check($('inventory-rows').children.length===0,'stale async results cleared');
 check(localStorage.length===0&&sessionStorage.length===0,'unexpected storage');
 document.body.dataset.inventoryTest='PASS';
}catch(e){document.body.dataset.inventoryTest='FAIL:'+e.message;}
`;
const server=createAllocationScreenServer({testScript});
let profile;
try{
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const url='http://127.0.0.1:'+server.address().port;
 for(const path of ['/research/allocation-screen/inventory.mjs','/research/history-inventory-screen/report.mjs'])assert.equal((await fetch(url+path)).status,200);
 assert.match((await fetch(url)).headers.get('content-security-policy'),/connect-src 'none'/);
 assert.equal((await fetch(url+'/api/order')).status,404);
 profile=await mkdtemp(join(tmpdir(),'ieum-inventory-'));
 const chrome=spawn(process.env.CHROME_BIN||'google-chrome',['--headless','--no-sandbox','--disable-dev-shm-usage','--disable-background-networking','--no-first-run','--no-proxy-server','--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1','--user-data-dir='+profile,'--window-size=1100,844','--virtual-time-budget=5000','--dump-dom',url+'/'],{stdio:['ignore','pipe','pipe']});
 let html='',err='';chrome.stdout.on('data',x=>html+=x);chrome.stderr.on('data',x=>err+=x);
 const timer=setTimeout(()=>chrome.kill('SIGKILL'),30000);
 const code=await new Promise((r,j)=>{chrome.on('error',j);chrome.on('close',r)}).finally(()=>clearTimeout(timer));
 assert.equal(code,0,err.slice(-1000));
 assert.match(html,/data-inventory-test="PASS"/,html.match(/data-inventory-test="[^"]+"/)?.[0]??'test script did not finish');
 console.log('PASS: inventory connection, missing evidence, no real calculations, fail closed, stale file clearing, no storage');
}finally{await new Promise(r=>server.close(r));if(profile)await rm(profile,{recursive:true,force:true});}
