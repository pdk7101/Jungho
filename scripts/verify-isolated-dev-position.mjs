import {createIsolatedServer} from './isolated-dev-server.mjs';
import {spawn} from 'node:child_process';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import assert from 'node:assert/strict';
const server=createIsolatedServer({testPosition:true});
const profile=await mkdtemp(join(tmpdir(),'ieum-dev-browser-'));
try{
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const url='http://127.0.0.1:'+server.address().port+'/';
 const chrome=spawn(process.env.CHROME_BIN||'google-chrome',['--headless','--no-sandbox','--disable-dev-shm-usage','--disable-background-networking','--no-first-run','--no-proxy-server','--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1','--user-data-dir='+profile,'--window-size=1100,844','--virtual-time-budget=6000','--dump-dom',url],{stdio:['ignore','pipe','pipe']});
 let html='',err='';chrome.stdout.on('data',x=>html+=x);chrome.stderr.on('data',x=>err+=x);
 const timer=setTimeout(()=>chrome.kill('SIGKILL'),30000);
 const code=await new Promise((r,j)=>{chrome.on('error',j);chrome.on('close',r)}).finally(()=>clearTimeout(timer));
 assert.equal(code,0,'browser exit');
 assert.ok(html.includes('data-isolated-position="PASS"'),html.match(/data-isolated-position="[^"]+"/)?.[0]||'missing synthetic position result');
 assert.ok(!/Refused to execute script.*Content Security Policy/.test(err),'script CSP failure');
 console.log('PASS: synthetic quantity and average saved in isolated browser');
}finally{await new Promise(r=>server.close(r));await rm(profile,{recursive:true,force:true})}
