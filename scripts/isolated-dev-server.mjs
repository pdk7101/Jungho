// IEUM INVEST — 박정호 / AI 보조 이음. Local isolated development only.
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {resolve,dirname,extname} from 'node:path';
import {fileURLToPath} from 'node:url';
const root=resolve(dirname(fileURLToPath(import.meta.url)),'..');
const allowed=new Set('index.html live-prices.js private-krx-client.js insights.js personal-us-live.js us-dashboard.js us-krw.js us-signals.js unattended-orders.js portfolio-import.js intraday-signals.js portfolio-totals.js personal-toss-client.js account-summary.js kr-dividends.js portfolio-sync.js dashboard-v17-extension.mjs dashboard-unified-v17.mjs dashboard-auto-v17.mjs ieum-invest-logo.svg ieum-invest-icon-192.png ieum-invest-icon-512.png'.split(' '));
for(const name of ["dashboard-v17-extension.mjs","dashboard-unified-v17.mjs","kr-decision-v17.mjs","kr-calendar-v17.mjs","kr-unified-close-plan-v17.mjs","kr-history-analysis-v17.mjs","kr-history-store-v17.mjs","kr-cap-engine-v17.mjs","kr-linked-close-plan-v17.mjs","kr-scheduled-close-plan-v17.mjs","kr-close-budget-v17.mjs","kr-close-entry-v17.mjs","kr-pair-engine-v17.mjs","kr-tr-watch-v17.mjs","dashboard-auto-v17.mjs","payout-unified-v17.mjs","registry-ui-page.mjs","kr-close-file-page-v17.mjs","kr-close-file-preview-v17.mjs","registry-ui-preview.mjs","instrument-registry.mjs","legacy-registry-preview.mjs","registry-cloud-client-v17.mjs","registry-krx-client-v17.mjs","registry-valuation-v17.mjs","registry-position-client-v17.mjs","registry-consolidated-v17.mjs","portfolio-recovery-page-v17.mjs","portfolio-recovery-v17.mjs","scripts/us-close-calendar.mjs","research/dashboard-collection-bridge.mjs","research/collection-alerts.mjs","research/dashboard-alert-view.mjs"])allowed.add(name);
const fixtures=Object.freeze({"us-quotes.json":{"market":"US","currency":"USD","isRealtime":false,"fx":{"ok":false},"items":[],"sourceNote":"Synthetic empty fixture; no market prices"},"quotes.json":{"ok":false,"items":[],"rows":[],"sourceNote":"Synthetic empty fixture; no production data"},"intraday-quotes.json":{"ok":false,"items":[],"rows":[],"sourceNote":"Synthetic empty fixture; no production data"},"metrics.json":{"ok":false,"items":[],"rows":[],"sourceNote":"Synthetic empty fixture; no production data"},"metric-history.json":{"ok":false,"items":[],"rows":[],"sourceNote":"Synthetic empty fixture; no production data"}});
const mime={'.html':'text/html; charset=utf-8','.js':'text/javascript','.mjs':'text/javascript','.svg':'image/svg+xml','.png':'image/png'};
export function createIsolatedServer(){
 return createServer(async(req,res)=>{
 res.setHeader('Content-Security-Policy',"default-src 'none'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; form-action 'none'; frame-src 'none'; worker-src 'none'; base-uri 'none'; object-src 'none'");
 res.setHeader('Cache-Control','no-store');res.setHeader('X-Content-Type-Options','nosniff');
 const path=req.url?.split('?')[0];const name=path==='/'?'index.html':path?.slice(1);
 if(req.method==='GET'&&Object.hasOwn(fixtures,name)){res.setHeader('Content-Type','application/json');return res.end(JSON.stringify(fixtures[name]));}
 if(req.method!=='GET'||!allowed.has(name)){res.writeHead(404);return res.end('Not available in isolated development');}
 try{const data=await readFile(resolve(root,name));res.setHeader('Content-Type',mime[extname(name)]);res.end(data)}catch{res.writeHead(404);res.end('Missing asset')}
 });
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url))createIsolatedServer().listen(0,'127.0.0.1',function(){console.log('Isolated development: http://127.0.0.1:'+this.address().port)});
