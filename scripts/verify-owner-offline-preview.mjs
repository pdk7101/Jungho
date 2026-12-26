// Verify actual offline package on a loopback-only static server, no real API calls.
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import fs from 'node:fs/promises';
const root='ieum-owner-offline-preview';
const file=root+'/preview/index.html',original=await fs.readFile(file,'utf8');
// Temporary assertion script is removed before artifact upload.
const probe='<script>window.addEventListener("load",()=>{try{const b=document.querySelector(".ieum-brand img");if(!b||!b.complete||!b.naturalWidth)throw Error("logo");if(!document.body.textContent.includes("오프라인 화면 검토판"))throw Error("banner");const badges=[...document.querySelectorAll("#funds .fund[data-id] .status")];if(badges.length!==6||badges.some(x=>x.textContent.trim()!=="보류"))throw Error("direction");if([...document.querySelectorAll("input[type=password]")].some(e=>!e.disabled))throw Error("password");if(document.documentElement.scrollWidth>innerWidth+2)throw Error("overflow");document.body.dataset.offlineSmoke="PASS"}catch(e){document.body.dataset.offlineSmoke="FAIL:"+e.message}});</script>';
const server=spawn('python3',[root+'/preview_server.py','--no-open'],{stdio:['ignore','pipe','ignore']});
try{
 const url=await new Promise((res,rej)=>{const timeout=setTimeout(()=>rej(Error('server timeout')),10000);server.stdout.on('data',d=>{const m=String(d).match(/http:\/\/127\.0\.0\.1:\d+\/index\.html/);if(m){clearTimeout(timeout);res(m[0]);}});server.on('error',rej);server.on('exit',()=>rej(Error('server exited')));});
 const r=await fetch(url);assert.equal(r.status,200);assert.match(r.headers.get('content-security-policy'),/connect-src 'self'/);assert.match(r.headers.get('content-security-policy'),/form-action 'none'/);
 const post=await fetch(url,{method:'POST',body:'synthetic'});assert.equal(post.status,405);
 await fs.writeFile(file,original.replace('</body>',probe+'</body>'));
 for(const width of [390,1100]){
  const chrome=spawn(process.env.CHROME_BIN||'google-chrome',['--headless','--no-sandbox','--disable-dev-shm-usage','--disable-background-networking','--window-size='+width+',844','--virtual-time-budget=6000','--dump-dom',url],{stdio:['ignore','pipe','ignore']});
  let html='';chrome.stdout.on('data',d=>html+=d.toString());const timer=setTimeout(()=>chrome.kill('SIGKILL'),30000);const exit=await new Promise((res,rej)=>{chrome.on('error',rej);chrome.on('close',res)}).finally(()=>clearTimeout(timer));assert.equal(exit,0);assert.ok(html.includes('data-offline-smoke="PASS"'),html.match(/data-offline-smoke="[^"]+"/)?.[0]||'offline smoke missing');console.log('PASS offline viewport',width);
 }
 console.log('PASS CSP, local-only server, POST blocked, password inputs disabled, withholding directions');
}finally{server.kill();await fs.writeFile(file,original);}
