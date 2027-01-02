// Independent loopback-only research server. No production files or API routes.
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {resolve,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
const root=resolve(dirname(fileURLToPath(import.meta.url)),'..');
const routes=new Map([
 ['/', ['research/allocation-screen/index.html','text/html; charset=utf-8']],
 ...['research/allocation-screen/screen.mjs','research/allocation-screen/inventory.mjs','research/history-inventory-screen/report.mjs','research/allocation-integrated.mjs','research/allocation.mjs','research/opportunity.mjs'].map(path=>['/'+path,[path,'text/javascript; charset=utf-8']])
]);
export function createAllocationScreenServer({testScript}={}){
 return createServer(async(req,res)=>{
  res.setHeader('Content-Security-Policy',"default-src 'none'; script-src 'self'; style-src 'unsafe-inline'; connect-src 'none'; form-action 'none'; base-uri 'none'; frame-ancestors 'none'");
  res.setHeader('Cache-Control','no-store');res.setHeader('X-Content-Type-Options','nosniff');
  if(req.method==='GET'&&req.url==='/__test.mjs'&&typeof testScript==='string'){res.setHeader('Content-Type','text/javascript; charset=utf-8');return res.end(testScript);}
  const route=req.method==='GET'&&routes.get(req.url);
  if(!route){res.writeHead(404);return res.end('Not available');}
  try{const data=await readFile(resolve(root,route[0]),'utf8');res.setHeader('Content-Type',route[1]);res.end(req.url==='/'&&typeof testScript==='string'?data.replace('</body>','<script type="module" src="/__test.mjs"></script></body>'):data);}
  catch{res.writeHead(404);res.end('Missing research asset');}
 });
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 createAllocationScreenServer().listen(0,'127.0.0.1',function(){console.log('Allocation research: http://127.0.0.1:'+this.address().port+'/');});
}
