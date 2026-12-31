import {createAllocationScreenServer} from './allocation-screen-server.mjs';
import {spawn} from 'node:child_process';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import assert from 'node:assert/strict';
const testScript=String.raw`
const $=id=>document.getElementById(id);
const check=(value,message)=>{if(!value)throw Error(message)};
const set=(id,value)=>{$(id).value=value;$(id).dispatchEvent(new Event('input',{bubbles:true}));};
const submit=()=>$('simulation').requestSubmit();
try{
 check($('details').hidden,'initial results must be hidden');
 check($('budget').value===''&&$('ratio').value==='','no default investment assumptions');
 set('budget','100000');set('ratio','70');submit();
 check(!$('details').hidden,'ready result hidden');
 check($('base-total').textContent==='7,000원','base total');
 check($('opportunity-total').textContent==='0원','opportunity block');
 check($('rows').children.length===2,'two synthetic rows');
 set('us-signal','HOLD');check($('details').hidden,'stale result visible');submit();
 check($('base-total').textContent==='3,500원','hold not excluded');
 set('kr-weight','60');submit();
 check($('details').hidden&&$('status').textContent.includes('100%'),'weight overflow');
 check($('base-total').textContent==='','stale amount remains');
 set('kr-weight','50');set('spent','71000');submit();
 check($('details').hidden&&$('status').textContent.includes('초과'),'overspent block');
 set('spent','0');submit();check(!$('details').hidden,'recovery');
 check(document.documentElement.scrollWidth<=innerWidth+1,'horizontal overflow');
 check(localStorage.length===0&&sessionStorage.length===0,'unexpected storage');
 document.body.dataset.allocationViewport=String(innerWidth);document.body.dataset.allocationTest='PASS';
}catch(e){document.body.dataset.allocationTest='FAIL:'+e.message;}
`;
const server=createAllocationScreenServer({testScript});
try{
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const url='http://127.0.0.1:'+server.address().port;
 const response=await fetch(url+'/');
 assert.match(response.headers.get('content-security-policy'),/connect-src 'none'/);
 for(const path of ['/index.html','/quotes.json','/research/note-owner-incremental-vault.mjs','/api/order']) assert.equal((await fetch(url+path)).status,404);
 assert.equal((await fetch(url+'/',{method:'POST'})).status,404);
 for(const size of ['1100,844','390,844']){
  const profile=await mkdtemp(join(tmpdir(),'ieum-allocation-'));
  try{
   const chrome=spawn(process.env.CHROME_BIN||'google-chrome',['--headless','--no-sandbox','--disable-dev-shm-usage','--disable-background-networking','--no-first-run','--no-proxy-server','--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1','--user-data-dir='+profile,'--window-size='+size,'--virtual-time-budget=4000','--dump-dom',url+'/'],{stdio:['ignore','pipe','pipe']});
   let html='',err='';chrome.stdout.on('data',x=>html+=x);chrome.stderr.on('data',x=>err+=x);
   const timer=setTimeout(()=>chrome.kill('SIGKILL'),30000);
   const code=await new Promise((r,j)=>{chrome.on('error',j);chrome.on('close',r)}).finally(()=>clearTimeout(timer));
   assert.equal(code,0,'browser exit: '+err.slice(-600));
   assert.match(html,/data-allocation-test="PASS"/,html.match(/data-allocation-test="[^"]+"/)?.[0]??'test script did not run');
   assert.ok(!/Refused to execute script.*Content Security Policy/.test(err),'CSP script failure');
   console.log('PASS allocation screen '+size+' actual viewport '+(html.match(/data-allocation-viewport="(\d+)"/)?.[1]??'unknown')+': form, calculate, HOLD, invalid weight, overspent, recovery, no overflow or storage');
  }finally{await rm(profile,{recursive:true,force:true});}
 }
}finally{await new Promise(r=>server.close(r));}
