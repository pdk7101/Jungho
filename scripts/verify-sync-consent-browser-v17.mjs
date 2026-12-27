import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createRequire} from 'node:module';
const engines=createRequire(import.meta.url)('playwright');
const engine=process.env.IEUM_BROWSER_ENGINE||'chromium';
assert.ok(['chromium','firefox','webkit'].includes(engine),'unsupported engine');
const channel=process.env.IEUM_BROWSER_CHANNEL||'';
assert.ok(!channel||(engine==='chromium'&&['chrome','msedge'].includes(channel)),'unsupported channel');
const source=fs.readFileSync(new URL('../portfolio-sync.js',import.meta.url),'utf8');
const pageURL='https://pdk7101.github.io/Jungho/';
const worker='https://jungho-portfolio-sync.pdk7101.workers.dev/sync';
const token='synthetic-only-never-real-credential-123456';
const cfg='isa-portfolio-sync-config-v1',base='isa-portfolio-sync-base-v1',temp='isa-portfolio-sync-session-v1',tempBase='isa-portfolio-sync-session-base-v1';
const keys=source.match(/const KEYS=(\[.*?\]);/)[1].match(/'([^']+)'/g).map(k=>k.slice(1,-1));
const records=Object.fromEntries(keys.map(k=>[k,null]));records[keys[0]]=JSON.stringify({sample:{qty:2}});
const browser=await engines[engine].launch({headless:true,...(channel?{channel}:{}),...(engine==='chromium'&&!channel&&process.env.CHROMIUM_EXECUTABLE?{executablePath:process.env.CHROMIUM_EXECUTABLE}:{})});
const context=await browser.newContext({viewport:{width:390,height:844}});
const calls=[];
try{
 await context.route('**/*',async r=>{
  const u=r.request().url();
  if(u===pageURL)return r.fulfill({contentType:'text/html; charset=utf-8',body:'<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width"><div id="dashboard-settings"></div><script src="portfolio-sync.js"></script>'});
  if(u===pageURL+'portfolio-sync.js')return r.fulfill({contentType:'text/javascript; charset=utf-8',body:source});
  if(u===worker){calls.push(r.request().method());return r.fulfill({contentType:'application/json',headers:{'access-control-allow-origin':'*','access-control-allow-headers':'authorization','access-control-allow-methods':'GET, OPTIONS'},body:JSON.stringify({revision:1,data:records})});}
  return r.abort();
 });
 const page=await context.newPage();
 page.on('pageerror',e=>console.log('Synthetic page error:',e.name));
 await page.goto(pageURL);
 await page.locator('#portfolio-sync-status').waitFor({state:'attached'});
 console.log('Initial panel mounted');
 const status=page.locator('#portfolio-sync-status');
 await page.waitForFunction(()=>document.querySelector('#portfolio-sync-status')?.textContent.includes('저장된 연결 없음')).catch(async e=>{console.log('Initial status:',await status.textContent());throw e});
 await page.locator('#portfolio-sync-panel summary').click();
 assert.equal(await page.locator('#portfolio-sync-remember').isChecked(),false);
 await page.locator('#portfolio-sync-token').fill(token);await page.locator('#portfolio-sync-connect').click();
 await page.locator('#portfolio-sync-cloud').waitFor({state:'visible'});
 // Import changes local records and deliberately reloads the document.
 await Promise.all([page.waitForEvent('load'),page.locator('#portfolio-sync-cloud').click()]);
 await page.waitForFunction(()=>document.querySelector('#portfolio-sync-status')?.textContent.includes('자동 동기화 완료'));
 assert.deepEqual(await page.evaluate(([cfg,base,temp,tempBase,key])=>[localStorage.getItem(cfg),localStorage.getItem(base),!!sessionStorage.getItem(temp),!!sessionStorage.getItem(tempBase),JSON.parse(localStorage.getItem(key)).sample.qty],[cfg,base,temp,tempBase,keys[0]]),[null,null,true,true,2]);
 const dbCount=async p=>p.evaluate(()=>new Promise((resolve,reject)=>{const q=indexedDB.open('isa-sync-device-v1',1);q.onsuccess=()=>{const db=q.result;const r=db.transaction('connection').objectStore('connection').count();r.onsuccess=()=>{db.close();resolve(r.result)};r.onerror=reject};q.onerror=reject;}));
 assert.equal(await dbCount(page),0);
 const tab=await context.newPage();await tab.goto(pageURL);await tab.waitForFunction(()=>document.querySelector('#portfolio-sync-status')?.textContent.includes('저장된 연결 없음'));
 assert.equal(await tab.evaluate(k=>sessionStorage.getItem(k),temp),null);
 await tab.close();
 await page.reload();await page.waitForFunction(()=>document.querySelector('#portfolio-sync-status')?.textContent.includes('자동 동기화 완료'));
 await page.locator('#portfolio-sync-panel summary').click();page.once('dialog',d=>d.accept());await page.locator('#portfolio-sync-disconnect').click();
 await page.waitForFunction(()=>document.querySelector('#portfolio-sync-status')?.textContent.includes('연결 해제 ·'));
 assert.deepEqual(await page.evaluate(([temp,tempBase,key])=>[sessionStorage.getItem(temp),sessionStorage.getItem(tempBase),JSON.parse(localStorage.getItem(key)).sample.qty],[temp,tempBase,keys[0]]),[null,null,2]);
 assert.equal(await dbCount(page),0);
 await page.locator('#portfolio-sync-token').fill(token);await page.locator('#portfolio-sync-remember').check();await page.locator('#portfolio-sync-connect').click();
 await page.waitForFunction(()=>document.querySelector('#portfolio-sync-status')?.textContent.includes('자동 동기화 완료'));
 assert.equal(await page.evaluate(k=>!!localStorage.getItem(k),cfg),true);assert.equal(await dbCount(page),1);
 await page.reload();await page.waitForFunction(()=>document.querySelector('#portfolio-sync-status')?.textContent.includes('자동 동기화 완료'));
 assert.equal(await page.locator('#portfolio-sync-remember').isChecked(),true);
 // A new tab in the same browser profile must restore explicit persistent consent.
 const rememberedTab=await context.newPage();await rememberedTab.goto(pageURL);
 await rememberedTab.waitForFunction(()=>document.querySelector('#portfolio-sync-status')?.textContent.includes('자동 동기화 완료'));
 assert.equal(await rememberedTab.locator('#portfolio-sync-remember').isChecked(),true);
 assert.equal(await rememberedTab.evaluate(k=>sessionStorage.getItem(k),temp),null);
 assert.equal(await dbCount(rememberedTab),1);
 await rememberedTab.close();
 assert.equal(calls.includes('PUT'),false);
 console.log('PASS '+(channel||engine)+': session restore, independent tab, explicit disconnect, remember opt-in, local/IDB separation and unchanged records');
}finally{await browser.close()}
