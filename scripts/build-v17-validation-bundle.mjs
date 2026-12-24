// Build only explicit v17 preview assets. No production data, credentials or live deployment.
import fs from 'node:fs/promises';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
const root=new URL('../',import.meta.url);
const dest=path.resolve('v17-validation-bundle');
const staticFiles=['readonly-preview-v17.html','index.html','live-prices.js','private-krx-client.js','insights.js','personal-us-live.js','us-dashboard.js','us-krw.js','us-signals.js','unattended-orders.js','portfolio-import.js','intraday-signals.js','portfolio-totals.js','personal-toss-client.js','account-summary.js','kr-dividends.js','portfolio-sync.js','dashboard-v17-extension.mjs','dashboard-unified-v17.mjs','kr-decision-v17.mjs','kr-calendar-v17.mjs','kr-unified-close-plan-v17.mjs','kr-history-analysis-v17.mjs','kr-history-store-v17.mjs','kr-cap-engine-v17.mjs','kr-linked-close-plan-v17.mjs','kr-scheduled-close-plan-v17.mjs','kr-close-budget-v17.mjs','kr-close-entry-v17.mjs','kr-pair-engine-v17.mjs','kr-tr-watch-v17.mjs','dashboard-auto-v17.mjs','payout-unified-v17.mjs','registry-preview-v17.html','portfolio-recovery-preview-v17.html','registry-ui-page.mjs','kr-close-file-page-v17.mjs','kr-close-file-preview-v17.mjs','registry-ui-preview.mjs','instrument-registry.mjs','legacy-registry-preview.mjs','registry-cloud-client-v17.mjs','registry-krx-client-v17.mjs','registry-valuation-v17.mjs','registry-position-client-v17.mjs','registry-consolidated-v17.mjs','portfolio-recovery-page-v17.mjs','portfolio-recovery-v17.mjs','scripts/us-close-calendar.mjs','collection-alert-ui-v17.mjs','long-term-accumulation-view-v17.mjs','long-term-allocation-candidate-v17.mjs','long-term-backtest-data-intake-candidate-v17.mjs','long-term-cache-export-candidate-v17.mjs','long-term-collection-alert-candidate-v17.mjs','long-term-core-price-view-v17.mjs','long-term-dividend-ledger-candidate-v17.mjs','long-term-fx-candidate-v17.mjs','long-term-instrument-registry-candidate-v17.mjs','long-term-integrated-candidate-v17.mjs','long-term-krx-history-adapter-candidate-v17.mjs','long-term-matched-backtest-view-candidate-v17.mjs','long-term-opportunity-candidate-v17.mjs','long-term-order-price-candidate-v17.mjs','long-term-raw-history-intake-candidate-v17.mjs','long-term-registered-opportunity-view-v17.mjs','long-term-review-management-candidate-v17.mjs','long-term-risk-candidate-v17.mjs'];
const workers=['private-us-scheduled-worker-v17.js','private-krx-etf-worker.js','private-portfolio-sync-worker.js'];
 // The future production deployment must ship the same dependencies as the
 // validated dashboard, without publishing synthetic fixtures or Workers.
 const productionWorkflow=await fs.readFile(new URL('.github/workflows/pages.yml',root),'utf8');
 const productionAssets=new Set();
 for(const line of productionWorkflow.split('\n')){
  const m=line.trim().match(/^cp (.+) (site\/|site\/scripts\/)$/);
  if(m)for(const name of m[1].split(/\s+/))productionAssets.add(name);
 }
 for(const name of staticFiles.filter(n=>n!=='readonly-preview-v17.html')){
  if(!productionAssets.has(name))throw Error('Production Pages dependency missing: '+name);
 }
 for(const name of workers)if(productionAssets.has(name))throw Error('Private Worker in production Pages assets: '+name);
 console.log('PASS: future production Pages asset list includes validated dashboard dependencies');
 // Pin the observed production scheduling contract and existing isolated page
 // during release preparation. Update only with explicit authorization.
 const currentProductionCron=['25 08 * * 1-5','15 09 * * 1-5','35 22 * * 1-5','15 23 * * 1-5','30 0 * * 2-6'];
 const candidateCron=Array.from(productionWorkflow.matchAll(/^\s*- cron: '([^']+)'\s*$/gm),m=>m[1]);
 if(JSON.stringify(candidateCron)!==JSON.stringify(currentProductionCron))throw Error('Production schedule differs from verified baseline');
 if(!productionWorkflow.includes("if: github.ref == 'refs/heads/main'"))throw Error('Production deployment branch guard missing');
 if(!productionWorkflow.includes('Prepare isolated read-only v17 preview')||!productionWorkflow.includes('968f3fbb70fc637d372957bb0a669628aad4fa21')||!productionWorkflow.includes('site/v17-test/index.html'))throw Error('Existing isolated preview deployment missing');
 console.log('PASS: existing production schedule and isolated preview retained');


await fs.rm(dest,{recursive:true,force:true});
const manifest=[];
async function write(relative,body){
 const target=path.join(dest,relative);await fs.mkdir(path.dirname(target),{recursive:true});await fs.writeFile(target,body);
 manifest.push({path:relative,sha256:createHash('sha256').update(body).digest('hex')});
}
for(const name of staticFiles){
 const body=await fs.readFile(new URL(name,root),'utf8');
 for(const match of body.matchAll(/(?:from\s+['"]|src=["'])(\.[^'"]+)['"]/g)){
  const dependency=path.posix.normalize(path.posix.join(path.posix.dirname(name),match[1].split('?')[0]));
  if(!staticFiles.includes(dependency))throw Error('Missing preview dependency '+name+' -> '+dependency);
 }
 await write('preview/'+name,body);
}
await write('preview/v17-preview-release.json',JSON.stringify({schema:'v17-preview-release',commit:process.env.CF_PAGES_COMMIT_SHA||process.env.GITHUB_SHA||null,feature:'v0.21-price-cache-export'})+'\n');
await write('preview/us-quotes.json',JSON.stringify({market:'US',currency:'USD',isRealtime:false,fx:{ok:false},items:[],sourceNote:'Isolated preview fixture. No market price or account data.'})+'\n');
for(const name of ['quotes.json','intraday-quotes.json','metrics.json','metric-history.json'])await write('preview/'+name,JSON.stringify({ok:false,items:[],rows:[],sourceNote:'Synthetic empty fixture; no production prices or account data.'})+'\n');
execFileSync(process.execPath,['scripts/stamp-assets.js',path.join(dest,'preview/index.html')],{env:{...process.env,GITHUB_SHA:process.env.GITHUB_SHA||'0'.repeat(40)},stdio:'inherit'});
for(const name of ['preview/index.html','preview/us-krw.js']){const item=manifest.find(x=>x.path===name);item.sha256=createHash('sha256').update(await fs.readFile(path.join(dest,name))).digest('hex');}
for(const name of workers)await write('workers/'+name,await fs.readFile(new URL(name,root)));
await write('DEPLOYMENT.md',await fs.readFile(new URL('V17_DEPLOYMENT_CHECKLIST.md',root)));
await fs.writeFile(path.join(dest,'manifest.json'),JSON.stringify({schema:'v17-validation-bundle',commit:process.env.GITHUB_SHA||null,files:manifest},null,2)+'\n');
console.log('PASS: isolated preview bundle, explicit dependencies, no production account or quote files');
