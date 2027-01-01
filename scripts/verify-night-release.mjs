import {createServer} from 'node:http';
import {spawn,execFileSync} from 'node:child_process';
import {mkdtemp,readFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import assert from 'node:assert/strict';
import {setTimeout as delay} from 'node:timers/promises';
const testScript="const $=id=>document.getElementById(id);\nconst check=(v,m)=>{if(!v)throw Error(m)};\ntry{\n check(document.querySelector('header a').href===location.origin+'/Jungho/','return route');\n check($('budget').value===''&&$('ratio').value==='','unexpected defaults');\n $('budget').value='100000';$('ratio').value='70';$('simulation').requestSubmit();\n check($('base-total').textContent==='7,000원','allocation entry integration');\n $('run-backtest').click();\n check($('backtest-results').children.length===5,'backtest results count');\n check($('backtest-results').children[4].textContent.includes('60,000원'),'cash display');\n check([...$('backtest-results').children].every(x=>x.textContent.includes('150,000원')),'valuation display');\n check($('backtest-status').textContent.includes('주문 없음'),'safety notice');\n $('run-backtest').click();check($('backtest-results').children.length===5,'duplicate rows');\n check(document.documentElement.scrollWidth<=innerWidth+1,'horizontal overflow');\n check(localStorage.length===0&&sessionStorage.length===0,'unexpected storage');\n document.body.dataset.allocationTest='PASS';\n}catch(e){document.body.dataset.allocationTest='FAIL:'+e.message;}";
const dir=await mkdtemp(join(tmpdir(),'ieum-night-package-'));
execFileSync('bash',['scripts/package-night-research.sh',dir]);
const html=await readFile(join(dir,'research/allocation-screen/index.html'),'utf8');
assert.match(await readFile('index.html','utf8'),/href="\.\/research\/allocation-screen\/"/);
assert.match(await readFile('.github/workflows/pages.yml','utf8'),/bash scripts\/package-night-research.sh site/);
assert.match(html,/connect-src 'none'/);
const route='/Jungho/research/allocation-screen';
const allowed=new Set(["/Jungho/research/allocation-integrated.mjs","/Jungho/research/allocation-screen/screen.mjs","/Jungho/research/allocation.mjs","/Jungho/research/backtest-allocation-plans.mjs","/Jungho/research/backtest-compare.mjs","/Jungho/research/backtest-cycle.mjs","/Jungho/research/backtest-fill.mjs","/Jungho/research/backtest-full.mjs","/Jungho/research/backtest-ledger.mjs","/Jungho/research/backtest-order-simulation.mjs","/Jungho/research/backtest-performance.mjs","/Jungho/research/backtest-period.mjs","/Jungho/research/backtest-spending.mjs","/Jungho/research/backtest-valuation.mjs","/Jungho/research/opportunity.mjs","/Jungho/research/allocation-screen/backtest-view.mjs","/Jungho/research/allocation-screen/backtest-fixture.mjs"]);
const server=createServer(async(req,res)=>{
 try{
 if(req.method!=='GET'){res.writeHead(404).end();return;}
 if(req.url===route+'/'){res.writeHead(200,{'content-type':'text/html; charset=utf-8'}).end(html.replace('</body>','<script type="module" src="./test.mjs"></script></body>'));return;}
 if(req.url===route+'/test.mjs'){res.writeHead(200,{'content-type':'text/javascript'}).end(testScript);return;}
 if(allowed.has(req.url)){res.writeHead(200,{'content-type':'text/javascript'}).end(await readFile(join(dir,req.url.slice('/Jungho/'.length))));return;}
 res.writeHead(404).end();
 }catch{res.writeHead(500).end();}
});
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
  console.log('PASS mobile viewport 390px: mobile breakpoint, release route, allocation entry, backtest comparison, no overflow or storage');
 }finally{socket?.close();chrome.kill('SIGKILL');await exited;await rm(profile,{recursive:true,force:true});}
}try{
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const url='http://127.0.0.1:'+server.address().port;
 assert.equal((await fetch(url+'/Jungho/quotes.json')).status,404);
 await verifyMobile(url+route);
 console.log('PASS new production subpath, packaging, comparison screen, storage and viewport');
}finally{await new Promise(r=>server.close(r));await rm(dir,{recursive:true,force:true});}
