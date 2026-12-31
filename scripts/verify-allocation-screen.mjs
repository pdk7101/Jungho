import {createAllocationScreenServer} from './allocation-screen-server.mjs';
import {spawn} from 'node:child_process';
import {mkdtemp,readFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import assert from 'node:assert/strict';
import {setTimeout as delay} from 'node:timers/promises';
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
const browserArgs=['--headless','--no-sandbox','--disable-dev-shm-usage','--disable-background-networking','--no-first-run','--no-proxy-server','--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1'];
async function verifyMobile(url){
 const profile=await mkdtemp(join(tmpdir(),'ieum-allocation-mobile-'));
 const chrome=spawn(process.env.CHROME_BIN||'google-chrome',[...browserArgs,'--user-data-dir='+profile,'--remote-debugging-port=0','about:blank'],{stdio:'ignore'});
 let socket;
 const exited=new Promise(r=>{chrome.once('close',r);chrome.once('error',r);});
 const deadline=Date.now()+20000;
 const waitFor=async fn=>{while(Date.now()<deadline){const value=await fn();if(value)return value;await delay(100);}throw Error('mobile browser timed out');};
 try{
  const port=await waitFor(async()=>{try{return (await readFile(join(profile,'DevToolsActivePort'),'utf8')).split('\n')[0];}catch{return null;}});
  const pages=await (await fetch('http://127.0.0.1:'+port+'/json/list')).json();
  const page=pages.find(p=>p.type==='page');assert.ok(page,'missing DevTools page');
  socket=new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((r,j)=>{const timer=setTimeout(()=>j(Error('DevTools open timeout')),5000);socket.addEventListener('open',()=>{clearTimeout(timer);r();},{once:true});socket.addEventListener('error',()=>{clearTimeout(timer);j(Error('DevTools connection failed'));},{once:true});});
  let id=0;const pending=new Map();
  socket.addEventListener('message',event=>{const reply=JSON.parse(event.data);const handle=pending.get(reply.id);if(handle){pending.delete(reply.id);clearTimeout(handle.timer);if(reply.error)handle.reject(Error(reply.error.message));else handle.resolve(reply.result);}});
  const send=(method,params={})=>new Promise((resolve,reject)=>{const key=++id;const timer=setTimeout(()=>{pending.delete(key);reject(Error(method+' timed out'));},5000);pending.set(key,{resolve,reject,timer});socket.send(JSON.stringify({id:key,method,params}));});
  await send('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});
  const nav=await send('Page.navigate',{url:url+'/'});
  assert.ok(!nav.errorText,nav.errorText);
  const result=await waitFor(async()=>{try{const reply=await send('Runtime.evaluate',{expression:'document.body?.dataset.allocationTest && ({status:document.body.dataset.allocationTest, width:innerWidth, mobile:matchMedia("(max-width:480px)").matches})',returnByValue:true});return reply.result?.value||null;}catch(e){if(/context|navigation/i.test(e.message))return null;throw e;}});
  assert.equal(result.status,'PASS');assert.equal(result.width,390);assert.equal(result.mobile,true);
  console.log('PASS mobile viewport 390px: mobile breakpoint, form, calculation, blocking, no overflow or storage');
 }finally{socket?.close();chrome.kill('SIGKILL');await exited;await rm(profile,{recursive:true,force:true});}
}
try{
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const url='http://127.0.0.1:'+server.address().port;
 const response=await fetch(url+'/');
 assert.match(response.headers.get('content-security-policy'),/connect-src 'none'/);
 for(const path of ['/index.html','/quotes.json','/research/note-owner-incremental-vault.mjs','/api/order']) assert.equal((await fetch(url+path)).status,404);
 assert.equal((await fetch(url+'/',{method:'POST'})).status,404);
 if(!process.argv.includes('--mobile-only'))for(const size of ['1100,844']){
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
 await verifyMobile(url);
}finally{await new Promise(r=>server.close(r));}
