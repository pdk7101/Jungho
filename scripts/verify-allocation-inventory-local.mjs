// Validate only the new controller and local HTTP routes without a browser.
import assert from 'node:assert/strict';
import {createAllocationScreenServer} from './allocation-screen-server.mjs';
class Element {
 constructor(){this.children=[];this.textContent='';this.files=[];}
 append(...items){this.children.push(...items);}
 replaceChildren(...items){this.children=items.flatMap(x=>x.fragment?x.children:[x]);}
 addEventListener(type,fn){this[type]=fn;}
}
const elements=Object.fromEntries(['inventory-file','inventory-status','inventory-rows'].map(k=>[k,new Element()]));
globalThis.document={getElementById:k=>{assert.ok(elements[k],'unexpected access to '+k);return elements[k];},createElement:()=>new Element(),createDocumentFragment:()=>Object.assign(new Element(),{fragment:true})};
await import('../research/allocation-screen/inventory.mjs');
const file=elements['inventory-file'],status=elements['inventory-status'],list=elements['inventory-rows'];
const report={status:'WAIT',backtestReady:false,executionAuthorized:false,orders:[],rows:[
 {market:'KR',symbol:'003280',count:40,nominalDeficit:212,exactMissing:null},
 {market:'US',symbol:'JEPQ',count:252,nominalDeficit:0,exactMissing:null,fxMissing:2,adjustedCloseMissing:0}
]};
const set=async value=>{file.files=value===null?[]:[{size:100,text:async()=>JSON.stringify(value)}];await file.change();};
await set(report);
assert.equal(list.children.length,2);assert.match(list.children[0].children[1].textContent,/212개/);
assert.match(list.children[1].children[1].textContent,/환율 누락 2/);
assert.match(status.textContent,/출처 미인증.*백테스트 보류/);
const bad=[{...report,backtestReady:true},{...report,executionAuthorized:true},{...report,orders:[{}]},{...report,rows:[report.rows[0],report.rows[0]]},{...report,rows:[]}];
for(const value of bad){await set(value);assert.equal(list.children.length,0);assert.match(status.textContent,/오류/);}
let resolveFile;
file.files=[{size:100,text:()=>new Promise(r=>{resolveFile=r;})}];
const pending=file.change();await set(null);resolveFile(JSON.stringify(report));await pending;
assert.equal(list.children.length,0);assert.match(status.textContent,/미선택/);
file.files=[{size:1024*1024+1,text:()=>{throw Error('should not read');}}];await file.change();
assert.equal(list.children.length,0);
const server=createAllocationScreenServer();
try{
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const url='http://127.0.0.1:'+server.address().port;
 const page=await fetch(url);assert.match(page.headers.get('content-security-policy'),/connect-src 'none'/);
 const html=await page.text();assert.match(html,/id="inventory-file"/);assert.match(html,/allocation-screen\/inventory.mjs/);
 for(const path of ['/research/allocation-screen/inventory.mjs','/research/history-inventory-screen/report.mjs'])assert.equal((await fetch(url+path)).status,200);
 assert.equal((await fetch(url+'/api/order')).status,404);
 assert.equal((await fetch(url+'/',{method:'POST'})).status,404);
}finally{await new Promise(r=>server.close(r));}
console.log('PASS: new inventory display, evidence gaps, rejected report flags, duplicates, empty/oversize, stale async response, isolated HTTP boundaries');
