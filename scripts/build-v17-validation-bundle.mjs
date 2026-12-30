// Build only explicit v17 preview assets. No production data, credentials or live deployment.
import fs from 'node:fs/promises';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
const root=new URL('../',import.meta.url);
const dest=path.resolve('v17-validation-bundle');
const staticFiles=['ieum-invest-logo.svg','ieum-invest-icon-192.png','ieum-invest-icon-512.png','manifest-v6.json','readonly-preview-v17.html','index.html','live-prices.js','private-krx-client.js','insights.js','personal-us-live.js','us-dashboard.js','us-krw.js','us-signals.js','unattended-orders.js','portfolio-import.js','intraday-signals.js','portfolio-totals.js','personal-toss-client.js','account-summary.js','kr-dividends.js','portfolio-sync.js','dashboard-v17-extension.mjs','dashboard-unified-v17.mjs','kr-decision-v17.mjs','kr-calendar-v17.mjs','kr-unified-close-plan-v17.mjs','kr-history-analysis-v17.mjs','kr-history-store-v17.mjs','kr-cap-engine-v17.mjs','kr-linked-close-plan-v17.mjs','kr-scheduled-close-plan-v17.mjs','kr-close-budget-v17.mjs','kr-close-entry-v17.mjs','kr-pair-engine-v17.mjs','kr-tr-watch-v17.mjs','dashboard-auto-v17.mjs','payout-unified-v17.mjs','registry-preview-v17.html','portfolio-recovery-preview-v17.html','registry-ui-page.mjs','kr-close-file-page-v17.mjs','kr-close-file-preview-v17.mjs','registry-ui-preview.mjs','instrument-registry.mjs','legacy-registry-preview.mjs','registry-cloud-client-v17.mjs','registry-krx-client-v17.mjs','registry-valuation-v17.mjs','registry-position-client-v17.mjs','registry-consolidated-v17.mjs','portfolio-recovery-page-v17.mjs','portfolio-recovery-v17.mjs','scripts/us-close-calendar.mjs','research/dashboard-collection-bridge.mjs','research/collection-alerts.mjs','research/dashboard-alert-view.mjs'];
// Journal artifacts are published only to the isolated preview; production allowlist is unchanged.
const previewOnlyFiles=["research/invest-note.mjs","research/note-local-backup-client.mjs","research/note-local-backup-crypto.mjs","research/note-local-backup-restore.mjs","research/note-local-backup-snapshot.mjs","research/note-local-db.mjs","research/note-local-empty.mjs","research/note-local-lifecycle.mjs","research/note-local-list.mjs","research/note-local-purge.mjs","research/note-local-store.mjs","research/note-local-ui-transport.mjs","research/note-trash-backup-file-ui.mjs","research/note-trash-backup-panel.mjs","research/note-trash-backup-state.mjs","research/note-trash-backup-ui-client.mjs","research/note-trash-ui-adapter.mjs","research/note-trash-ui-client.mjs","research/note-ui-preview.html"];
const previewFiles=[...staticFiles,...previewOnlyFiles];
const workers=['private-us-scheduled-worker-v17.js','private-krx-etf-worker.js','private-portfolio-sync-worker.js'];
// Preserve the approved logo and both installed-app fallbacks in the bundle.
const brandManifest=JSON.parse(await fs.readFile(new URL('manifest-v6.json',root),'utf8'));
for(const icon of brandManifest.icons){
 if(!staticFiles.includes(icon.src))throw Error('Missing brand manifest icon: '+icon.src);
 const bytes=await fs.readFile(new URL(icon.src,root));
 if(icon.type==='image/png'){
  const [w,h]=icon.sizes.split('x').map(Number);
  if(bytes.subarray(0,8).toString('hex')!=='89504e470d0a1a0a'||bytes.readUInt32BE(16)!==w||bytes.readUInt32BE(20)!==h)throw Error('Invalid brand PNG: '+icon.src);
 }
}
const approvedLogo=await fs.readFile(new URL('ieum-invest-logo.svg',root));
if(createHash('sha256').update(approvedLogo).digest('hex')!=='dfab7d572704445ce3778719a99bcda6f845b91e4af92b40c377aa98fa345e62')throw Error('Approved logo bytes changed');
console.log('PASS: approved IEUM INVEST logo and manifest icon dimensions');
 // The future production deployment must ship the same dependencies as the
 // validated dashboard, without publishing synthetic fixtures or Workers.
 const productionWorkflow=await fs.readFile(new URL('.github/workflows/pages.yml',root),'utf8');
 const productionAssets=new Set();
 for(const line of productionWorkflow.split('\n')){
  const m=line.trim().match(/^cp (.+) (site\/|site\/scripts\/|site\/research\/)$/);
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
for(const name of previewFiles){
 if(name.endsWith('.png')){await write('preview/'+name,await fs.readFile(new URL(name,root)));continue;}
 const body=await fs.readFile(new URL(name,root),'utf8');
 for(const match of body.matchAll(/(?:from\s+['"]|src=["'])(\.[^'"]+)['"]/g)){
  const dependency=path.posix.normalize(path.posix.join(path.posix.dirname(name),match[1].split('?')[0]));
  if(!previewFiles.includes(dependency))throw Error('Missing preview dependency '+name+' -> '+dependency);
 }
 await write('preview/'+name,body);
}
await write('preview/us-quotes.json',JSON.stringify({market:'US',currency:'USD',isRealtime:false,fx:{ok:false},items:[],sourceNote:'Isolated preview fixture. No market price or account data.'})+'\n');
for(const name of ['quotes.json','intraday-quotes.json','metrics.json','metric-history.json'])await write('preview/'+name,JSON.stringify({ok:false,items:[],rows:[],sourceNote:'Synthetic empty fixture; no production prices or account data.'})+'\n');
execFileSync(process.execPath,['scripts/stamp-assets.js',path.join(dest,'preview/index.html')],{env:{...process.env,GITHUB_SHA:process.env.GITHUB_SHA||'0'.repeat(40)},stdio:'inherit'});
for(const name of ['preview/index.html','preview/us-krw.js']){const item=manifest.find(x=>x.path===name);item.sha256=createHash('sha256').update(await fs.readFile(path.join(dest,name))).digest('hex');}
for(const name of workers)await write('workers/'+name,await fs.readFile(new URL(name,root)));
await write('DEPLOYMENT.md',await fs.readFile(new URL('V17_DEPLOYMENT_CHECKLIST.md',root)));
await fs.writeFile(path.join(dest,'manifest.json'),JSON.stringify({schema:'v17-validation-bundle',commit:process.env.GITHUB_SHA||null,files:manifest},null,2)+'\n');
console.log('PASS: isolated preview bundle, explicit dependencies, no production account or quote files');
