import {createInventoryScreenServer} from './history-inventory-screen-server.mjs';
import {spawn} from 'node:child_process';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import assert from 'node:assert/strict';
const testScript=`
const file=document.querySelector('#file'),status=document.querySelector('#status'),rows=document.querySelector('#rows');
const check=(v,m)=>{if(!v)throw Error(m)};
const load=async value=>{const dt=new DataTransfer();dt.items.add(new File([JSON.stringify(value)],'report.json',{type:'application/json'}));file.files=dt.files;file.dispatchEvent(new Event('change'));for(let i=0;i<100&&status.textContent==='파일 확인 중';i++)await new Promise(r=>setTimeout(r,10));};
try{
 const report={status:'WAIT',backtestReady:false,executionAuthorized:false,rows:[{market:'US',symbol:'DEMO',count:1,nominalDeficit:251,exactMissing:null,fxMissing:1}]};
 await load(report);check(rows.children.length===1&&rows.textContent.includes('251'),'valid report');check(status.textContent.includes('보류'),'lock');
 await load({...report,backtestReady:true});check(rows.children.length===0&&status.textContent.includes('확인'),'invalid report');
 check(document.documentElement.scrollWidth<=innerWidth+1,'overflow');
 check(localStorage.length===0&&sessionStorage.length===0,'storage');
 document.body.dataset.inventoryTest='PASS';
}catch(e){document.body.dataset.inventoryTest='FAIL:'+e.message;}
`;
const server=createInventoryScreenServer({testScript});
try{
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const url='http://127.0.0.1:'+server.address().port;
 assert.equal((await fetch(url+'/quotes.json')).status,404);
 for(const path of ['/screen.mjs','/report.mjs'])assert.equal((await fetch(url+path)).status,200,'missing module '+path);
 const profile=await mkdtemp(join(tmpdir(),'ieum-inventory-browser-'));
 try{
 const chrome=spawn(process.env.CHROME_BIN||'google-chrome',['--headless','--no-sandbox','--disable-dev-shm-usage','--disable-background-networking','--no-first-run','--no-proxy-server','--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1','--user-data-dir='+profile,'--window-size=1100,844','--virtual-time-budget=5000','--dump-dom',url+'/'],{stdio:['ignore','pipe','pipe']});
 let html='',err='';chrome.stdout.on('data',x=>html+=x);chrome.stderr.on('data',x=>err+=x);
 const timer=setTimeout(()=>chrome.kill('SIGKILL'),30000);
 const code=await new Promise((r,j)=>{chrome.on('error',j);chrome.on('close',r)}).finally(()=>clearTimeout(timer));
 assert.equal(code,0,err.slice(-500));assert.match(html,/data-inventory-test="PASS"/,html.match(/data-inventory-test="[^"]+"/)?.[0]??'test missing');
 console.log('PASS desktop browser report load, reject, clear, no storage');
 }finally{await rm(profile,{recursive:true,force:true});}
}finally{await new Promise(r=>server.close(r));}
