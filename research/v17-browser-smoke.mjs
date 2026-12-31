import {chromium} from 'playwright';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {resolve,extname,sep} from 'node:path';
import assert from 'node:assert/strict';
const root=resolve('v17-validation-bundle/preview');
const types={'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.json':'application/json','.svg':'image/svg+xml','.png':'image/png'};
const server=createServer(async(req,res)=>{
 try{const file=resolve(root,'.'+new URL(req.url,'http://localhost').pathname);
 if(!file.startsWith(root+sep))throw Error('path');
 const bytes=await readFile(file);res.writeHead(200,{'Content-Type':types[extname(file)]||'application/octet-stream'});res.end(bytes);
 }catch{res.writeHead(404);res.end();}
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const origin='http://127.0.0.1:'+server.address().port;
let browser;
try{
 browser=await chromium.launch({headless:true});
 for(const width of [1280,390]){
 const page=await browser.newPage({viewport:{width,height:900}});
 const errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 page.on('response',r=>{if(r.url().startsWith(origin)&&r.status()>=400)errors.push(r.status()+' '+r.url());});
 await page.route('**/*',r=>r.request().url().startsWith(origin+'/')?r.continue():r.abort());
 await page.goto(origin+'/readonly-preview-v17.html',{waitUntil:'load'});
 await page.evaluate(async()=>{const m=await import('./dashboard-unified-v17.mjs');if(typeof m.mountUnified!=='function')throw Error('missing mount');});
 assert.equal(await page.locator('.ieum-brand img').evaluate(i=>i.complete&&i.naturalWidth>0),true);
 assert.equal(await page.locator('#v17-unified-status').count(),1);
 assert.deepEqual(errors,[]);
 await page.close();
 }
}finally{await browser?.close();await new Promise(r=>server.close(r));}
